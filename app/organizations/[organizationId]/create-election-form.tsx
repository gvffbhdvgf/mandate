"use client";

import { useState, useTransition } from "react";
import { AppIcon } from "../../components/ui-icon";
import {
  finalizeAndConfirmElectionSetupAction,
  saveElectionSetupDraftAction,
} from "../../actions/elections";

type OptionDraft = { display_name: string; profile: string };
type ContestDraft = {
  title: string; description: string; is_required: boolean;
  tie_policy: "runoff" | "declared_tie" | "external_resolution";
  options: OptionDraft[];
};
type WizardPayload = {
  election: {
    title: string; description: string; voting_mode: "registered_single" | "registered_weighted" | "public_paid";
    public_slug: string; currency: "KES"; price_per_credit_minor: string;
    max_credits_per_participant: string; contact_verification_required: boolean;
    starts_at: string; ends_at: string; timezone: string;
    result_visibility: "private" | "members" | "public";
  };
  contests: ContestDraft[];
};
type SavedDraft = { id: string; title: string; current_step: number; payload: unknown; updated_at: string };

const emptyPayload = (): WizardPayload => ({
  election: {
    title: "", description: "", voting_mode: "registered_single",
    public_slug: "", currency: "KES", price_per_credit_minor: "", max_credits_per_participant: "",
    contact_verification_required: true,
    starts_at: "", ends_at: "", timezone: "Africa/Nairobi", result_visibility: "private",
  },
  contests: [{
    title: "", description: "", is_required: true, tie_policy: "declared_tie",
    options: [{ display_name: "", profile: "" }, { display_name: "", profile: "" }],
  }],
});

