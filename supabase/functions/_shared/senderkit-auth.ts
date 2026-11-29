export const PUBLIC_VOTE_OTP_TEMPLATE = "mandate_public_voter_email_verification";

export function isPublicVoteOtpToken(value: string): boolean {
  return /^\d{8}$/.test(value);
}

export type SupabaseAuthEmailAction =
  | "signup" | "magiclink" | "recovery" | "invite" | "email_change"
  | "reauthentication" | "email" | "password_changed_notification"
  | "email_changed_notification" | "phone_changed_notification"
  | "identity_linked_notification" | "identity_unlinked_notification"
  | "mfa_factor_enrolled_notification" | "mfa_factor_unenrolled_notification";

export function isPublicVoteOtpRedirect(value: string | undefined, siteUrl: string | undefined): boolean {
  if (!value || !siteUrl) return false;
  try {
    const callback = new URL(value);
    const site = new URL(siteUrl);
    const next = callback.searchParams.get("next") ?? "";
    return site.protocol === "https:"
      && callback.protocol === "https:"
      && callback.origin === site.origin
      && callback.pathname === "/auth/callback"
      && /^\/public-vote\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(next);
  } catch {
    return false;
  }
}

export function buildConfirmationUrl(
  supabaseUrl: string,
  siteUrl: string,
  tokenHash: string,
  action: string,
  redirectTo?: string,
): string {
  const supabase = new URL(supabaseUrl);
  if (supabase.protocol !== "https:" || supabase.username || supabase.password) {
    throw new Error("SUPABASE_URL_MUST_USE_TRUSTED_HTTPS");
  }
  const site = new URL(siteUrl);
  if (site.protocol !== "https:" && site.hostname !== "localhost") {
    throw new Error("AUTH_SITE_URL_MUST_USE_HTTPS");
  }
  const url = new URL("/auth/v1/verify", supabase);
  url.searchParams.set("token", tokenHash);
  url.searchParams.set("type", action);
  if (redirectTo) {
    const redirect = new URL(redirectTo);
    if (redirect.protocol !== "https:" && redirect.hostname !== "localhost") {
      throw new Error("AUTH_REDIRECT_URL_INVALID");
    }
    url.searchParams.set("redirect_to", redirect.toString());
  }
  return url.toString();
}

export function htmlSafe(value: string | undefined): string {
  return (value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
