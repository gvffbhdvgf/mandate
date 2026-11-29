"use client";

import { useActionState } from "react";
import { requestPasswordResetAction, type AuthActionState } from "../actions/auth";
import { AppIcon } from "../components/ui-icon";

const initialState: AuthActionState = {};

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, initialState);
  return (
    <>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      {state.message && <p className="form-hint" role="status">{state.message}</p>}
      <form action={action} className="form-stack">
        <label>Email address<span className="input-with-icon"><AppIcon name="mail" size={17} /><input name="email" type="email" autoComplete="email" maxLength={254} required /></span></label>
        <button className="primary-button" disabled={pending}>{pending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Requesting…</> : <><AppIcon name="mail" size={15} /> Send password reset email</>}</button>
      </form>
    </>
  );
}
