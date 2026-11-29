import { SenderKit } from "npm:@senderkit/sdk@0.17.1";
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import {
  buildConfirmationUrl,
  htmlSafe,
  isPublicVoteOtpRedirect,
  isPublicVoteOtpToken,
  PUBLIC_VOTE_OTP_TEMPLATE,
  type SupabaseAuthEmailAction,
} from "../_shared/senderkit-auth.ts";

type HookUser = { email?: string; new_email?: string; phone?: string };
type HookEmailData = {
  token?: string;
  token_hash?: string;
  redirect_to?: string;
  email_action_type?: string;
  site_url?: string;
  token_new?: string;
  token_hash_new?: string;
  old_email?: string;
  old_phone?: string;
  provider?: string;
  factor_type?: string;
};
type SendEmailHookPayload = { user?: HookUser; email_data?: HookEmailData };
type Delivery = {
  template: string;
  to: string;
  vars: Record<string, string>;
  idempotencyKey: string;
};

const json = (status: number, body: Record<string, unknown>) => new Response(
  JSON.stringify(body),
  {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  },
);

const supportedActions = new Set<SupabaseAuthEmailAction>([
  "signup", "magiclink", "recovery", "invite", "email_change", "reauthentication",
  "email", "password_changed_notification", "email_changed_notification",
  "phone_changed_notification", "identity_linked_notification",
  "identity_unlinked_notification", "mfa_factor_enrolled_notification",
  "mfa_factor_unenrolled_notification",
]);

function hookSecrets(): string[] {
  const raw = Deno.env.get("SEND_EMAIL_HOOK_SECRETS") ?? "";
  return raw.split("|").map((value) => value.trim()).filter(Boolean)
    .map((value) => value.replace(/^v1,whsec_/, ""));
}

function verifyPayload(payload: string, headers: Record<string, string>, secrets: string[]) {
  for (const secret of secrets) {
    try {
      return new Webhook(secret).verify(payload, headers) as SendEmailHookPayload;
    } catch {
      // Key rotation is supported: try the next configured Standard Webhooks secret.
    }
  }
  throw new Error("INVALID_WEBHOOK_SIGNATURE");
}

function actionLabel(action: SupabaseAuthEmailAction): string {
  const labels: Record<SupabaseAuthEmailAction, string> = {
    signup: "Account sign-up confirmation requested",
    magiclink: "Passwordless sign-in requested",
    recovery: "Password recovery requested",
    invite: "Workspace invitation received",
    email_change: "Account email address change requested",
    reauthentication: "Sensitive account action requested reauthentication",
    email: "Email verification requested",
    password_changed_notification: "Your Mandate password was changed",
    email_changed_notification: "Your Mandate account email address was changed",
    phone_changed_notification: "Your Mandate account phone number was changed",
    identity_linked_notification: "A sign-in identity was linked to your Mandate account",
    identity_unlinked_notification: "A sign-in identity was unlinked from your Mandate account",
    mfa_factor_enrolled_notification: "A multi-factor authentication method was added",
    mfa_factor_unenrolled_notification: "A multi-factor authentication method was removed",
  };
  return labels[action];
}

function notificationDetails(action: SupabaseAuthEmailAction, user: HookUser, email: HookEmailData): string {
  switch (action) {
    case "email_changed_notification":
      return user.email ? `New email address: ${htmlSafe(user.email)}` : "";
    case "phone_changed_notification":
      return email.old_phone || user.phone
        ? `Phone number update: ${htmlSafe(email.old_phone ?? "")} → ${htmlSafe(user.phone ?? "")}`
        : "";
    case "mfa_factor_enrolled_notification":
    case "mfa_factor_unenrolled_notification":
      return email.factor_type ? `Authentication method: ${htmlSafe(email.factor_type)}` : "";
    case "identity_linked_notification":
    case "identity_unlinked_notification":
      return email.provider ? `Sign-in provider: ${htmlSafe(email.provider)}` : "";
    default:
      return "";
  }
}

