-- Additive migration: run once in the Supabase SQL editor. Safe to run again.
-- Stores the accepting responder's latest live position for one SOS. Only the sender and that
-- responder can read it. The row is removed automatically when the SOS closes or is canceled.
create table if not exists public.responder_positions(
 request_id text primary key references public.sos_requests on delete cascade,
 responder_id uuid not null references public.profiles on delete cascade,
 sender_id uuid not null references public.profiles on delete cascade,
 lat double precision not null check(lat between -90 and 90),
 lon double precision not null check(lon between -180 and 180),
 accuracy double precision check(accuracy is null or accuracy >= 0),
 source text not null default 'live' check(source in ('live','sample')),
 captured_at timestamptz not null
);
alter table public.responder_positions enable row level security;
revoke all on public.responder_positions from public, anon, authenticated;
grant select, insert(request_id,responder_id,sender_id,lat,lon,accuracy,source,captured_at),
 update(request_id,responder_id,sender_id,lat,lon,accuracy,source,captured_at) on public.responder_positions to authenticated;
drop policy if exists live_view on public.responder_positions;
drop policy if exists live_share on public.responder_positions;
drop policy if exists live_move on public.responder_positions;
create policy live_view on public.responder_positions for select to authenticated
 using(auth.uid() in (responder_id, sender_id));
-- Only the responder who won acceptance may write, and only for that sender's open request.
create policy live_share on public.responder_positions for insert to authenticated with check(
 responder_id=auth.uid() and exists(select 1 from public.sos_requests s
  where s.id=request_id and s.accepted_by=auth.uid() and s.user_id=sender_id));
create policy live_move on public.responder_positions for update to authenticated
 using(responder_id=auth.uid())
 with check(responder_id=auth.uid() and exists(select 1 from public.sos_requests s
  where s.id=request_id and s.accepted_by=auth.uid() and s.user_id=sender_id));
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
   and schemaname='public' and tablename='responder_positions') then
  alter publication supabase_realtime add table public.responder_positions;
 end if;
end $$;
