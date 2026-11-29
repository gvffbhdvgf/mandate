-- Run only against disposable local Supabase/Postgres; every fixture is rolled back.
begin;

insert into auth.users(
  id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at
) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','authenticated','authenticated',
    'signup-profile@example.invalid','test-only',null,
    '{"display_name":"  Mandate Account Owner  "}',now(),now()
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','authenticated','authenticated',
    'fallback-name@example.invalid','test-only',now(),
    '{}',now(),now()
  );

do $$ begin
  if not exists (
    select 1 from public.profiles
    where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and display_name='Mandate Account Owner'
  ) then
    raise exception 'SIGNUP_PROFILE_DISPLAY_NAME_NOT_PROVISIONED';
  end if;

  if not exists (
    select 1 from public.profiles
    where id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
      and display_name='fallback-name'
  ) then
    raise exception 'SIGNUP_PROFILE_EMAIL_FALLBACK_NOT_PROVISIONED';
  end if;
end $$;

rollback;