function makeDeliveries(payload: SendEmailHookPayload, webhookId: string, supabaseUrl: string): Delivery[] {
  const user = payload.user ?? {};
  const emailData = payload.email_data ?? {};
  const action = emailData.email_action_type as SupabaseAuthEmailAction | undefined;
  const siteUrl = emailData.site_url ?? "";
  const redirectTo = emailData.redirect_to;
  const email = (user.email ?? "").trim().toLowerCase();
  const token = emailData.token ?? "";
  const tokenHash = emailData.token_hash ?? "";
  const tokenNew = emailData.token_new ?? "";
  const tokenHashNew = emailData.token_hash_new ?? "";

  if (!action || !supportedActions.has(action)) throw new Error("UNSUPPORTED_EMAIL_ACTION");

  if (action === "email_change") {
    const newEmail = (user.new_email ?? "").trim().toLowerCase();
    // Secure Email Change sends two emails; the suffixes on token_hash_new/token_hash are reversed.
    if (email && newEmail && token && tokenHashNew && tokenNew && tokenHash) {
      return [
        {
          template: "supabase-email-change",
          to: email,
          vars: {
            email: htmlSafe(email),
            new_email: htmlSafe(newEmail),
            confirmation_url: buildConfirmationUrl(supabaseUrl, siteUrl, tokenHashNew, action, redirectTo),
            token: htmlSafe(token),
          },
          idempotencyKey: `supabase-auth:${webhookId}:email-change-current`,
        },
        {
          template: "supabase-email-change",
          to: newEmail,
          vars: {
            email: htmlSafe(newEmail),
            new_email: htmlSafe(newEmail),
            confirmation_url: buildConfirmationUrl(supabaseUrl, siteUrl, tokenHash, action, redirectTo),
            token: htmlSafe(tokenNew),
          },
          idempotencyKey: `supabase-auth:${webhookId}:email-change-new`,
        },
      ];
    }

    // Without secure email change, Supabase sends a single confirmation to the new address.
    const recipient = newEmail || email;
    const singleHash = tokenHash || tokenHashNew;
    const singleToken = token || tokenNew;
    if (!recipient || !singleHash) throw new Error("EMAIL_CHANGE_PAYLOAD_INCOMPLETE");
    return [{
      template: "supabase-email-change",
      to: recipient,
      vars: {
        email: htmlSafe(recipient),
        new_email: htmlSafe(newEmail || recipient),
        confirmation_url: buildConfirmationUrl(supabaseUrl, siteUrl, singleHash, action, redirectTo),
        token: htmlSafe(singleToken),
      },
      idempotencyKey: `supabase-auth:${webhookId}:email-change-single`,
    }];
  }

  if ((action === "signup" || action === "magiclink") && isPublicVoteOtpRedirect(redirectTo, siteUrl)) {
    if (!email || !isPublicVoteOtpToken(token)) throw new Error("PUBLIC_VOTE_OTP_PAYLOAD_INCOMPLETE");
    return [{
      template: PUBLIC_VOTE_OTP_TEMPLATE,
      to: email,
      vars: { code: token },
      idempotencyKey: `supabase-auth:${webhookId}:public-vote-otp`,
    }];
  }

  if (action === "password_changed_notification" || action === "email_changed_notification"
    || action === "phone_changed_notification" || action === "identity_linked_notification"
    || action === "identity_unlinked_notification" || action === "mfa_factor_enrolled_notification"
    || action === "mfa_factor_unenrolled_notification") {
    const recipient = action === "email_changed_notification" ? (emailData.old_email ?? email) : email;
    if (!recipient) throw new Error("SECURITY_NOTIFICATION_RECIPIENT_MISSING");
    return [{
      template: "supabase-security-notification",
      to: recipient,
      vars: {
        action: actionLabel(action),
        details: notificationDetails(action, user, emailData),
      },
      idempotencyKey: `supabase-auth:${webhookId}:${action}`,
    }];
  }

  if (!email) throw new Error("AUTH_EMAIL_RECIPIENT_MISSING");

  const templateByAction: Partial<Record<SupabaseAuthEmailAction, string>> = {
    signup: "supabase-signup",
    magiclink: "supabase-magiclink",
    email: "supabase-magiclink",
    recovery: "supabase-recovery",
    invite: "supabase-invite",
    reauthentication: "supabase-reauthentication-otp",
  };
  const template = templateByAction[action];
  if (!template) throw new Error("UNSUPPORTED_EMAIL_ACTION");

  const vars: Record<string, string> = {
    email: htmlSafe(email),
    token: htmlSafe(token),
  };
  if (action !== "reauthentication") {
    if (!tokenHash) throw new Error("AUTH_TOKEN_HASH_MISSING");
    vars.confirmation_url = buildConfirmationUrl(supabaseUrl, siteUrl, tokenHash, action, redirectTo);
  }
  return [{
    template,
    to: email,
    vars,
    idempotencyKey: `supabase-auth:${webhookId}:${action}`,
  }];
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });

  const secrets = hookSecrets();
  const apiKey = Deno.env.get("SENDERKIT_API_KEY");
  if (!secrets.length || !apiKey) {
    console.error("[send-auth-emails] Required function secrets are missing");
    return json(503, { error: "AUTH_EMAIL_DELIVERY_NOT_CONFIGURED" });
  }

  const payloadText = await request.text();
  if (payloadText.length > 64 * 1024) return json(413, { error: "PAYLOAD_TOO_LARGE" });

  let payload: SendEmailHookPayload;
  try {
    payload = verifyPayload(payloadText, Object.fromEntries(request.headers), secrets);
  } catch {
    return json(401, { error: "INVALID_WEBHOOK_SIGNATURE" });
  }

  const webhookId = request.headers.get("webhook-id");
  if (!webhookId || webhookId.length > 200) return json(400, { error: "WEBHOOK_ID_REQUIRED" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  if (!supabaseUrl) {
    console.error("[send-auth-emails] Supabase project URL is missing");
    return json(503, { error: "AUTH_EMAIL_DELIVERY_NOT_CONFIGURED" });
  }

  let deliveries: Delivery[];
  try {
    deliveries = makeDeliveries(payload, webhookId, supabaseUrl);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "INVALID_EMAIL_HOOK_PAYLOAD";
    if (reason === "UNSUPPORTED_EMAIL_ACTION") return json(422, { error: reason });
    console.error("[send-auth-emails] Verified hook payload is incomplete", { reason });
    return json(400, { error: "INVALID_EMAIL_HOOK_PAYLOAD" });
  }

  // Explicit dry-run mode verifies the signed payload and delivery mapping without
  // constructing the provider client or making any external delivery request.
  if (Deno.env.get("AUTH_EMAIL_DELIVERY_DRY_RUN") === "true") {
    return json(202, {
      verified: true,
      delivery_suppressed: true,
      delivery_count: deliveries.length,
    });
  }

  // Supabase Auth expects the Send Email Hook to respond within five seconds.
  // Disable SDK retries and bound each provider request to leave response headroom.
  const senderkit = new SenderKit({ apiKey, timeout: 3500, maxRetries: 0 });
  try {
    await Promise.all(deliveries.map((delivery) => senderkit.send({
      template: delivery.template,
      to: delivery.to,
      vars: delivery.vars,
      idempotencyKey: delivery.idempotencyKey,
    })));
    return json(200, {});
  } catch (error) {
    // Never log recipients, OTPs, token hashes, confirmation links, or provider responses.
    console.error("[send-auth-emails] SenderKit delivery request failed", {
      errorName: error instanceof Error ? error.name : "unknown",
      mode: senderkit.mode,
    });
    return json(503, { error: "AUTH_EMAIL_DELIVERY_FAILED" });
  }
});
