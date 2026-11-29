"use client";

import { useState } from "react";
import { AppIcon } from "../../../../components/ui-icon";

export function PublicElectionShare({
  electionTitle,
  slug,
  paused = false,
}: {
  electionTitle: string;
  slug: string;
  paused?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const publicPath = `/public-vote/${slug}`;

  async function copyPublicLink() {
    setCopied(false);
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(new URL(publicPath, window.location.origin).toString());
      setCopied(true);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <section className="panel public-election-share" aria-labelledby="public-election-share-title">
      <div className="public-election-share-copy">
        <p className="kicker">READY TO SHARE</p>
        <h2 id="public-election-share-title">Share this public election</h2>
        <p className="muted">
          Send the voting page for <strong>{electionTitle}</strong> to participants.
          They can open it directly without searching for the election.
        </p>
        {paused && (
          <p className="form-hint" role="status">
            Voting is currently paused. The link stays the same, but participants cannot continue until voting resumes.
          </p>
        )}
        {copied && <p className="form-success" role="status">Public voting link copied. You can now share it.</p>}
        {copyError && (
          <p className="form-error" role="alert">
            The link could not be copied automatically. Open the public page and copy its address from your browser.
          </p>
        )}
      </div>
      <div className="public-election-share-actions">
        <button type="button" className="primary-button" onClick={copyPublicLink}>
          <AppIcon name={copied ? "check" : "copy"} size={16} />
          {copied ? "Copied" : "Copy public link"}
        </button>
        <a className="secondary-button" href={publicPath} target="_blank" rel="noopener noreferrer">
          <AppIcon name="external-link" size={16} />
          Open public page
        </a>
      </div>
    </section>
  );
}
