"use client";

import { useEffect, useRef, useState } from "react";
import {
  initializePublicVoteCreditCheckout,
  startPublicParticipantSession,
  verifyPublicVoteCreditPayment,
  type PublicPaidBallotContext,
} from "../../actions/public-vote";
import { AppIcon } from "../../components/ui-icon";
import { PublicPaidBallot } from "./public-paid-ballot";

type ParticipantElection = {
  title: string;
  currency: string;
  pricePerCreditMinor: number;
  maxCreditsPerParticipant: number;
  endsAt: string;
  timezone: string;
  creditsRemaining: number;
  checkoutEnabled: boolean;
};

type CheckoutSession = { accessCode: string; reference: string };

export function PublicParticipantAccess({ slug }: { slug: string }) {
  const started = useRef(false);
  const [participant, setParticipant] = useState<ParticipantElection | null>(null);
  const [context, setContext] = useState<PublicPaidBallotContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutPending, setCheckoutPending] = useState(false);
  const [checkout, setCheckout] = useState<CheckoutSession | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let active = true;
    void startPublicParticipantSession(slug).then((result) => {
      if (!active) return;
      if (result.error || !result.election) {
        setLoadingError(result.error ?? "We could not start your voting session.");
        return;
      }
      setParticipant(result.election);
      setContext(result.ballotContext ?? null);
      if (result.election.creditsRemaining > 0 && !result.ballotContext) {
        setLoadingError("Your voting balance could not be loaded. Reload this page before making a payment or casting a ballot.");
      }
      setCheckoutOpen(result.election.creditsRemaining < 1);
    }).catch(() => {
      if (active) setLoadingError("We could not start your voting session. Reload and try again.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [slug]);

  async function verifyPayment(reference: string) {
    setCheckoutPending(true);
    setError("");
    const result = await verifyPublicVoteCreditPayment(reference, slug);
    if (result.verified && result.context) {
      setContext(result.context);
      setParticipant((current) => current
        ? { ...current, creditsRemaining: result.context!.creditsRemaining }
        : current);
      setCheckout(null);
      setIdempotencyKey("");
      setCheckoutOpen(false);
      setMessage("Payment confirmed. Your voting credits are ready.");
      setEmail("");
      setName("");
      setPhone("");
    } else if (result.pending) {
      setMessage(result.message ?? "Paystack is still confirming your payment.");
    } else if (result.verified) {
      setCheckout(null);
      setIdempotencyKey("");
      setMessage(result.error ?? "Payment confirmed. Reload this page to load your voting credits.");
    } else {
      setError(result.error ?? "Payment is not confirmed yet.");
    }
    setCheckoutPending(false);
  }

  async function openPaystackPopup(session: CheckoutSession) {
    try {
      const { default: Paystack } = await import("@paystack/inline-js");
      const popup = new Paystack();
      popup.resumeTransaction(session.accessCode, {
        onSuccess: (transaction) => { void verifyPayment(transaction.reference); },
        onCancel: () => setMessage("Checkout closed. No vote credits are added until Paystack confirms payment. You can reopen this checkout."),
        onError: (popupError) => setError(popupError.message || "Paystack could not open checkout. Try again."),
      });
    } catch {
      setError("Paystack checkout could not be opened. Please try again.");
    }
  }

  async function beginCheckout(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!participant) {
      setError("Your voting session is not ready. Reload the page and try again.");
      return;
    }
    setCheckoutPending(true);
    const [firstName = "", ...lastParts] = name.trim().split(/\s+/).filter(Boolean);
    const lastName = lastParts.join(" ");
    const key = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(key);
    const result = await initializePublicVoteCreditCheckout(slug, quantity, key, {
      email,
      firstName,
      lastName,
      phone,
    });
    if (result.error || !result.accessCode || !result.reference) {
      setError(result.error ?? "We could not prepare Paystack checkout.");
      setCheckoutPending(false);
      return;
    }
    const nextSession = { accessCode: result.accessCode, reference: result.reference };
    setCheckout(nextSession);
    setCheckoutPending(false);
    await openPaystackPopup(nextSession);
  }

  if (loading) {
    return <div className="public-vote-status" role="status"><AppIcon name="loader" className="icon-spin" size={18} /> Preparing your ballot…</div>;
  }
  if (loadingError) return <p className="form-error" role="alert">{loadingError}</p>;
  if (!participant) return null;

  const totalMinor = participant.pricePerCreditMinor * quantity;
  const showBallot = Boolean(context && context.creditsRemaining > 0);

  return (
    <section className="public-participant-flow">
      {showBallot && context && (
        <div className="public-vote-balance">
          <div>
            <span className="kicker">YOUR VOTING BALANCE</span>
            <strong>{context.creditsRemaining}</strong>
            <span>available vote credits</span>
          </div>
          {participant.checkoutEnabled && (
            <button type="button" className="quiet-button" onClick={() => setCheckoutOpen((open) => !open)}>
              <AppIcon name="plus" size={15} /> {checkoutOpen ? "Hide purchase" : "Buy more credits"}
            </button>
          )}
        </div>
      )}

      {showBallot && context && (
        <PublicPaidBallot
          slug={slug}
          initialContext={context}
          onContextChange={(next) => {
            setContext(next);
            setParticipant((current) => current ? { ...current, creditsRemaining: next.creditsRemaining } : current);
          }}
        />
      )}

      {(!showBallot || checkoutOpen) && (
        <section className="public-vote-checkout">
          <div className="public-vote-checkout-heading">
            <p className="kicker">{showBallot ? "ADD VOTING CREDITS" : "START VOTING"}</p>
            <h2>{showBallot ? "Add more votes" : "Get your voting credits"}</h2>
            <p>Choose how many votes you want. Pay securely in the Paystack popup, then cast your ballot here.</p>
          </div>

          {!participant.checkoutEnabled ? (
            <p className="form-hint" role="status">New credit purchases are temporarily paused. Any credits you already have remain available for voting.</p>
          ) : (
            <>
              <form className="form-stack" onSubmit={beginCheckout}>
                <label>Number of vote credits
                  <input
                    type="number"
                    min={1}
                    max={participant.maxCreditsPerParticipant}
                    step={1}
                    value={quantity}
                    disabled={Boolean(checkout)}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      if (Number.isSafeInteger(next) && next >= 1 && next <= participant.maxCreditsPerParticipant) {
                        setQuantity(next);
                        setIdempotencyKey("");
                        setCheckout(null);
                      }
                    }}
                    required
                  />
                </label>

                <div className="public-vote-total">
                  <span>Amount to pay</span>
                  <strong>KSh {(totalMinor / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                  <small>{quantity} credit{quantity === 1 ? "" : "s"} × KSh {(participant.pricePerCreditMinor / 100).toFixed(2)} per credit</small>
                </div>

                <details className="public-vote-details">
                  <summary>Share your details (optional) · Vote anonymously by default</summary>
                  <p className="public-vote-details-intro">You can leave everything blank. No sign-up, email verification or phone verification is required.</p>
                  <label>Name (optional)
                    <input value={name} onChange={(event) => setName(event.target.value)} maxLength={160} autoComplete="name" disabled={Boolean(checkout)} placeholder="Your name" />
                  </label>
                  <label>Email (optional, for your payment receipt)
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      maxLength={254}
                      autoComplete="email"
                      placeholder="you@example.com"
                      disabled={Boolean(checkout)}
                    />
                  </label>
                  <label>Phone (optional)
                    <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={24} autoComplete="tel" disabled={Boolean(checkout)} placeholder="+254…" />
                  </label>
                  <small>Details you provide are sent to Paystack with the payment only. They are not attached to your ballot or vote choice.</small>
                </details>

                {checkout ? (
                  <div className="form-stack">
                    <button type="button" className="primary-button" disabled={checkoutPending} onClick={() => void openPaystackPopup(checkout)}>
                      <AppIcon name="credit-card" size={16} /> Reopen Paystack checkout
                    </button>
                    <button type="button" className="quiet-button" disabled={checkoutPending} onClick={() => void verifyPayment(checkout.reference)}>
                      {checkoutPending ? "Checking payment…" : "Check payment status"}
                    </button>
                  </div>
                ) : (
                  <button className="primary-button" disabled={checkoutPending}>
                    {checkoutPending
                      ? <><AppIcon name="loader" size={16} className="icon-spin" /> Preparing secure checkout…</>
                      : <><AppIcon name="credit-card" size={16} /> Pay KSh {(totalMinor / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} with Paystack</>}
                  </button>
                )}
              </form>
              <p className="public-vote-privacy-note">Vote anonymously or share optional details. Paystack requires an email field for every transaction; if you leave it blank, Mandate supplies a unique transaction-only address. No email or phone is verified, and no receipt email can reach you unless you provide your own address. Payment records and ballot choices remain separate.</p>
            </>
          )}
        </section>
      )}

      {message && <p className="form-hint" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
}
