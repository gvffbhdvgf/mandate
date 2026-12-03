"use client";

import { useState, useTransition } from "react";
import { castPublicPaidBallot } from "../../actions/public-vote";
import { AppIcon } from "../../components/ui-icon";

type BallotContext = {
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

export function PublicPaidBallot({
  slug,
  initialContext,
  onContextChange,
}: {
  slug: string;
  initialContext: BallotContext;
  onContextChange?: (context: BallotContext) => void;
}) {
  const [context, setContext] = useState(initialContext);
  const updateContext = (next: BallotContext) => {
    setContext(next);
    onContextChange?.(next);
  };
  return (
    <section className="public-ballot-list">
      <div className="public-ballot-instruction">
        <span className="kicker">CAST YOUR BALLOT</span>
        <p>Choose an option in each contest and decide how many vote credits to allocate.</p>
      </div>
      {context.contests.map((contest) => (
        <PaidContest
          key={contest.id}
          slug={slug}
          contest={contest}
          maxCredits={context.creditsRemaining}
          onContextChange={updateContext}
        />
      ))}
    </section>
  );
}

function PaidContest({
  slug,
  contest,
  maxCredits,
  onContextChange,
}: {
  slug: string;
  contest: BallotContext["contests"][number];
  maxCredits: number;
  onContextChange: (context: BallotContext) => void;
}) {
  const [optionId, setOptionId] = useState("");
  const [credits, setCredits] = useState(1);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [receipt, setReceipt] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!optionId || credits < 1 || credits > maxCredits) {
      setError("Select an option and a valid number of credits.");
      return;
    }
    const key = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(key);
    startTransition(async () => {
      const result = await castPublicPaidBallot(slug, contest.id, optionId, credits, key);
      if (result.error) {
        setError(result.error);
      } else {
        setReceipt(result.receiptCode ?? "");
        setIdempotencyKey("");
        if (result.context) onContextChange(result.context as BallotContext);
      }
    });
  }

  return (
    <article className="public-ballot-contest">
      <div className="public-ballot-contest-heading">
        <span className="kicker">CONTEST</span>
        <h3>{contest.title}</h3>
      </div>
      {maxCredits < 1 ? (
        <div className="form-stack">
          <p className="form-hint">No voting credits remain. Add more credits to continue voting.</p>
        </div>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <fieldset className="public-ballot-options">
            <legend>Select one option</legend>
            {contest.options.map((option) => (
              <label className={optionId === option.id ? "public-ballot-option selected" : "public-ballot-option"} key={option.id}>
                <input
                  type="radio"
                  name={`option-${contest.id}`}
                  value={option.id}
                  checked={optionId === option.id}
                  onChange={() => {
                    setOptionId(option.id);
                    setIdempotencyKey("");
                    setReceipt("");
                  }}
                />
                {option.displayName}
              </label>
            ))}
          </fieldset>
          <label>Credits to use
            <input
              type="number"
              min={1}
              max={maxCredits}
              step={1}
              value={credits}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isSafeInteger(next) && next >= 1 && next <= maxCredits) {
                  setCredits(next);
                  setIdempotencyKey("");
                  setReceipt("");
                }
              }}
              required
            />
          </label>
          <button className="primary-button" disabled={pending || !optionId}>
            {pending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Recording ballot…</> : <><AppIcon name="check" size={15} /> Confirm and cast ballot</>}
          </button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {receipt && <p className="form-hint" role="status">Ballot accepted. Receipt: {receipt}</p>}
    </article>
  );
}
