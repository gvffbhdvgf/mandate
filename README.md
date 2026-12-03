# Mandate

**Organizational elections, made clear.**

Mandate is an organizational election management platform for associations, churches, cooperatives, schools, professional bodies and other member-based organizations.

Production: [mandate.markmachukhu97.workers.dev](https://mandate.markmachukhu97.workers.dev)

## Product scope

- Organization workspaces with role-scoped membership and invitations.
- Resumable election setup with authority confirmation and auditable lifecycle transitions.
- Voter-register import, validation, private staging and explicit commit.
- Registered-voter access and secret-ballot submission, with voter identity separated from ballot choices.
- Public paid-voting flows with participant sessions, Paystack checkout and vote-credit accounting.
- Audited pause, resume, close, tally reconciliation and aggregate-results publication.
- Redacted election activity timelines and authorized CSV/PDF exports.
- Organization-controlled election setup and operation; routine elections do not require per-election platform-operator approval.
- Finance read models, ledger-backed organization payout requests and Paystack disbursement integration. Organization-revenue allocation remains a separate product dependency; an accounting balance is not a stored-value wallet.

## Production architecture

- **Application:** Next.js App Router application delivered through vinext/Vite.
- **Hosting and edge runtime:** Cloudflare Workers.
- **Runtime services:** Cloudflare Workers Cache and the existing Workers KV namespace.
- **Database and current application identity:** Supabase PostgreSQL and Supabase Auth.
- **Communications:** SenderKit for transactional email and web push, with Firebase-backed push delivery.
- **Payments:** Paystack through Supabase Edge Functions for initialization, verification, signed webhooks, settlement reconciliation and disbursement workflows.

The repository's deployed application still uses Supabase Auth. Appwrite is a separately selected authentication direction, not a claim about the current production runtime. Do not reintroduce Resend instructions as the current communications setup.

The runtime does not bind Cloudflare Images; the application does not currently use image optimization.

## Current delivery state

Updated 2026-12-03.

- The application is deployed on the production Cloudflare Worker at the URL above.
- Current `main` commit: `f87becd536181131d2ffdacb4043faad55fc1fc0` — canonical election snapshot hashing fix.
- The latest recorded Mandate CI, Paystack Edge integration and production deployment workflows for that commit completed successfully.
- The snapshot-hash fix normalizes owner-confirmation metadata out of the tally hash while preserving election rules and candidate snapshots. A regression smoke test is included at `supabase/tests/election_snapshot_hash_smoke.sql`.
- A read-only production assurance pass verified the current election snapshot hashes and ballot/submission-control consistency. Those checks did not create tally results or change production election data.
- Production route smoke checks cover `/`, `/login` and `/signup`. They do not prove the full authenticated election lifecycle or live payment journey.
- The full lifecycle and concurrency acceptance suite requires a disposable database. Do not run it against production. A paid hosted Supabase development branch was declined; use a free isolated local/CI database instead.

For detailed operational state, open [the pilot readiness and operations runbook](docs/operations/pilot-readiness.md). Treat its dated entries as historical unless their verification date matches the current state.

## Validation

Requirements: Node.js 22.12+.

Install and run the application locally:

```bash
npm ci
npm run dev:vinext
```

Application checks:

```bash
npm run check
npm run build:vinext
```

Database acceptance and concurrency tests:

```bash
# Run only against a disposable local Supabase/PostgreSQL database.
# Never point SUPABASE_DB_URL at the production project.
npm run test:concurrency
```

The GitHub Actions workflow `.github/workflows/database-acceptance.yml` provisions a disposable local Supabase stack, applies repository migrations, runs rollback-only SQL acceptance tests and runs the independent-session concurrency suite. It is triggered by relevant pull requests or manually; a successful application CI run alone is not evidence that this database suite ran.

## Security and election-integrity principles

- Keep RLS enabled and enforce tenant isolation and role-based authorization server-side.
- Keep voter identity and register data separate from ballot choices.
- Publish aggregate results only after tally reconciliation and authorized publication.
- Keep secrets out of source control and browser bundles.
- Reconcile payment state against verified provider evidence; never grant credits or mark a transfer paid based only on a browser redirect.
- Keep live payment and disbursement operations behind their independent provider, policy, authorization and reconciliation controls.
- Do not describe online elections as tamper-proof, coercion-proof or equivalent to supervised secret paper ballots.

Implementation specifications, decisions, risks and delivery state are maintained in the [Mandate Notion workspace](https://app.notion.com/p/424d7d0ea58d8102a07cc5096b44b0cf). The MagicPath prototype is a visual reference only; its demo data and client-side voting logic are not production election processing.
