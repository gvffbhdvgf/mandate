import { adminClient, assertOrganizationFinanceManager, authenticate, corsHeaders, json, paystackRequest, paymentCallbackUrl, paymentPurposeEnabled, paymentsModeEnabled } from "../_shared/paystack.ts";

type PaystackInitializeResponse = {
  status: boolean;
  data: { authorization_url: string; access_code: string; reference: string };
};

Deno.serve(async (request: Request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" }, cors);

  try {
    if (!paymentsModeEnabled()) {
      return json(503, { error: "PAYMENTS_DISABLED", message: "A valid mode-specific Paystack configuration is required." }, cors);
    }

    const { user, caller } = await authenticate(request);
    const body = await request.json().catch(() => null) as {
      paymentIntentId?: string;
      email?: string;
      firstName?: string;
      lastName?: string;
      phone?: string;
    } | null;
    if (!body?.paymentIntentId || !/^[0-9a-f-]{36}$/i.test(body.paymentIntentId)) {
      return json(400, { error: "INVALID_PAYMENT_INTENT_ID" }, cors);
    }

    const admin = adminClient();
    const { data: intent, error } = await admin
      .from("payment_intents")
      .select("id,organization_id,election_id,participant_id,purpose,provider,provider_reference,amount_minor,currency,status")
      .eq("id", body.paymentIntentId)
      .maybeSingle();
    if (error || !intent) return json(404, { error: "PAYMENT_INTENT_NOT_FOUND" }, cors);
    if (intent.provider !== "paystack" || intent.currency !== "KES" || !Number.isSafeInteger(Number(intent.amount_minor)) || Number(intent.amount_minor) <= 0) {
      return json(409, { error: "PAYMENT_INTENT_INVALID" }, cors);
    }
    if (!paymentPurposeEnabled(intent.purpose)) {
      return json(503, { error: "PAYMENT_PURPOSE_DISABLED" }, cors);
    }
    let customerEmail = user.email ?? "";
    let customerFirstName = "";
    let customerLastName = "";
    let customerPhone = "";

    let anonymousCheckout = false;
    if (intent.purpose === "public_vote_credits") {
      const suppliedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      anonymousCheckout = suppliedEmail.length === 0;
      let siteHost = "mandate.markmachukhu97.workers.dev";
      const configuredSiteUrl = Deno.env.get("MANDATE_SITE_URL")?.trim() ?? "";
      if (configuredSiteUrl) {
        try {
          const configuredUrl = new URL(configuredSiteUrl);
          if (configuredUrl.protocol === "https:" && configuredUrl.hostname.includes(".")) siteHost = configuredUrl.hostname;
        } catch {
          // Keep the fixed production host as a safe, valid fallback.
        }
      }
      customerEmail = suppliedEmail || `anonymous+${intent.id}@${siteHost}`;
      customerFirstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 80) : "";
      customerLastName = typeof body.lastName === "string" ? body.lastName.trim().slice(0, 80) : "";
      customerPhone = typeof body.phone === "string" ? body.phone.trim().slice(0, 24) : "";
      if (customerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
        || (customerPhone && !/^[+0-9 ()-]{7,24}$/.test(customerPhone))) {
        return json(400, { error: "PAYSTACK_CUSTOMER_EMAIL_INVALID" }, cors);
      }
      const { data: releaseFlags, error: releaseFlagsError } = await admin
        .from("platform_payment_feature_flags")
        .select("public_vote_credits_enabled")
        .eq("singleton", true)
        .maybeSingle();
      if (releaseFlagsError || releaseFlags?.public_vote_credits_enabled !== true) {
        return json(503, { error: "PAYMENT_PURPOSE_DISABLED" }, cors);
      }
      if (intent.organization_id || !intent.election_id || !intent.participant_id) {
        return json(409, { error: "PUBLIC_PARTICIPANT_PAYMENT_SCOPE_INVALID" }, cors);
      }
      const { data: participant, error: participantError } = await admin
        .from("public_participants")
        .select("auth_user_id,verification_status")
        .eq("id", intent.participant_id)
        .eq("election_id", intent.election_id)
        .maybeSingle();
      if (participantError || !participant || participant.auth_user_id !== user.id
        || participant.verification_status !== "verified") {
        return json(403, { error: "PARTICIPANT_SESSION_REQUIRED" }, cors);
      }
    } else {
      if (!intent.organization_id) return json(409, { error: "PAYMENT_INTENT_REQUIRES_ORGANIZATION" }, cors);
      await assertOrganizationFinanceManager(caller, intent.organization_id, user.id);
    }
    if (!customerEmail) return json(400, { error: "ACCOUNT_EMAIL_REQUIRED" }, cors);

    // A completed attempt is reusable even though the payment intent has moved to
    // pending. In-flight/unknown attempts are never automatically retried.
    const { data: priorAttempt, error: priorAttemptError } = await admin
      .from("payment_initialization_attempts")
      .select("status,authorization_url,access_code")
      .eq("payment_intent_id", intent.id)
      .maybeSingle();
    if (priorAttemptError) return json(500, { error: "PAYMENT_INITIALIZATION_STATE_UNAVAILABLE" }, cors);
    if (priorAttempt?.status === "initialized" && priorAttempt.authorization_url && priorAttempt.access_code) {
      return json(200, {
        authorizationUrl: priorAttempt.authorization_url,
        accessCode: priorAttempt.access_code,
        reference: intent.provider_reference,
        duplicate: true,
      }, cors);
    }
    if (priorAttempt) {
      return json(409, { error: "PAYMENT_INITIALIZATION_OUTCOME_UNKNOWN", message: "This reference may already have been submitted to Paystack. Reconcile it before retrying." }, cors);
    }
    if (intent.status !== "initialized") return json(409, { error: "PAYMENT_INTENT_NOT_INITIALIZABLE" }, cors);
    const callbackUrl = intent.purpose === "public_vote_credits" ? undefined : paymentCallbackUrl();

    // The unique payment_intent_id is the database-level serialization point.
    // If another request already claimed this intent, reuse a completed checkout
    // response or fail closed; never issue a second provider initialization.
    const { data: claimed, error: claimError } = await admin
      .from("payment_initialization_attempts")
      .insert({ payment_intent_id: intent.id, status: "initializing" })
      .select("status,authorization_url,access_code")
      .maybeSingle();

    let attempt = claimed;
    if (!claimError && !claimed) return json(500, { error: "PAYMENT_INITIALIZATION_CLAIM_FAILED" }, cors);
    if (claimError) {
      if (claimError.code !== "23505") {
        return json(500, { error: "PAYMENT_INITIALIZATION_CLAIM_FAILED" }, cors);
      }
      const { data: existing, error: existingError } = await admin
        .from("payment_initialization_attempts")
        .select("status,authorization_url,access_code")
        .eq("payment_intent_id", intent.id)
        .maybeSingle();
      if (existingError || !existing) return json(500, { error: "PAYMENT_INITIALIZATION_STATE_UNAVAILABLE" }, cors);
      attempt = existing;
    }

    if (attempt?.status === "initialized" && attempt.authorization_url && attempt.access_code) {
      return json(200, {
        authorizationUrl: attempt.authorization_url,
        accessCode: attempt.access_code,
        reference: intent.provider_reference,
        duplicate: true,
      }, cors);
    }
    if (attempt !== claimed) {
      return json(409, { error: "PAYMENT_INITIALIZATION_OUTCOME_UNKNOWN", message: "This reference may already have been submitted to Paystack. Reconcile it before retrying." }, cors);
    }

    let result: PaystackInitializeResponse;
    try {
      result = await paystackRequest<PaystackInitializeResponse>("/transaction/initialize", {
        method: "POST",
        body: JSON.stringify({
          email: customerEmail,
          ...(anonymousCheckout ? { label: "Anonymous voter" } : {}),
          ...(customerFirstName ? { first_name: customerFirstName } : {}),
          ...(customerLastName ? { last_name: customerLastName } : {}),
          ...(customerPhone ? { phone: customerPhone } : {}),
          amount: String(intent.amount_minor),
          currency: intent.currency,
          reference: intent.provider_reference,
          ...(intent.purpose !== "public_vote_credits" && callbackUrl ? { callback_url: callbackUrl } : {}),
          metadata: {
            payment_intent_id: intent.id,
            organization_id: intent.organization_id,
            purpose: intent.purpose,
          },
        }),
      });
    } catch {
      // Network failures and provider errors can be ambiguous. Keep the claim;
      // an operator must verify the existing reference before any retry.
      await admin.from("payment_initialization_attempts")
        .update({ status: "unknown" })
        .eq("payment_intent_id", intent.id)
        .eq("status", "initializing");
      return json(502, { error: "PAYMENT_INITIALIZATION_OUTCOME_UNKNOWN", message: "Check the existing Paystack reference before attempting payment again." }, cors);
    }

    let authorizationUrl: URL;
    try {
      authorizationUrl = new URL(result.data.authorization_url);
    } catch {
      authorizationUrl = new URL("http://invalid.local");
    }
    if (result.data.reference !== intent.provider_reference
      || authorizationUrl.protocol !== "https:"
      || !result.data.access_code) {
      await admin.from("payment_initialization_attempts")
        .update({ status: "unknown" })
        .eq("payment_intent_id", intent.id)
        .eq("status", "initializing");
      return json(502, { error: "PAYMENT_INITIALIZATION_RESPONSE_INVALID" }, cors);
    }

    const { error: attemptUpdateError } = await admin
      .from("payment_initialization_attempts")
      .update({
        status: "initialized",
        authorization_url: result.data.authorization_url,
        access_code: result.data.access_code,
        completed_at: new Date().toISOString(),
      })
      .eq("payment_intent_id", intent.id)
      .eq("status", "initializing");
    if (attemptUpdateError) {
      await admin.from("payment_initialization_attempts")
        .update({ status: "unknown" })
        .eq("payment_intent_id", intent.id)
        .eq("status", "initializing");
      return json(502, { error: "PAYMENT_INITIALIZATION_PERSISTENCE_UNKNOWN" }, cors);
    }

    await admin.from("payment_intents")
      .update({ status: "pending" })
      .eq("id", intent.id)
      .eq("status", "initialized");

    return json(200, {
      authorizationUrl: result.data.authorization_url,
      accessCode: result.data.access_code,
      reference: result.data.reference,
      duplicate: false,
    }, cors);
  } catch (error) {
    const code = error instanceof Error ? error.message : "PAYMENT_INITIALIZATION_FAILED";
    const status = code === "AUTHENTICATION_REQUIRED" || code === "INVALID_SESSION" ? 401
      : code === "FORBIDDEN" ? 403
      : code === "PAYMENT_CALLBACK_URL_INVALID" || code === "PAYSTACK_MODE_CONFIG_INVALID" || code === "SUPABASE_FUNCTION_CONFIG_MISSING" ? 503
      : 500;
    return json(status, { error: code }, cors);
  }
});
