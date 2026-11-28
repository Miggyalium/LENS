begin;
create table public.request_recipients(request_id text references public.sos_requests on delete cascade, owner_id uuid not null, responder_id uuid not null, notified_at timestamptz not null default clock_timestamp(), primary key(request_id,responder_id));
alter table public.request_recipients enable row level security;
revoke all on public.request_recipients from public,anon,authenticated;
grant select,insert(request_id,owner_id,responder_id) on public.request_recipients to authenticated;
create policy participants on public.request_recipients for select to authenticated using(auth.uid() in(owner_id,responder_id));
create policy sender_add on public.request_recipients for insert to authenticated with check(owner_id=auth.uid() and exists(select 1 from public.sos_requests s where s.id=request_id and s.user_id=auth.uid() and responder_id=any(s.recipients)));
create function public.guard_notification() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.sos_requests where id=new.request_id and user_id=auth.uid() and accepted_by is null for update;
 if not found then raise exception 'Request closed';end if;
 return new;
end $$;
revoke all on function public.guard_notification() from public,anon,authenticated;
create trigger open_request before insert on public.request_recipients for each row execute function public.guard_notification();
drop policy visible on public.sos_requests;
create policy visible on public.sos_requests for select to authenticated using(user_id=auth.uid() or exists(select 1 from public.request_recipients n where n.request_id=id and n.responder_id=auth.uid()));
alter publication supabase_realtime add table public.request_recipients;
create or replace function public.accept_sos(incident text, proposal jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); owner_id uuid; winner uuid;
begin
 if not exists(select 1 from public.request_recipients n where n.request_id=incident and n.responder_id=actor) then raise exception 'Unauthorized responder'; end if;
 if actor is null or (proposal->>'requestId') is distinct from incident or
    (proposal->>'responderId') is distinct from actor::text then raise exception 'Invalid acknowledgment'; end if;
 update public.sos_requests set accepted_by=actor,accepted_at=now()
 where id=incident and actor=any(recipients) and accepted_by is null returning user_id into owner_id;
 if found then
   insert into public.acceptances values(incident,owner_id,actor,proposal);
   return actor;
 end if;
 select accepted_by into winner from public.sos_requests where id=incident and actor=any(recipients);
 if not found then raise exception 'Unauthorized responder'; end if;
 if winner is distinct from actor then raise exception 'Already accepted'; end if;
 return actor;
end $$;
commit;
