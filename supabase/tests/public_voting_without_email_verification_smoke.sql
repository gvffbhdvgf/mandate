begin;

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

rollback;
