begin;

do $$
declare
  v_paid_rules jsonb := jsonb_build_object(
    'votingMode','public_paid',
    'startsAt','2026-12-01T08:00:00Z'::timestamptz,
    'endsAt','2026-12-01T18:00:00Z'::timestamptz,
    'timezone','Africa/Nairobi',
    'resultVisibility','public',
    'rulesVersion',1,
    'publicSlug','hash-regression',
    'currency','KES',
    'pricePerCreditMinor',1000,
    'maxCreditsPerParticipant',10,
    'contactVerificationRequired',true,
    'ownerConfirmedAt','2026-11-30T10:00:00Z'::timestamptz,
    'ownerConfirmedBy','00000000-0000-4000-8000-000000000001'::uuid
  );
  v_candidates jsonb := jsonb_build_array(jsonb_build_object(
    'contestId','00000000-0000-4000-8000-000000000002'::uuid,
    'title','Chairperson',
    'required',true,
    'tiePolicy','declared_tie',
    'options',jsonb_build_array(jsonb_build_object(
      'id','00000000-0000-4000-8000-000000000003'::uuid,
      'displayName','Candidate A',
      'profile',null
    ))
  ));
  v_expected_hash text;
  v_actual_hash text;
  v_un_normalized_hash text;
  v_function_definition text;
begin
  v_expected_hash := encode(extensions.digest(
    convert_to((v_paid_rules - 'ownerConfirmedAt' - 'ownerConfirmedBy')::text || v_candidates::text,'UTF8'),
    'sha256'
  ),'hex');
  v_actual_hash := encode(extensions.digest(
    convert_to((v_paid_rules - 'ownerConfirmedAt' - 'ownerConfirmedBy')::text || coalesce(v_candidates::text,''),'UTF8'),
    'sha256'
  ),'hex');
  v_un_normalized_hash := encode(extensions.digest(
    convert_to(v_paid_rules::text || coalesce(v_candidates::text,''),'UTF8'),
    'sha256'
  ),'hex');

  if v_actual_hash is distinct from v_expected_hash then
    raise exception 'Canonical paid-election snapshot hash did not match the setup hash';
  end if;
  if v_un_normalized_hash = v_expected_hash then
    raise exception 'Regression fixture did not distinguish owner metadata from election rules';
  end if;

  v_function_definition := pg_get_functiondef('mandate_private.tally_and_reconcile(uuid)'::regprocedure);
  if strpos(v_function_definition, 'v_e.rules_snapshot - ''ownerConfirmedAt'' - ''ownerConfirmedBy''') = 0 then
    raise exception 'Tally reconciliation does not normalize owner confirmation metadata';
  end if;
  if strpos(v_function_definition, 'ELECTION_SNAPSHOT_HASH_MISMATCH') = 0 then
    raise exception 'Tally snapshot integrity guard is missing';
  end if;
end;
$$;

rollback;
