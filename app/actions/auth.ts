"use server";

import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { safeInternalPath } from "../../lib/navigation";

export type AuthActionState = {
  error?: string;
  message?: string;
  needsConfirmation?: boolean;
  status?: "confirmation_required" | "sent";
  email?: string;
  next?: string;
};

type AuthProviderError = {
  code?: string;
  status?: number;
  message: string;
};

const emailSchema = z.string().trim().email().max(254);
const displayNameSchema = z.string().trim().min(2).max(160);
const passwordSchema = z.string().min(10).max(128);

function logProviderFailure(scope: string, error: AuthProviderError) {
  // Provider messages may contain personal data. Keep diagnostics limited to safe metadata.
  console.warn(scope, { code: error.code ?? "unknown", status: error.status ?? null });
}

function logUnexpectedFailure(scope: string, cause: unknown) {
  console.error(scope, { name: cause instanceof Error ? cause.name : "unknown" });
}

function signUpErrorMessage(error: AuthProviderError): string {
  const code = error.code ?? "unknown";
  logProviderFailure("[auth.signup] Supabase rejected sign-up", error);

  if (code === "weak_password") return "Choose a stronger password and try again.";
  if (code === "email_address_invalid") return "Enter a valid email address.";
  if (code === "email_address_not_authorized") return "Mandate could not send a confirmation email to this address. Contact your administrator if you need help.";
  if (code === "over_email_send_rate_limit") return "The confirmation email sending limit has been reached. Wait for it to reset before trying again.";
  if (code === "over_request_rate_limit") return "Too many registration attempts from this connection. Wait a few minutes before trying again.";
  if (code === "signup_disabled" || code === "email_provider_disabled") {
    return "New account registration is temporarily unavailable. Contact your administrator.";
  }
  if (code === "redirect_to_not_allowed") {
    return "Mandate's confirmation address is not configured correctly. Contact your administrator.";
  }
  // Do not reveal whether an email address is already registered.
  return "We couldn't complete registration. If you already have an account, sign in or reset your password.";
}

function canonicalSiteOrigin(): string {
  const configured = env.MANDATE_SITE_URL;
  if (!configured) throw new Error("MANDATE_SITE_URL is not configured");
  const url = new URL(configured);
  if (url.username || url.password || (url.protocol !== "https:" && url.hostname !== "localhost")) {
    throw new Error("MANDATE_SITE_URL must be a trusted HTTPS origin");
  }
  return url.origin;
}

function authCallbackUrl(next: string): string {
  return new URL(`/auth/callback?next=${encodeURIComponent(safeInternalPath(next))}`, canonicalSiteOrigin()).toString();
}

export async function signInAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  const password = String(formData.get("password") ?? "");
  const next = safeInternalPath(String(formData.get("next") ?? ""));
  if (!email.success || !password) return { error: "Enter a valid email address and your password." };

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email: email.data, password });
    if (error) {
      const providerError = error as AuthProviderError;
      logProviderFailure("[auth.signin] Supabase rejected sign-in", providerError);
      if (providerError.code === "email_not_confirmed" || providerError.message.toLowerCase().includes("email not confirmed")) {
        return {
          error: "Your email address still needs confirmation. Use the option below to request a new confirmation email.",
          needsConfirmation: true,
        };
      }
      if (providerError.code === "invalid_credentials") {
        return { error: "The email or password is incorrect. Check your details or reset your password." };
      }
      if (providerError.code === "over_request_rate_limit") {
        return { error: "Too many sign-in attempts from this connection. Wait a few minutes before trying again." };
      }
      if (providerError.code === "over_email_send_rate_limit") {
        return { error: "The email sending limit has been reached. Wait for it to reset before requesting another message." };
      }
      return { error: "Sign-in is temporarily unavailable. Please try again shortly." };
    }
  } catch (cause) {
    logUnexpectedFailure("[auth.signin] Unexpected sign-in failure", cause);
    return { error: "Sign-in is temporarily unavailable. Please try again shortly." };
  }

  redirect(next);
}

