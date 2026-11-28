-- Run once in an empty LENS Supabase project.
begin;
create table public.profiles(
 id uuid primary key references auth.users on delete cascade,
 display_name text not null check(length(trim(display_name)) between 1 and 48),
 role text not null check(role in ('user','responder')),
 lat numeric(4,1), lon numeric(5,1),
 check(lat between -90 and 90 and lon between -180 and 180),
 check((lat is null) = (lon is null))
);
create table public.circle_members(
 user_id uuid references public.profiles on delete cascade,
 responder_id uuid references public.profiles on delete cascade,
 primary key(user_id,responder_id), check(user_id <> responder_id)
);
create table public.sos_requests(
 id text primary key, user_id uuid unique not null references public.profiles,
 recipients uuid[] not null, payload jsonb not null, created_at timestamptz default now(),
 accepted_by uuid references public.profiles, accepted_at timestamptz
);
create table public.request_receipts(
 request_id text references public.sos_requests on delete cascade,
 responder_id uuid references public.profiles, received_at timestamptz default now(),
 primary key(request_id,responder_id)
);
-- Exact responder data is separately protected, including during Realtime delivery.
create table public.acceptances(
 request_id text primary key references public.sos_requests on delete cascade,
 sender uuid not null, responder uuid not null, ack jsonb not null
);
alter table public.profiles enable row level security;
alter table public.circle_members enable row level security;
alter table public.sos_requests enable row level security;
alter table public.request_receipts enable row level security;
alter table public.acceptances enable row level security;
revoke all on public.profiles,public.circle_members,public.sos_requests,public.request_receipts,public.acceptances from public,anon,authenticated;
grant select on public.profiles,public.circle_members,public.sos_requests,public.request_receipts,public.acceptances to authenticated;
grant insert(id,display_name,role,lat,lon),update(display_name) on public.profiles to authenticated;
grant insert,delete on public.circle_members to authenticated;
grant insert(id,user_id,recipients,payload),delete on public.sos_requests to authenticated;
grant insert(request_id,responder_id) on public.request_receipts to authenticated;
create policy directory on public.profiles for select to authenticated using(id=auth.uid() or role='responder');
create policy register on public.profiles for insert to authenticated with check(id=auth.uid());
create policy rename on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy own_circle on public.circle_members for all to authenticated using(user_id=auth.uid()) with check(
 user_id=auth.uid() and exists(select 1 from public.profiles where id=auth.uid() and role='user')
 and exists(select 1 from public.profiles where id=responder_id and role='responder')
);
create policy visible on public.sos_requests for select to authenticated using(user_id=auth.uid() or auth.uid()=any(recipients));
create policy submit on public.sos_requests for insert to authenticated with check(user_id=auth.uid()
 and exists(select 1 from public.profiles where id=auth.uid() and role='user')
 and cardinality(recipients) between 1 and 4 and array_position(recipients,null) is null
 and recipients <@ array(select responder_id from public.circle_members where user_id=auth.uid())
 and payload->>'senderId'=user_id::text and payload->>'id'=id
 and payload->>'circle'=array_to_string(recipients,',') and payload->>'state'='Submitted'
 and payload->>'hasAck'='false' and payload->>'receipts'='0');
create policy clear_own on public.sos_requests for delete to authenticated using(user_id=auth.uid());
create policy see_receipts on public.request_receipts for select to authenticated using(exists(select 1 from public.sos_requests r where r.id=request_id));
create policy receipt on public.request_receipts for insert to authenticated with check(responder_id=auth.uid()
 and exists(select 1 from public.sos_requests r where r.id=request_id and auth.uid()=any(r.recipients)));
create policy private_snapshot on public.acceptances for select to authenticated using(auth.uid() in (sender,responder));
create function public.accept_sos(incident text, proposal jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); owner_id uuid; winner uuid;
begin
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
revoke all on function public.accept_sos(text,jsonb) from public, anon;
grant execute on function public.accept_sos(text,jsonb) to authenticated;
alter publication supabase_realtime add table public.sos_requests,public.request_receipts;
commit;

