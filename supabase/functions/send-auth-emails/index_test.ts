import {
  buildConfirmationUrl,
  htmlSafe,
  isPublicVoteOtpRedirect,
  isPublicVoteOtpToken,
} from "../_shared/senderkit-auth.ts";

Deno.test("public-vote OTP redirect is explicitly recognized", () => {
  const siteUrl = "https://mandate.example";
  assert(isPublicVoteOtpRedirect("https://mandate.example/auth/callback?next=%2Fpublic-vote%2Fannual-leadership", siteUrl));
  assert(!isPublicVoteOtpRedirect("https://mandate.example/auth/callback?next=%2Fdashboard", siteUrl));
  assert(!isPublicVoteOtpRedirect("https://attacker.example/auth/callback?next=%2Fpublic-vote%2Fannual-leadership", siteUrl));
  assert(!isPublicVoteOtpRedirect("https://mandate.example/auth/callback?next=%2Fpublic-vote%2Fannual-leadership", "http://mandate.example"));
  assert(!isPublicVoteOtpRedirect("not a url", siteUrl));
});

Deno.test("public-vote OTP accepts the configured eight-digit numeric token", () => {
  assert(isPublicVoteOtpToken("57952459"));
  assert(!isPublicVoteOtpToken("579524"));
  assert(!isPublicVoteOtpToken("5795245x"));
});

Deno.test("confirmation URL uses the Supabase verification route and callback", () => {
  const result = new URL(buildConfirmationUrl(
    "https://yhdosrhtzcsfqfuuqhsk.supabase.co",
    "https://mandate.example",
    "token-hash",
    "recovery",
    "https://mandate.example/auth/callback?next=%2Freset-password",
  ));
  assert(result.origin === "https://yhdosrhtzcsfqfuuqhsk.supabase.co");
  assert(result.pathname === "/auth/v1/verify");
  assert(result.searchParams.get("token") === "token-hash");
  assert(result.searchParams.get("type") === "recovery");
  assert(result.searchParams.get("redirect_to") === "https://mandate.example/auth/callback?next=%2Freset-password");
});

Deno.test("confirmation URL rejects insecure project and production site URLs", () => {
  let insecureProjectRejected = false;
  try {
    buildConfirmationUrl("http://supabase.example", "https://mandate.example", "hash", "signup");
  } catch {
    insecureProjectRejected = true;
  }
  assert(insecureProjectRejected);

  let insecureSiteRejected = false;
  try {
    buildConfirmationUrl("https://project-ref.supabase.co", "http://mandate.example", "hash", "signup");
  } catch {
    insecureSiteRejected = true;
  }
  assert(insecureSiteRejected);
});

Deno.test("confirmation links use the Supabase API host, not the application site URL", () => {
  const result = new URL(buildConfirmationUrl(
    "https://project-ref.supabase.co",
    "https://mandate.example",
    "hash",
    "signup",
    "https://mandate.example/auth/callback?next=%2Fdashboard",
  ));
  assert(result.hostname === "project-ref.supabase.co");
  assert(result.hostname !== "mandate.example");
  assert(result.searchParams.get("redirect_to") === "https://mandate.example/auth/callback?next=%2Fdashboard");
});

Deno.test("HTML values are encoded before template interpolation", () => {
  assert(htmlSafe("<script>alert('x')</script>") === "&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;");
});

function assert(condition: boolean): asserts condition {
  if (!condition) throw new Error("Assertion failed");
}