function parseKesPriceToMinor(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d{1,9}(?:\.\d{0,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

function kesMinorToInput(value: string): string {
  const minor = Number(value);
  if (!Number.isSafeInteger(minor) || minor <= 0) return "";
  const whole = Math.floor(minor / 100);
  const fraction = minor % 100;
  if (fraction === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(2, "0").replace(/0$/, "")}`;
}

function normalizeKesPriceInput(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, "");
  const [whole = "", ...fractions] = cleaned.split(".");
  const normalizedWhole = whole.slice(0, 9);
  if (!fractions.length) return normalizedWhole;
  return `${normalizedWhole || "0"}.${fractions.join("").slice(0, 2)}`;
}

function localDateTimeValue(iso: string, timezone: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}`;
}

function isoFromLocalDateTime(value: string, timezone: string): string {
  if (!value) return "";
  const desired = new Date(`${value}:00Z`);
  if (Number.isNaN(desired.getTime())) throw new Error("Invalid local date/time");
  let candidate = desired.getTime();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(candidate));
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
    const representedAsUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
    candidate = desired.getTime() - (representedAsUtc - candidate);
  }
  const iso = new Date(candidate).toISOString();
  if (localDateTimeValue(iso, timezone) !== value) {
    throw new Error("This local time does not exist in the selected timezone");
  }
  return iso;
}

function resumePayload(value: unknown): WizardPayload {
  if (!value || typeof value !== "object") return emptyPayload();
  const candidate = value as Partial<WizardPayload>;
  const base = emptyPayload();
  return {
    election: { ...base.election, ...(candidate.election ?? {}) },
    contests: Array.isArray(candidate.contests) && candidate.contests.length
      ? candidate.contests.map((contest) => ({
          ...base.contests[0], ...contest,
          options: Array.isArray(contest.options) && contest.options.length
            ? contest.options.map((option) => ({ ...option }))
            : base.contests[0].options,
        }))
      : base.contests,
  };
}

export function CreateElectionForm({
  organizationId, drafts = [],
}: { organizationId: string; drafts?: SavedDraft[] }) {
  const [payload, setPayload] = useState<WizardPayload>(emptyPayload);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [step, setStep] = useState(1);
  const [authorityConfirmed, setAuthorityConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();

  const save = async (nextStep = step): Promise<string | null> => {
    setError("");
    const priceMinor = election.voting_mode === "public_paid" && step >= 3
      ? parseKesPriceToMinor(priceInput)
      : Number(election.price_per_credit_minor) || null;
    if (election.voting_mode === "public_paid" && step >= 3 && !priceMinor) {
      setError("Enter a valid KSh price with up to two decimal places.");
      return null;
    }
    const payloadToSave: WizardPayload = {
      ...payload,
      election: {
        ...payload.election,
        ...(election.voting_mode === "public_paid"
          ? {
              price_per_credit_minor: priceMinor ? String(priceMinor) : election.price_per_credit_minor,
              contact_verification_required: false,
            }
          : {}),
      },
    };
    const result = await saveElectionSetupDraftAction({
      organizationId, draftId, payload: JSON.stringify(payloadToSave), currentStep: nextStep,
    });
    if (result.error || !result.draftId) {
      setError(result.error ?? "Draft save failed.");
      return null;
    }
    setDraftId(result.draftId);
    setNotice("Draft saved securely. You can return to it from this organization workspace.");
    return result.draftId;
  };

  const updateElection = (field: keyof WizardPayload["election"], value: string) => {
    setPayload((current) => ({
      ...current,
      election: {
        ...current.election,
        [field]: value,
        ...(field === "voting_mode" && value === "public_paid"
          ? { contact_verification_required: false }
          : {}),
      },
    }));
  };

  const updateContest = (index: number, field: keyof ContestDraft, value: unknown) => {
    setPayload((current) => ({
      ...current,
      contests: current.contests.map((contest, i) => i === index ? { ...contest, [field]: value } : contest),
    }));
  };

  const updateOption = (contestIndex: number, optionIndex: number, field: keyof OptionDraft, value: string) => {
    setPayload((current) => ({
      ...current,
      contests: current.contests.map((contest, ci) => ci !== contestIndex ? contest : ({
        ...contest,
        options: contest.options.map((option, oi) => oi === optionIndex ? { ...option, [field]: value } : option),
      })),
    }));
  };

  const moveNext = () => startTransition(async () => {
    if (await save(step + 1)) setStep((current) => Math.min(6, current + 1));
  });

  const saveProgress = () => startTransition(async () => { await save(); });

  const finish = () => startTransition(async () => {
    if (!authorityConfirmed) {
      setError("Confirm that you have authority to approve this election setup.");
      return;
    }
    const savedDraftId = await save(6);
    if (!savedDraftId) return;
    const result = await finalizeAndConfirmElectionSetupAction({
      draftId: savedDraftId, authorityConfirmed,
    });
    if (result.error) {
      if (result.electionId) window.location.assign(`/organizations/${organizationId}/elections/${result.electionId}`);
      else setError(result.error);
      return;
    }
    if (result.electionId) window.location.assign(`/organizations/${organizationId}/elections/${result.electionId}`);
  });

  const startNew = () => {
    setPayload(emptyPayload()); setDraftId(null); setPriceInput(""); setStep(1);
    setAuthorityConfirmed(false); setError(""); setNotice("");
  };

  const resume = (draft: SavedDraft) => {
    const resumed = resumePayload(draft.payload);
    if (resumed.election.voting_mode === "public_paid") resumed.election.contact_verification_required = false;
    setPayload(resumed); setPriceInput(kesMinorToInput(resumed.election.price_per_credit_minor));
    setDraftId(draft.id);
    setStep(Math.min(6, Math.max(1, draft.current_step)));
    setAuthorityConfirmed(false); setError(""); setNotice("Resumed saved election setup.");
  };

  const election = payload.election;

  return (
    <div className="form-stack election-form">
      {drafts.length > 0 && (
        <section className="form-section">
          <div className="form-section-title">Continue a saved setup</div>
          <div className="organization-list">
            {drafts.map((draft) => (
              <button type="button" className="organization-item" key={draft.id}
                onClick={() => resume(draft)} disabled={pending}>
                <span><strong>{draft.title}</strong><small>Step {draft.current_step} of 6 · Saved {new Date(draft.updated_at).toLocaleString("en-KE")}</small></span>
                <span className="status-pill"><AppIcon name="clock" size={13} /> Resume</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="wizard-step-heading">
        <div className="wizard-progress" role="img" aria-label={`Step ${step} of 6`}>
          {Array.from({ length: 6 }, (_, index) => (
            <span key={index} className={index + 1 <= step ? "is-complete" : ""} />
          ))}
        </div>
        <p className="kicker">ELECTION SETUP · STEP {step} OF 6</p>
        <h2>{["Election identity","Choose how people vote","Participation and pricing","Contests and options","Schedule and results","Review your election"][step - 1]}</h2>
        <p>{["Give the election a clear name and purpose.","Choose the voting experience that fits this election.","Set the public link, price and participation limit.","Add each contest and the available choices.","Choose when voting opens and closes.","Check the details before creating the election."][step - 1]}</p>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-hint" role="status">{notice}</p>}

      {step === 1 && <>
        <label>Election name
          <input value={election.title} onChange={(event) => updateElection("title", event.target.value)}
            placeholder="e.g. Annual leadership election" minLength={2} maxLength={160} required />
        </label>
        <label>Description (optional)
          <textarea value={election.description} onChange={(event) => updateElection("description", event.target.value)}
            rows={3} maxLength={5000} placeholder="Purpose and scope of this election" />
        </label>
      </>}

      {step === 2 && <>
        <label>Voting method
          <select value={election.voting_mode} onChange={(event) => updateElection("voting_mode", event.target.value)}>
            <option value="registered_single">One person, one vote</option>
            <option value="registered_weighted">Weighted voting (registered voters)</option>
            <option value="public_paid">Public paid voting (open access)</option>
          </select>
        </label>
        {election.voting_mode === "public_paid" ? (
          <p className="form-hint">Anyone with the public link can participate without signing up or verifying an email or phone number. They can vote anonymously; Paystack collects an email only to process a payment.</p>
        ) : (
          <p className="form-hint">Registered-voter elections use the organization's voter roll and private access invitations.</p>
        )}
      </>}

      {step === 3 && <>
        {election.voting_mode === "public_paid" ? (
          <div className="panel form-stack">
            <h3>Public participant and credit rules</h3>
            <label>Public election URL slug
              <input value={election.public_slug} onChange={(event) => updateElection("public_slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/--+/g, "-").replace(/^-+|-+$/g, "").replace(/^-+|-+$/g, "").slice(0, 80))}
                placeholder="e.g. annual-leadership-2027" maxLength={80} required />
            </label>
            <label>Price per voting credit
              <span className="price-input-wrap">
                <span aria-hidden="true">KSh</span>
                <input type="text" inputMode="decimal" autoComplete="off"
                  value={priceInput} placeholder="e.g. 20 or 20.50" maxLength={12}
                  onChange={(event) => {
                    const next = normalizeKesPriceInput(event.target.value);
                    setPriceInput(next);
                    const minor = parseKesPriceToMinor(next);
                    updateElection("price_per_credit_minor", minor ? String(minor) : "");
                  }} required />
              </span>
              <small>Type the amount naturally. Whole amounts stay whole; add cents only when needed.</small>
            </label>
            <label>Maximum credits per voting session
              <input type="number" min={1} step={1} value={election.max_credits_per_participant}
                onChange={(event) => updateElection("max_credits_per_participant", event.target.value)} required />
            </label>
            <div className="public-vote-price-summary">
              <span>Price per vote credit</span>
              <strong>{parseKesPriceToMinor(priceInput) ? "KSh " + (parseKesPriceToMinor(priceInput)! / 100).toFixed(2) : "Enter a price"}</strong>
              <small>One credit gives one vote unit. The total is calculated and verified on the server before checkout.</small>
            </div>
            <p className="form-hint">Name, email and phone are optional. Voters can leave every field blank and vote anonymously. Paystack requires an email field for checkout, so Mandate generates a unique transaction-only address when none is supplied. No contact details are verified or attached to ballot choices.</p>
          </div>
        ) : (
          <>
            <div className="panel">
              <h3>Participation requirements</h3>
              <p className="muted">This election uses a registered voter roll. Before it can open, the organization must import eligible voters and issue each eligible voter their private access invitation.</p>
              <ul>
                <li>Only eligible, registered voters can participate.</li>
                <li>Contact verification remains required by the current election policy.</li>
                <li>One-vote elections enforce a weight of exactly one per voter.</li>
                <li>Weighted voting is limited to the organization-managed voter register.</li>
              </ul>
            </div>
            <p className="form-hint">These are enforced participation controls, not optional display settings.</p>
          </>
        )}
      </>}

      {step === 4 && <>
        {payload.contests.map((contest, contestIndex) => (
          <section className="panel form-stack" key={contestIndex}>
            <div className="panel-heading"><h3>Contest {contestIndex + 1}</h3>
              {payload.contests.length > 1 && <button type="button" className="quiet-button"
                onClick={() => setPayload((current) => ({ ...current, contests: current.contests.filter((_, i) => i !== contestIndex) }))}><AppIcon name="close" size={14} /> Remove</button>}
            </div>
            <label>Contest name
              <input value={contest.title} onChange={(event) => updateContest(contestIndex, "title", event.target.value)}
                placeholder="e.g. Chairperson" minLength={2} maxLength={160} />
            </label>
            <label>Description (optional)
              <textarea value={contest.description} onChange={(event) => updateContest(contestIndex, "description", event.target.value)} rows={2} maxLength={5000} />
            </label>
            <label className="checkbox-row"><input type="checkbox" checked={contest.is_required}
              onChange={(event) => updateContest(contestIndex, "is_required", event.target.checked)} /> Voters must make a selection in this contest</label>
            <label>Tie policy
              <select value={contest.tie_policy} onChange={(event) => updateContest(contestIndex, "tie_policy", event.target.value)}>
                <option value="declared_tie">Declare a tie</option>
                <option value="runoff">Runoff election</option>
                <option value="external_resolution">External resolution</option>
              </select>
            </label>
            <div className="form-section-title">Candidates / options</div>
            {contest.options.map((option, optionIndex) => (
              <div className="form-stack" key={optionIndex}>
                <label>Option {optionIndex + 1}
                  <input value={option.display_name} onChange={(event) => updateOption(contestIndex, optionIndex, "display_name", event.target.value)}
                    placeholder="Candidate or option name" maxLength={160} />
                </label>
                <label>Profile (optional)
                  <textarea value={option.profile} onChange={(event) => updateOption(contestIndex, optionIndex, "profile", event.target.value)} rows={2} maxLength={5000} />
                </label>
                {contest.options.length > 2 && <button type="button" className="quiet-button"
                  onClick={() => updateContest(contestIndex, "options", contest.options.filter((_, i) => i !== optionIndex))}><AppIcon name="close" size={14} /> Remove option</button>}
              </div>
            ))}
            <button type="button" className="secondary-button"
              onClick={() => updateContest(contestIndex, "options", [...contest.options, { display_name: "", profile: "" }])}
              disabled={contest.options.length >= 50}><AppIcon name="plus" size={15} /> Add option</button>
          </section>
        ))}
        <button type="button" className="secondary-button" onClick={() => setPayload((current) => ({
          ...current, contests: [...current.contests, {
            title: "", description: "", is_required: true, tie_policy: "declared_tie",
            options: [{ display_name: "", profile: "" }, { display_name: "", profile: "" }],
          }],
        }))} disabled={payload.contests.length >= 10}><AppIcon name="plus" size={15} /> Add contest</button>
        <p className="form-hint">Each election supports 1–10 contests and 2–50 options per contest.</p>
      </>}

      {step === 5 && <>
        <label>Election timezone
          <select value={election.timezone} onChange={(event) => updateElection("timezone", event.target.value)}>
            <option value="Africa/Nairobi">East Africa Time — Nairobi</option>
            <option value="Africa/Kampala">East Africa Time — Kampala</option>
            <option value="Africa/Dar_es_Salaam">East Africa Time — Dar es Salaam</option>
            <option value="Africa/Johannesburg">South Africa Standard Time — Johannesburg</option>
            <option value="Europe/London">United Kingdom — London</option>
            <option value="UTC">Coordinated Universal Time — UTC</option>
            <option value="America/New_York">Eastern Time — New York</option>
          </select>
        </label>
        <div className="form-two-column">
          <label>Voting starts
            <input type="datetime-local" value={localDateTimeValue(election.starts_at, election.timezone)}
              onChange={(event) => {
                try { updateElection("starts_at", isoFromLocalDateTime(event.target.value, election.timezone)); setError(""); }
                catch { setError("That start time does not exist in the selected timezone. Choose another time."); }
              }} />
          </label>
          <label>Voting ends
            <input type="datetime-local" value={localDateTimeValue(election.ends_at, election.timezone)}
              onChange={(event) => {
                try { updateElection("ends_at", isoFromLocalDateTime(event.target.value, election.timezone)); setError(""); }
                catch { setError("That end time does not exist in the selected timezone. Choose another time."); }
              }} />
          </label>
        </div>
        <label>Results visibility
          <select value={election.result_visibility} onChange={(event) => updateElection("result_visibility", event.target.value)}>
            <option value="private">Private to election administrators</option>
            <option value="members">Organization members</option>
            <option value="public">Public aggregate results</option>
          </select>
        </label>
        <p className="form-hint">Start and end times are interpreted in the selected timezone and stored as timezone-aware timestamps.</p>
      </>}

      {step === 6 && <>
        <section className="panel form-stack">
          <h3>{election.title || "Untitled election"}</h3>
          <p className="muted">{election.voting_mode.replaceAll("_", " ")} · {election.result_visibility} results · {election.timezone}</p>
          <p>{election.description || "No description supplied."}</p>
          {election.voting_mode === "public_paid" && (
            <div className="form-hint">
              <p>Public URL: /public-vote/{election.public_slug || "slug-required"}</p>
              <p>Price per credit: {election.price_per_credit_minor
                ? `KSh ${(Number(election.price_per_credit_minor) / 100).toFixed(2)}`
                : "Not set"}</p>
              <p>Maximum credits per voting session: {election.max_credits_per_participant || "not set"}</p>
              <p>Voter account or email OTP: not required</p>
              <p>Ballot identity: anonymous by default</p>
              <p>Contact details: optional. Leave them blank to vote anonymously; no email or phone verification.</p>
              <p>Paystack checkout: opens in a popup. If no email is supplied, Mandate creates a unique transaction-only address.</p>
              <p>Platform approval: not required. Your organization confirms and opens this election.</p>
            </div>
          )}
          <p>Starts: {election.starts_at ? new Date(election.starts_at).toLocaleString("en-KE", { timeZone: election.timezone }) : "Not set"}</p>
          <p>Ends: {election.ends_at ? new Date(election.ends_at).toLocaleString("en-KE", { timeZone: election.timezone }) : "Not set"}</p>
          {payload.contests.map((contest, index) => (
            <div key={index}><strong>{index + 1}. {contest.title || "Untitled contest"}</strong>
              <p className="muted">{contest.is_required ? "Required" : "Optional"} · {contest.tie_policy.replaceAll("_", " ")}</p>
              <ul>{contest.options.map((option, oi) => <li key={oi}>{option.display_name || "Unnamed option"}{option.profile ? ` — ${option.profile}` : ""}</li>)}</ul>
            </div>
          ))}
        </section>
        <label className="checkbox-row">
          <input type="checkbox" checked={authorityConfirmed} onChange={(event) => setAuthorityConfirmed(event.target.checked)} />
          I confirm that I am authorized to approve these election rules, contests, options, and schedule on behalf of this organization.
        </label>
        <p className="form-hint">This confirmation is recorded server-side against a cryptographic hash of the reviewed configuration. Any later configuration change invalidates the confirmation and requires re-approval.</p>
      </>}

      <div className="form-two-column">
        {step > 1 && <button type="button" className="quiet-button" onClick={() => setStep((current) => current - 1)} disabled={pending}><AppIcon name="chevron-right" size={15} className="icon-rotate-180" /> Back</button>}
        {step < 6 ? (
          <button type="button" className="primary-button" onClick={moveNext} disabled={pending}>
            {pending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Saving…</> : <>{step === 5 ? "Review setup" : "Save and continue"} <AppIcon name="chevron-right" size={15} /></>}
          </button>
        ) : (
          <button type="button" className="primary-button" onClick={finish} disabled={pending || !authorityConfirmed}>
            {pending ? <><AppIcon name="loader" size={15} className="icon-spin" /> Confirming setup…</> : <><AppIcon name="shield" size={15} /> Confirm authority and create election</>}
          </button>
        )}
      </div>
      <button type="button" className="quiet-button" onClick={saveProgress} disabled={pending}><AppIcon name="check" size={15} /> Save progress</button>
      {draftId && <button type="button" className="quiet-button" onClick={startNew} disabled={pending}><AppIcon name="plus" size={15} /> Start a separate election</button>}
    </div>
  );
}
