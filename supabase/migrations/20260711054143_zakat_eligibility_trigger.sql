-- Session 7: the "zakat is special" requirement. A donation of type
-- 'zakat' may only ever reference a case where cases.zakat_eligible is
-- true. A plain CHECK constraint cannot enforce this — CHECK constraints
-- only see the row being written, not other tables — so this is a
-- BEFORE INSERT OR UPDATE trigger that looks up the referenced case and
-- rejects the write outright if it isn't zakat-eligible. This makes a
-- zakat donation landing on an ineligible case IMPOSSIBLE at the database
-- level, not just discouraged by app code.
--
-- Deliberately NOT security definer: the function runs with the
-- privileges of whoever is inserting/updating the donation (a normal
-- `authenticated` user, or the service role for webhook-driven status
-- transitions). Both already have SELECT on `cases` under this session's
-- RLS policy ("any authenticated user may read the public catalog"), so
-- no elevated privilege is needed here — keeping this function
-- low-privilege is deliberate, not an oversight.
create function public.enforce_zakat_case_eligibility()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  is_eligible boolean;
begin
  if new.type = 'zakat' then
    select zakat_eligible into is_eligible
    from public.cases
    where id = new.case_id;

    if is_eligible is not true then
      raise exception
        'zakat donation rejected: case % is not zakat_eligible', new.case_id
        using errcode = '23514'; -- check_violation
    end if;
  end if;

  return new;
end;
$$;

create trigger donations_enforce_zakat_eligibility
  before insert or update on donations
  for each row execute function public.enforce_zakat_case_eligibility();
