import Link from "next/link";
import { getPublicElectionDetails } from "../../actions/public-vote";
import { AppIcon } from "../../components/ui-icon";
import { PublicParticipantAccess } from "./public-participant-access";

export const dynamic = "force-dynamic";

export default async function PublicVotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const election = await getPublicElectionDetails(slug);

  return (
    <main id="main-content" tabIndex={-1} className="public-election-shell">
      <header className="public-election-top">
        <Link className="brand" href="/">
          <span className="brand-mark">M</span>
          <span>mandate</span>
        </Link>
        <span className="public-election-top-label">PUBLIC ELECTION</span>
      </header>

      {election ? (
        <>
          <section className="public-election-intro">
            <p className="kicker">OPEN PARTICIPATION · BALLOT CHOICES KEPT SEPARATE</p>
            <h1>{election.title}</h1>
            {election.description && <p className="public-election-description">{election.description}</p>}
            <div className="public-election-facts">
              <div className="public-election-price-fact">
                <span>Price per vote</span>
                <strong>KSh {(election.pricePerCreditMinor / 100).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                <small>One credit = one vote unit</small>
              </div>
              <div>
                <span>Credit limit</span>
                <strong>{election.maxCreditsPerParticipant} per session</strong>
              </div>
              <div>
                <span>Voting closes</span>
                <strong>{new Date(election.endsAt).toLocaleString("en-KE", {
                  timeZone: election.timezone,
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}</strong>
              </div>
            </div>
          </section>

          {election.contests.length > 0 && (
            <section className="public-ballot-list public-election-items" aria-labelledby="public-election-items-title">
              <div className="public-ballot-instruction">
                <span className="kicker">ELECTION ITEMS</span>
                <h2 id="public-election-items-title">What you can vote on</h2>
                <p>Review the contests and available options before purchasing voting credits.</p>
              </div>
              {election.contests.map((contest) => (
                <article className="public-ballot-contest" key={contest.id}>
                  <div className="public-ballot-contest-heading">
                    <span className="kicker">CONTEST</span>
                    <h3>{contest.title}</h3>
                  </div>
                  <ul className="public-ballot-preview-options">
                    {contest.options.map((option) => <li key={option.id}>{option.displayName}</li>)}
                  </ul>
                </article>
              ))}
            </section>
          )}

          <section className="public-election-main">
            {election.status === "open" ? (
              <PublicParticipantAccess slug={slug} />
            ) : (
              <div className="public-vote-status">
                <AppIcon name="clock" size={18} />
                <div>
                  <strong>This election is not accepting votes right now.</strong>
                  <p>Check the election opening and closing dates with the organizer.</p>
                </div>
              </div>
            )}
          </section>
          <p className="public-election-footer">Your ballot is kept separate from payment details. Powered by Mandate.</p>
        </>
      ) : (
        <section className="public-election-unavailable">
          <p className="kicker">PUBLIC ELECTION</p>
          <h1>Election unavailable</h1>
          <p>This public election link is invalid or no longer available.</p>
          <Link href="/" className="quiet-button">Return to Mandate</Link>
        </section>
      )}
    </main>
  );
}
