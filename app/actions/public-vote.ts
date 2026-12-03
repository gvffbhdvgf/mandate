"use server";

import { createSupabaseServerClient } from "../../lib/supabase/server";

export type PublicElectionDetails = {
  title: string;
  description: string | null;
  slug: string;
  status: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  currency: string;
  pricePerCreditMinor: number;
  maxCreditsPerParticipant: number;
  contests: Array<{
    id: string;
    title: string;
    required: boolean;
    options: Array<{ id: string; displayName: string }>;
  }>;
};

export type PublicPaidBallotContext = {
  election: { title: string; slug: string; endsAt: string; timezone: string };
  creditsRemaining: number;
  contests: Array<{
    id: string;
    title: string;
    required: boolean;
    ballotsCast: number;
    options: Array<{ id: string; displayName: string }>;
  }>;
};

function validSlug(slug: string) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 80;
}

export async function getPublicElectionDetails(slug: string): Promise<PublicElectionDetails | null> {
  if (!validSlug(slug)) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.functions.invoke("public-election-details", {
      body: { slug },
    });
    if (error || !data?.election) return null;
    return data.election as PublicElectionDetails;
  } catch {
    return null;
  }
}

/**
 * Creates a low-friction anonymous Supabase Auth session when the visitor has
 * no existing session, then registers that session for this election.
 * No email, phone, password or OTP is required for participant access.
 */
export async function startPublicParticipantSession(slug: string): Promise<{
  election?: {
    title: string;
    currency: string;
    pricePerCreditMinor: number;
    maxCreditsPerParticipant: number;
    endsAt: string;
    timezone: string;
    creditsRemaining: number;
    checkoutEnabled: boolean;
  };
  ballotContext?: PublicPaidBallotContext | null;
  error?: string;
}> {
  if (!validSlug(slug)) return { error: "This election link is invalid. Reload the page and try again." };

  try {
    const supabase = await createSupabaseServerClient();
    const { data: current, error: currentError } = await supabase.auth.getUser();
    if (!current.user) {
      const { data: anonymous, error: anonymousError } = await supabase.auth.signInAnonymously();
      if (anonymousError || !anonymous.user || !anonymous.session) {
        return { error: "Anonymous voting sessions are temporarily unavailable. Please try again shortly." };
      }
    }

    const { data, error } = await supabase.functions.invoke("public-participant-session", {
      body: { slug },
    });
    if (error || data?.verified !== true || !data?.election) {
      return { error: "This election is not currently accepting public votes." };
    }

    const { data: ballotContext, error: ballotError } = await supabase.rpc("get_public_paid_ballot_context", {
      p_election_slug: slug,
    });
    if (ballotError) return { election: data.election, ballotContext: null };
    return { election: data.election, ballotContext: ballotContext as PublicPaidBallotContext };
  } catch {
    return { error: "We could not start your voting session. Please reload and try again." };
  }
}

