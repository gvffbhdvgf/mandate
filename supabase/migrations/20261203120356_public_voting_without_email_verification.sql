-- Public voting uses a Supabase-authenticated anonymous session rather than
-- email/phone verification. The participant UUID remains election-scoped;
-- ballot rows continue to contain no participant or contact identifiers.
--
-- Patch the already-deployed function definitions surgically so every other
-- validation, permission, payment, cap and ballot invariant remains unchanged.

do $$
declare
  v_signature text;
  v_old text;
  v_new text;
  v_oid oid;
  v_definition text;
  v_patched text;
begin
  for v_signature, v_old, v_new in
    select * from (values
      (
        'mandate_private.create_election_setup(uuid,jsonb,jsonb)',
        'or coalesce((p_election->>''contact_verification_required'')::boolean,true) is distinct from true then',
        'then'
      ),
      (
        'mandate_private.create_election_setup(uuid,jsonb,jsonb)',
        'v_cap,true,v_user',
        'v_cap,false,v_user'
      ),
      (
        'mandate_private.confirm_election_setup(uuid)',
        '      or not v_e.contact_verification_required' || chr(10),
        ''
      ),
      (
        'mandate_private.open_election(uuid,boolean)',
        '      or not v_e.contact_verification_required' || chr(10),
        ''
      ),
      (
        'mandate_private.guard_public_paid_release()',
        '        or not new.contact_verification_required' || chr(10),
        ''
      ),
      (
        'mandate_private.guard_public_paid_payment_intent_release()',
        '    or not v_e.contact_verification_required' || chr(10),
        ''
      ),
      (
        'mandate_private.create_public_vote_credit_payment_intent(uuid,text,integer,text,text)',
        '    or not v_election.contact_verification_required' || chr(10),
        ''
      ),
      (
        'mandate_private.cast_public_paid_ballot(text,uuid,uuid,integer,boolean,text)',
        '    or not v_election.contact_verification_required then',
        '    then'
      )
    ) as patches(signature, old_text, new_text)
  loop
    v_oid := to_regprocedure(v_signature);
    if v_oid is null then
      raise exception 'PUBLIC_VOTING_FUNCTION_NOT_FOUND: %', v_signature;
    end if;

    v_definition := pg_get_functiondef(v_oid);
    if position(v_old in v_definition) = 0 then
      raise exception 'PUBLIC_VOTING_FUNCTION_PATCH_TARGET_NOT_FOUND: %', v_signature;
    end if;

    v_patched := replace(v_definition, v_old, v_new);
    execute v_patched;
  end loop;
end;
$$;

comment on column public.elections.contact_verification_required is
  'Legacy compatibility field. New public-paid elections set this false; public participation uses a server-managed anonymous session and does not require email or phone verification.';

comment on column public.public_participants.verification_status is
  'Server-managed participant/session state. verified means the Supabase session is valid; it does not imply that an email address or phone number was verified.';

comment on column public.public_participants.auth_user_id is
  'Supabase Auth session identity (including anonymous users) scoped to one election. Never copied to ballots, receipts, provider metadata or public results.';

-- Regression checks: new public-paid election setup is not gated on contact
-- verification, and the deployed guards no longer treat it as a prerequisite.
do $$
declare
  v_setup text := pg_get_functiondef('mandate_private.create_election_setup(uuid,jsonb,jsonb)'::regprocedure);
  v_confirm text := pg_get_functiondef('mandate_private.confirm_election_setup(uuid)'::regprocedure);
  v_open text := pg_get_functiondef('mandate_private.open_election(uuid,boolean)'::regprocedure);
  v_release text := pg_get_functiondef('mandate_private.guard_public_paid_release()'::regprocedure);
  v_payment text := pg_get_functiondef('mandate_private.guard_public_paid_payment_intent_release()'::regprocedure);
  v_intent text := pg_get_functiondef('mandate_private.create_public_vote_credit_payment_intent(uuid,text,integer,text,text)'::regprocedure);
  v_cast text := pg_get_functiondef('mandate_private.cast_public_paid_ballot(text,uuid,uuid,integer,boolean,text)'::regprocedure);
begin
  if position('v_cap,false,v_user' in v_setup) = 0
    or position('is distinct from true' in v_setup) > 0 then
    raise exception 'NEW_PUBLIC_PAID_ELECTIONS_MUST_NOT_REQUIRE_CONTACT_VERIFICATION';
  end if;

  if position('not v_e.contact_verification_required' in v_confirm || v_open) > 0
    or position('not new.contact_verification_required' in v_release) > 0
    or position('not v_e.contact_verification_required' in v_payment) > 0
    or position('not v_election.contact_verification_required' in v_intent) > 0
    or position('not v_election.contact_verification_required' in v_cast) > 0 then
    raise exception 'PUBLIC_VOTING_CONTACT_VERIFICATION_GATE_REMAINS';
  end if;
end;
$$;
