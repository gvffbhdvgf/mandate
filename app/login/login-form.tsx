"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { resendConfirmationAction, signInAction, type AuthActionState } from "../actions/auth";
import { AppIcon } from "../components/ui-icon";

const initialState: AuthActionState = {};

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const [state, action, pending] = useActionState(signInAction, initialState);
  const [resendState, resendAction, resendPending] = useActionState(resendConfirmationAction, initialState);
  const [email, setEmail] = useState("");
  const showResend = notice === "confirm" || notice === "callback" || state.needsConfirmation;

  return (
    <>
      {notice === "confirm" && (
        <p className="form-hint" role="status">
          Your account request is recorded. Confirm your email address before signing in. If you have not received the message, enter your email below and request another.
        </p>
      )}
      {notice === "callback" && (
        <p className="form-error" role="alert">
          That confirmation link is missing, expired or already used. Sign in if you've already confirmed, or request a fresh confirmation email below.
        </p>
      )}
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <form action={action} className="form-stack">
        <input type="hidden" name="next" value={next} />
        <label>Email address
          <span className="input-with-icon"><AppIcon name="mail" size={17} /><input name="email" type="email" autoComplete="username" maxLength={254} value={email}
            onChange={(event) => setEmail(event.target.value)} required /></span>
        </label>
        <label>Password<span className="input-with-icon"><AppIcon name="shield" size={17} /><input name="password" type="password" autoComplete="current-password" required /></span></label>
        <p className="auth-foot"><Link href={`/forgot-password?next=${encodeURIComponent(next)}`}>Forgot your password?</Link></p>
        <button className="primary-button" disabled={pending}>{pending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Signing in…</> : <><AppIcon name="user" size={15} /> Sign in</>}</button>
      </form>
      {showResend && (
        <form action={resendAction} className="form-stack">
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="next" value={next} />
          <p className="form-hint">Use the same email address you entered above. Confirmation requests are limited to protect your account.</p>
          {resendState.error && <p className="form-error" role="alert">{resendState.error}</p>}
          {resendState.message && <p className="form-hint" role="status">{resendState.message}</p>}
          <button className="secondary-button" disabled={resendPending || !email.trim()}>
            {resendPending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Requesting email…</> : <><AppIcon name="mail" size={15} /> Resend confirmation email</>}
          </button>
        </form>
      )}
    </>
  );
}