export async function initializePublicVoteCreditCheckout(
  slug: string,
  quantity: number,
  idempotencyKey: string,
  customer: { email?: string; firstName?: string; lastName?: string; phone?: string },
) {
  const email = customer.email?.trim().toLowerCase() ?? "";
  const firstName = customer.firstName?.trim() ?? "";
  const lastName = customer.lastName?.trim() ?? "";
  const phone = customer.phone?.trim() ?? "";
  if (!validSlug(slug)
    || !Number.isSafeInteger(quantity) || quantity < 1
    || !/^[A-Za-z0-9._:-]{16,200}$/.test(idempotencyKey)
    || (email.length > 0 && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    || firstName.length > 80 || lastName.length > 80
    || phone.length > 24 || (phone && !/^[+0-9 ()-]{7,24}$/.test(phone))) {
    return { error: "Review the optional contact details and voting-credit quantity." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: intent, error: intentError } = await supabase.functions.invoke("public-vote-credit-intent", {
      body: { slug, quantity },
      headers: { "Idempotency-Key": idempotencyKey },
    });
    if (intentError || !intent?.paymentIntentId) {
      const code = intent?.error;
      if (code === "PARTICIPANT_CREDIT_CAP_EXCEEDED") return { error: "This purchase would exceed the election's participant credit limit." };
      if (code === "PAID_VOTING_FEATURE_GATED" || code === "PAYMENT_PURPOSE_DISABLED") return { error: "New voting-credit purchases are temporarily unavailable. Your election remains open, and existing credits can still be used." };
      if (code === "PUBLIC_PAID_ELECTION_NOT_READY") return { error: "Paid checkout is not enabled for this election yet." };
      return { error: "We could not prepare checkout. Please try again." };
    }

    const { data: checkout, error: checkoutError } = await supabase.functions.invoke("paystack-initialize", {
      body: {
        paymentIntentId: intent.paymentIntentId,
        ...(email ? { email } : {}),
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        phone: phone || undefined,
      },
    });
    if (checkoutError || !checkout?.accessCode || !checkout?.reference) {
      return { error: "Checkout could not be prepared. Your payment has not been confirmed; retry this same checkout before starting another." };
    }
    return { accessCode: checkout.accessCode as string, reference: checkout.reference as string };
  } catch {
    return { error: "Checkout is temporarily unavailable. Please try again." };
  }
}

export async function verifyPublicVoteCreditPayment(reference: string, slug: string) {
  if (!/^mandate_[0-9a-f]{32}$/.test(reference) || !validSlug(slug)) {
    return { error: "The payment reference is invalid." };
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.functions.invoke("paystack-verify", {
      body: { reference },
    });
    if (error || !data) {
      return { error: "Payment is still being confirmed. Your credits will appear only after Paystack verifies the transaction." };
    }
    if (data.verified !== true || data.status !== "success") {
      return { pending: true, message: "Payment is not confirmed yet. Please wait a moment and check again." };
    }
    const { data: context, error: contextError } = await supabase.rpc("get_public_paid_ballot_context", {
      p_election_slug: slug,
    });
    if (contextError || !context) {
      return { verified: true, error: "Payment confirmed. Reload this page to load your voting credits." };
    }
    return { verified: true, context: context as PublicPaidBallotContext };
  } catch {
    return { error: "We could not verify payment yet. Your credits will appear only after Paystack confirms the transaction." };
  }
}

export async function getPublicPaidBallotContext(slug: string): Promise<PublicPaidBallotContext | null> {
  if (!validSlug(slug)) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("get_public_paid_ballot_context", {
      p_election_slug: slug,
    });
    if (error || !data) return null;
    return data as PublicPaidBallotContext;
  } catch {
    return null;
  }
}

export async function castPublicPaidBallot(
  slug: string,
  contestId: string,
  optionId: string,
  credits: number,
  idempotencyKey: string,
) {
  if (!validSlug(slug)
    || !/^[0-9a-f-]{36}$/i.test(contestId)
    || !/^[0-9a-f-]{36}$/i.test(optionId)
    || !Number.isSafeInteger(credits) || credits < 1
    || !/^[A-Za-z0-9._:-]{16,200}$/.test(idempotencyKey)) {
    return { error: "Review your selection and try again." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("cast_public_paid_ballot", {
      p_election_slug: slug,
      p_contest_id: contestId,
      p_option_id: optionId,
      p_credits: credits,
      p_confirmation: true,
      p_idempotency_key: idempotencyKey,
    });
    if (error || !data) {
      const message = error?.message ?? "";
      if (message.includes("INSUFFICIENT_VOTE_CREDITS")) return { error: "You do not have enough available voting credits for this selection." };
      if (message.includes("ELECTION_NOT_OPEN")) return { error: "This election is no longer accepting ballots." };
      return { error: "Your ballot could not be recorded. Please check your balance and try again." };
    }

    const { data: context } = await supabase.rpc("get_public_paid_ballot_context", {
      p_election_slug: slug,
    });
    return { receiptCode: data.receiptCode, duplicate: data.duplicate === true, context: context ?? null };
  } catch {
    return { error: "Your ballot could not be recorded. Please try again." };
  }
}
