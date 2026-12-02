-- Additive migration: run once in the Supabase SQL editor. Safe to run again.
-- Lets the sender ("Responder is here") or the accepting responder ("Response finished")
-- close an accepted SOS. Open requests still use Cancel SOS. Nothing else changes.
create or replace function public.close_sos(incident text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null then raise exception 'Sign in required'; end if;
 delete from public.sos_requests
 where id=incident and accepted_by is not null and actor in (user_id, accepted_by);
 if found then return true; end if;
 if exists(select 1 from public.sos_requests where id=incident and actor in (user_id, accepted_by)) then
   raise exception 'Not accepted yet';
 end if;
 if exists(select 1 from public.sos_requests where id=incident) then raise exception 'Not a participant'; end if;
 return false; -- Already closed by the other side.
end $$;
revoke all on function public.close_sos(text) from public, anon;
grant execute on function public.close_sos(text) to authenticated;
