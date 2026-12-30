begin;

-- Broker data stays outside shared company rows and manually edited portfolios.
create table public.montrose_snapshots (
  user_id uuid not null references auth.users on delete cascade,
  snapshot_date date not null,
  synced_at timestamptz not null,
  positions jsonb not null check (jsonb_typeof(positions) = 'array'),
  primary key (user_id, snapshot_date)
);
create table public.montrose_links (
  user_id uuid not null references auth.users on delete cascade,
  orderbook_id bigint not null check (orderbook_id > 0),
  company_id uuid references public.companies on delete cascade,
  primary key (user_id, orderbook_id)
);
create index montrose_links_company on public.montrose_links(company_id);

create table public.montrose_connections (
  user_id uuid primary key references auth.users on delete cascade,
  credentials text,
  pending text,
  state uuid,
  expires_at timestamptz,
  lease uuid,
  lease_until timestamptz,
  status text not null default 'disconnected'
    check (status in ('disconnected', 'active', 'retry', 'renew'))
);
alter table public.montrose_snapshots enable row level security;
alter table public.montrose_links enable row level security;
alter table public.montrose_connections enable row level security;
revoke all on public.montrose_snapshots, public.montrose_links, public.montrose_connections from public, anon, authenticated;
grant all on public.montrose_snapshots, public.montrose_links, public.montrose_connections to service_role;
grant select on public.montrose_snapshots to authenticated;
grant select (user_id, status) on public.montrose_connections to authenticated;
grant select, insert, update on public.montrose_links to authenticated;
create policy own_snapshots on public.montrose_snapshots for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_connection on public.montrose_connections for select to authenticated
  using (user_id = (select auth.uid()));
create policy own_links on public.montrose_links for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (company_id is null or exists (
    select 1 from public.companies c where c.id = company_id and c.user_id = (select auth.uid())
  )));

-- One atomic write per complete fetch. A revoked or expired worker cannot publish.
create function public.save_montrose_snapshot(p_user uuid, p_lease uuid, p_positions jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.montrose_connections set lease = null, lease_until = null, status = 'active'
    where user_id = p_user and lease = p_lease and lease_until > now() and credentials is not null;
  if not found then raise exception 'Sync expired'; end if;

  insert into public.montrose_snapshots values (p_user, (now() at time zone 'Europe/Stockholm')::date, now(), p_positions)
    on conflict (user_id, snapshot_date) do update set synced_at = excluded.synced_at, positions = excluded.positions;
end;
$$;
revoke all on function public.save_montrose_snapshot(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.save_montrose_snapshot(uuid,uuid,jsonb) to service_role;

-- Preserve share classes and only auto-link a unique ticker + currency in both directions.
create function private.link_montrose_positions() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  with instruments as (
    select (p->>'id')::bigint as oid, p->>'currency' as currency,
      regexp_replace(upper(trim(p->>'ticker')), '[[:space:]-]+', '-', 'g') as symbol
    from jsonb_array_elements(new.positions) p
  ), candidates as (
    select i.oid, c.id, count(*) over (partition by i.oid) as companies,
           count(*) over (partition by c.id) as instruments
    from instruments i join public.companies c on c.user_id = new.user_id
      and c.trading_currency = i.currency and i.symbol <> ''
      and regexp_replace(regexp_replace(upper(trim(c.ticker)), '^[A-Z]+:[[:space:]]*', ''), '[[:space:]-]+', '-', 'g') = i.symbol
  )
  insert into public.montrose_links (user_id, orderbook_id, company_id)
    select new.user_id, oid, id from candidates where companies=1 and instruments=1
    on conflict (user_id, orderbook_id) do nothing;
  return new;
end;
$$;
revoke all on function private.link_montrose_positions() from public, anon, authenticated;
create trigger link_montrose after insert or update on public.montrose_snapshots
for each row execute function private.link_montrose_positions();

-- Scheduler credential is independent of the public gateway key.
create table public.montrose_scheduler (
  token_hash text primary key
);
alter table public.montrose_scheduler enable row level security;
revoke all on public.montrose_scheduler from public, anon, authenticated;
grant select on public.montrose_scheduler to service_role;

-- Production scheduler
do $$
declare
  scheduler_token text := gen_random_uuid()::text || gen_random_uuid()::text;
begin
  if not exists (select 1 from vault.decrypted_secrets where name='company_news_gateway_key') then
    raise exception 'Missing public gateway key';
  end if;
  perform vault.create_secret(scheduler_token, 'montrose_scheduler');
  insert into public.montrose_scheduler values (encode(sha256(convert_to(scheduler_token,'UTF8')), 'hex'));
  perform cron.schedule('montrose-evening', '15 21 * * *', $job$
    select net.http_post(
      url := 'https://ymwrlclbovmipkwgvqgw.supabase.co/functions/v1/montrose-sync',
      headers := (select jsonb_build_object('Content-Type','application/json',
        'apikey', gateway.decrypted_secret, 'Authorization', 'Bearer ' || gateway.decrypted_secret,
        'x-montrose-schedule', scheduler.decrypted_secret)
        from vault.decrypted_secrets gateway cross join vault.decrypted_secrets scheduler
        where gateway.name='company_news_gateway_key' and scheduler.name='montrose_scheduler'),
      body := '{"action":"scheduled"}'::jsonb,
      timeout_milliseconds := 90000
    );
  $job$);
end;
$$;
commit;
