import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("signup validates identity fields server-side and returns an explicit confirmation state", async () => {
  const auth = await read("../app/actions/auth.ts");
  const signup = await read("../app/signup/signup-form.tsx");
  const signupPage = await read("../app/signup/page.tsx");
  const profileMigration = await read("../supabase/migrations/20261126090610_0014_auth_profile_provisioning_and_rpc_contract.sql");
  assert.match(auth, /emailSchema = z\.string\(\)\.trim\(\)\.email\(\)\.max\(254\)/);
  assert.match(auth, /displayNameSchema = z\.string\(\)\.trim\(\)\.min\(2\)\.max\(160\)/);
  assert.match(auth, /passwordSchema = z\.string\(\)\.min\(10\)\.max\(128\)/);
  assert.match(auth, /status: "confirmation_required"/);
  assert.match(auth, /data: \{ display_name: displayName\.data \}/);
  assert.match(profileMigration, /new\.raw_user_meta_data->>'display_name'/);
  assert.match(profileMigration, /on_auth_user_created_profile/);
  assert.match(auth, /safeInternalPath/);
  assert.match(signup, /Check your email/);
  assert.match(signup, /Resend confirmation email/);
  assert.match(signup, /Check your inbox and spam or junk folder/);
  assert.match(signup, /Continue to sign in/);
  assert.match(signup, /Already have an account/);
  assert.doesNotMatch(signupPage, /Already have an account/);
});

test("confirmation resend is account-enumeration-safe and explains rate limits", async () => {
  const auth = await read("../app/actions/auth.ts");
  const signup = await read("../app/signup/signup-form.tsx");
  const login = await read("../app/login/login-form.tsx");
  assert.match(auth, /auth\.resend\(/);
  assert.match(auth, /If this address is eligible for confirmation/);
  assert.match(auth, /Delivery may be delayed by security limits/);
  assert.doesNotMatch(auth, /return \{ message: "The confirmation email sending limit/);
  assert.doesNotMatch(auth, /return \{ message: "The password reset email sending limit/);
  assert.match(auth, /Choose a new password that is different from your current password/);
  assert.doesNotMatch(auth, /return \{ error: error\.message/);
  assert.match(signup, /resendConfirmationAction/);
  assert.match(login, /state\.needsConfirmation/);
  assert.match(login, /notice === "callback"/);
  assert.match(login, /Resend confirmation email/);
  assert.match(login, /disabled=\{resendPending \|\| !email\.trim\(\)\}/);
});

test("auth callbacks use the configured Mandate origin and preserve safe destinations", async () => {
  const auth = await read("../app/actions/auth.ts");
  const callback = await read("../app/auth/callback/route.ts");
  const config = await read("../cloudflare.config.ts");
  const types = await read("../types/cloudflare-workers.d.ts");
  assert.match(auth, /env\.MANDATE_SITE_URL/);
  assert.match(auth, /authCallbackUrl\(next\)/);
  assert.match(callback, /env\.MANDATE_SITE_URL/);
  assert.match(callback, /new URL\(next, origin\)/);
  assert.match(callback, /encodeURIComponent\(next\)/);
  assert.doesNotMatch(callback, /Response\.redirect\(new URL\([^\n]*request\.url/);
  assert.match(config, /MANDATE_SITE_URL: bindings\.text/);
  assert.match(types, /MANDATE_SITE_URL: string/);
});

test("signup and login feedback are accessible and prevent duplicate submission", async () => {
  const signup = await read("../app/signup/signup-form.tsx");
  const login = await read("../app/login/login-form.tsx");
  const css = await read("../app/globals.css");
  assert.match(signup, /aria-live="polite"/);
  assert.match(signup, /role="status"/);
  assert.match(signup, /disabled=\{resendPending\}/);
  assert.match(signup, /disabled=\{pending\}/);
  assert.match(login, /role="alert"/);
  assert.match(login, /role="status"/);
  assert.match(login, /disabled=\{pending\}/);
  assert.match(css, /\.auth-confirmation \.form-success h2/);
});
