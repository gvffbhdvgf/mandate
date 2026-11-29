"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resendConfirmationAction, signUpAction, type AuthActionState } from "../actions/auth";
import { AppIcon } from "../components/ui-icon";

const initialState: AuthActionState = {};

export function SignupForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signUpAction, initialState);
  const [resendState, resendAction, resendPending] = useActionState(resendConfirmationAction, initialState);

  if (state.status === "confirmation_required") {
    const email = state.email ?? "";
    const destination = state.next ?? next;

    return (
      <section className="auth-confirmation" aria-labelledby="signup-confirmation-title" aria-live="polite">
        <div className="form-success" role="status">
          <h2 id="signup-confirmation-title">Check your email</h2>
          <p>{state.message}</p>
        </div>
        <p className="form-hint">
          We processed a signup request for <strong>{email}</strong>. If the address is eligible, you will receive a confirmation link. Check your inbox and spam or junk folder.
        </p>
        <form action={resendAction} className="form-stack">
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="next" value={destination} />
          {resendState.error && <p className="form-error" role="alert">{resendState.error}</p>}
          {resendState.message && <p className="form-hint" role="status">{resendState.message}</p>}
          <button className="secondary-button" disabled={resendPending}>
            {resendPending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Requesting email…</> : <><AppIcon name="mail" size={15} /> Resend confirmation email</>}
          </button>
        </form>
        <p className="auth-foot">
          Already confirmed? <Link href={`/login?next=${encodeURIComponent(destination)}`}>Continue to sign in</Link>
        </p>
        <p className="auth-foot">
          Used the wrong email? <Link href={`/signup?next=${encodeURIComponent(destination)}`}>Start again</Link>
        </p>
      </section>
    );
  }

  return (
    <>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <form action={action} className="form-stack">
        <input type="hidden" name="next" value={next} />
        <label>Your name<span className="input-with-icon"><AppIcon name="user" size={17} /><input name="displayName" type="text" autoComplete="name" minLength={2} maxLength={160} required /></span></label>
        <label>Email address<span className="input-with-icon"><AppIcon name="mail" size={17} /><input name="email" type="email" autoComplete="email" maxLength={254} required /></span></label>
        <label>
          Password
          <span className="input-with-icon"><AppIcon name="shield" size={17} /><input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required /></span>
          <small>Use 10–128 characters. Avoid using a password you use elsewhere.</small>
        </label>
        <button className="primary-button" disabled={pending}>{pending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Creating account…</> : <><AppIcon name="user" size={15} /> Create account</>}</button>
      </form>
      <p className="auth-foot">Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></p>
    </>
  );
}
