-- Session 7: auto-create a profiles row whenever a new auth.users row is
-- inserted (phone or email signup — both land in auth.users the same way).
--
-- Why SECURITY DEFINER: profiles has NO insert policy for the
-- `authenticated` role (see 20260711054145_rls_policies.sql) — a user
-- never inserts their own profile row directly. This function runs with
-- the privileges of its OWNER (the migration role, which owns the
-- `profiles` table too), so it bypasses RLS via Postgres's normal
-- table-owner bypass — no policy grants this access, ownership does.
-- `search_path` is pinned explicitly, which is required security hygiene
-- for SECURITY DEFINER functions (an unpinned search_path is a known
-- privilege-escalation vector: a malicious `public` schema object could
-- otherwise shadow a built-in name this function relies on).
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, phone, created_at)
  values (
    new.id,
    new.raw_user_meta_data ->> 'display_name',
    new.phone,
    coalesce(new.created_at, now())
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