export async function signUpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const displayName = displayNameSchema.safeParse(String(formData.get("displayName") ?? ""));
  const email = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  const password = passwordSchema.safeParse(String(formData.get("password") ?? ""));
  const next = safeInternalPath(String(formData.get("next") ?? ""));

  if (!displayName.success) return { error: "Enter your name (2–160 characters)." };
  if (!email.success) return { error: "Enter a valid email address." };
  if (!password.success) return { error: "Use a password between 10 and 128 characters." };

  let sessionCreated = false;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: email.data,
      password: password.data,
      options: {
        emailRedirectTo: authCallbackUrl(next),
        data: { display_name: displayName.data },
      },
    });
    if (error) return { error: signUpErrorMessage(error as AuthProviderError) };
    sessionCreated = Boolean(data.session);
  } catch (cause) {
    logUnexpectedFailure("[auth.signup] Unexpected sign-up failure", cause);
    return { error: "Registration is temporarily unavailable. Please try again shortly." };
  }

  if (sessionCreated) redirect(next);

  return {
    status: "confirmation_required",
    email: email.data,
    next,
    message: "If this email address can be registered, we've requested a confirmation email. Open the link in that message before signing in.",
  };
}

export async function resendConfirmationAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  const next = safeInternalPath(String(formData.get("next") ?? ""));
  if (!email.success) return { error: "Enter a valid email address before requesting another confirmation email." };

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.data,
      options: { emailRedirectTo: authCallbackUrl(next) },
    });
    if (error) {
      logProviderFailure("[auth.confirmation.resend] Supabase rejected resend", error as AuthProviderError);
      if (error.code === "over_email_send_rate_limit") {
        return { message: "The confirmation email sending limit has been reached. Wait for it to reset before requesting another message." };
      }
      if (error.code === "over_request_rate_limit") {
        return { message: "Too many confirmation requests have come from this connection. Wait a few minutes before trying again." };
      }
      if (error.code === "email_address_not_authorized") {
        return { message: "Mandate cannot send confirmation emails to this address right now. Contact your administrator if you need help." };
      }
    }
  } catch (cause) {
    logUnexpectedFailure("[auth.confirmation.resend] Unexpected resend failure", cause);
  }

  // Keep the response identical for existing, missing and already-confirmed addresses.
  return {
    status: "sent",
    message: "We received your request. If this address is eligible for confirmation, a message will be sent. Check your inbox and spam folder. If nothing arrives, wait a few minutes before trying again.",
  };
}

export async function requestPasswordResetAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { error: "Enter a valid email address." };

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
      redirectTo: authCallbackUrl("/reset-password"),
    });
    if (error) {
      logProviderFailure("[auth.password-reset] Supabase rejected reset request", error as AuthProviderError);
      if (error.code === "over_email_send_rate_limit") {
        return { message: "The password reset email sending limit has been reached. Wait for it to reset before requesting another message." };
      }
      if (error.code === "over_request_rate_limit") {
        return { message: "Too many password reset requests have come from this connection. Wait a few minutes before trying again." };
      }
      if (error.code === "email_address_not_authorized") {
        return { message: "We could not send a password reset email right now. Contact your administrator if you need help." };
      }
    }
  } catch (cause) {
    logUnexpectedFailure("[auth.password-reset] Unexpected reset request failure", cause);
  }

  // The same response is returned whether or not an account exists.
  return { message: "If an account exists for that address, a password reset email has been requested. Check your inbox and spam folder." };
}

export async function updatePasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirmPassword") ?? "");
  if (password.length < 10 || password.length > 128) return { error: "Use a password between 10 and 128 characters." };
  if (password !== confirmation) return { error: "The passwords do not match." };

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return { error: "Your reset session is missing or expired. Request a new password reset link." };

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      logProviderFailure("[auth.password-reset] Password update failed", error as AuthProviderError);
      if (error.code === "same_password") return { error: "Choose a new password that is different from your current password." };
      if (error.code === "weak_password") return { error: "Choose a stronger password and try again." };
      return { error: "We couldn't update your password. Request a new reset link and try again." };
    }
  } catch (cause) {
    logUnexpectedFailure("[auth.password-reset] Unexpected password update failure", cause);
    return { error: "Password update is temporarily unavailable. Request a new reset link and try again." };
  }

  redirect("/dashboard");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) logProviderFailure("[auth.signout] Supabase rejected sign-out", error as AuthProviderError);
  redirect("/login");
}
