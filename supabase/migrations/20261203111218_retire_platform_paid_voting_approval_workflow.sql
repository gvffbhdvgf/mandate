-- Retire the platform-operator approval workflow.
-- Keep historical operator/release audit tables for traceability, but remove
-- the callable approval API. Election opening now relies on organization
-- confirmation and election readiness; credit-purchase controls remain separate.

drop function if exists public.get_platform_paid_voting_status();
drop function if exists public.bootstrap_platform_operator();
drop function if exists public.record_platform_paid_voting_requirement(text, text, text, text, timestamptz);
drop function if exists public.authorize_public_paid_election(uuid, boolean);

drop function if exists mandate_private.bootstrap_platform_operator();
drop function if exists mandate_private.get_platform_paid_voting_status();
drop function if exists mandate_private.record_platform_paid_voting_requirement(text, text, text, text, timestamptz);
drop function if exists mandate_private.authorize_public_paid_election(uuid, boolean);
drop function if exists mandate_private.has_current_public_paid_voting_approvals();
