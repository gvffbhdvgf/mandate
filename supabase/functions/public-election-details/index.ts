import { adminClient, corsHeaders, json } from "../_shared/paystack.ts";

Deno.serve(async (request: Request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" }, cors);

  let body: { slug?: string };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "INVALID_REQUEST_BODY" }, cors);
  }

  const slug = body.slug?.trim().toLowerCase() ?? "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return json(400, { error: "INVALID_PUBLIC_ELECTION" }, cors);
  }

  const admin = adminClient();
  const { data: election, error } = await admin
    .from("elections")
    .select("id,title,description,public_slug,voting_mode,status,starts_at,ends_at,timezone,currency,price_per_credit_minor,max_credits_per_participant,contact_verification_required")
    .eq("public_slug", slug)
    .eq("voting_mode", "public_paid")
    .in("status", ["scheduled", "open", "closed", "tallying", "results_published"])
    .maybeSingle();

  if (error || !election) return json(404, { error: "PUBLIC_ELECTION_NOT_FOUND" }, cors);

  const { data: contests, error: contestsError } = await admin
    .from("contests")
    .select("id,title,is_required,display_order")
    .eq("election_id", election.id)
    .order("display_order", { ascending: true });
  if (contestsError) return json(500, { error: "PUBLIC_ELECTION_ITEMS_UNAVAILABLE" }, cors);

  const { data: options, error: optionsError } = await admin
    .from("options")
    .select("id,contest_id,display_name,display_order")
    .eq("election_id", election.id)
    .eq("status", "active")
    .order("display_order", { ascending: true });
  if (optionsError) return json(500, { error: "PUBLIC_ELECTION_ITEMS_UNAVAILABLE" }, cors);

  const items = (contests ?? []).map((contest) => ({
    id: contest.id,
    title: contest.title,
    required: contest.is_required,
    options: (options ?? [])
      .filter((option) => option.contest_id === contest.id)
      .map((option) => ({ id: option.id, displayName: option.display_name })),
  }));

  return json(200, {
    election: {
      title: election.title,
      description: election.description,
      slug: election.public_slug,
      status: election.status,
      startsAt: election.starts_at,
      endsAt: election.ends_at,
      timezone: election.timezone,
      currency: election.currency,
      pricePerCreditMinor: election.price_per_credit_minor,
      maxCreditsPerParticipant: election.max_credits_per_participant,
      contactVerificationRequired: election.contact_verification_required,
      contests: items,
    },
  }, cors);
});
