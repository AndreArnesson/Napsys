// @vitest-environment node
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { expect, it } from 'vitest';

it('keeps snapshots private, preserves manual links and rejects stale syncs', async () => {
  const migration = readFileSync(new URL('../../supabase/migrations/20261230223715_montrose_holdings.sql', import.meta.url), 'utf8');
  const db = new PGlite();
  const owner = '10000000-0000-4000-8000-000000000001';
  const reader = '10000000-0000-4000-8000-000000000002';
  const positions = JSON.stringify([
    { id: 7, ticker: 'INVE B', currency: 'SEK' },
    { id: 8, ticker: 'INVE B', currency: 'EUR' },
    { id: 9, ticker: 'ABC', currency: 'USD' },
  ]);
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create schema private;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${owner}'), ('${reader}');
      create function auth.uid() returns uuid language sql stable as
        $$select current_setting('app.uid')::uuid$$;
      create table public.companies(id uuid primary key, user_id uuid, ticker text, trading_currency text);
      insert into public.companies values
        ('${owner}', '${owner}', 'STO:INVE-B', 'SEK'), ('${reader}', '${reader}', 'INVE B', 'EUR'),
        (gen_random_uuid(), '${owner}', 'ABC', 'USD'), (gen_random_uuid(), '${owner}', 'ABC', 'USD');
      grant usage on schema auth,public to authenticated, service_role;
      grant select on public.companies to authenticated, service_role;
    `);
    await db.exec(migration.split('-- Production scheduler')[0] + 'commit;');
    await db.exec(`set role service_role;
      insert into public.montrose_connections(user_id,credentials,lease,lease_until)
        values ('${owner}','encrypted','${owner}', now()+interval '60 seconds');
      select public.save_montrose_snapshot('${owner}','${owner}','${positions}');
    `);
    await expect(db.exec(`select public.save_montrose_snapshot('${owner}','${owner}','[]')`)).rejects.toThrow('Sync expired');
    await db.exec(`reset role; set role authenticated; set app.uid = '${reader}';`);
    for (const table of ['montrose_links', 'montrose_snapshots', 'montrose_connections']) {
      expect((await db.query('select user_id from public.' + table)).rows).toEqual([]);
    }
    await db.exec(`set app.uid = '${owner}';`);
    await expect(db.exec('select credentials from public.montrose_connections')).rejects.toThrow();
    await expect(db.exec(`update public.montrose_links set company_id='${reader}'`)).rejects.toThrow();
    await expect(db.exec(`select public.save_montrose_snapshot('${owner}','${owner}','[]')`)).rejects.toThrow();
    expect((await db.query('select orderbook_id,company_id from public.montrose_links')).rows).toEqual([{ orderbook_id: 7, company_id: owner }]);
    await db.exec(`update public.montrose_links set company_id=null;
      reset role; set role service_role;
      update public.montrose_connections set lease='${reader}',lease_until=now()+interval '60 seconds';
      select public.save_montrose_snapshot('${owner}','${reader}','${positions}');`);
    expect((await db.query('select user_id from public.montrose_snapshots')).rows).toHaveLength(1);
    expect((await db.query('select company_id from public.montrose_links')).rows).toEqual([{ company_id: null }]);
  } finally {
    await db.close();
  }
}, 30000);
