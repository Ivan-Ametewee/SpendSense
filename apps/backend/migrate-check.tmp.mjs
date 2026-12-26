import 'dotenv/config';
import pg from 'pg';
import { spawnSync } from 'node:child_process';

const base = new URL(process.env.DIRECT_URL);
const name = `spendsense_migrate_check_${Date.now()}`;
const url = new URL(base); url.pathname = `/${name}`;
const redact = (s) => s.split(url.toString()).join('<url>').split(base.password).join('<pw>');
const adminQuery = async (sql) => {
  const c = new pg.Client({ connectionString: base.toString() });
  c.on('error', (e) => console.log('admin conn error:', e.code, e.message));
  await c.connect();
  try { return await c.query(sql); } finally { await c.end().catch(() => {}); }
};
await adminQuery(`CREATE DATABASE "${name}"`);
console.log(`step: created ${name}`);
const env = { ...process.env, DIRECT_URL: url.toString(), DATABASE_URL: url.toString() };
const run = (args) => {
  const r = spawnSync('npx', ['prisma', ...args], { env, encoding: 'utf8', shell: true });
  const out = redact((r.stdout ?? '') + (r.stderr ?? ''));
  console.log(`step: prisma ${args.join(' ')} -> exit ${r.status}\n${out.split('\n').filter((l) => l.trim()).slice(-12).map((l) => '  ' + l).join('\n')}`);
  return r.status;
};
let ok = true;
try {
  ok = run(['migrate', 'reset', '--force']) === 0 && ok;
  if (ok) ok = run(['migrate', 'reset', '--force']) === 0 && ok;
  if (ok) ok = run(['migrate', 'status']) === 0 && ok;
  if (ok) {
    const c = new pg.Client({ connectionString: url.toString() });
    c.on('error', (e) => console.log('check conn error:', e.code));
    await c.connect();
    const t = await c.query(`select count(*)::int n, bool_and(c.relrowsecurity) rls from pg_tables t join pg_class c on c.relname=t.tablename and c.relnamespace='public'::regnamespace where schemaname='public'`);
    const m = await c.query(`select count(*)::int n from _prisma_migrations where finished_at is not null and rolled_back_at is null`);
    console.log(`step: tables in public: ${t.rows[0].n}, all RLS-enabled: ${t.rows[0].rls}, migrations applied: ${m.rows[0].n}`);
    await c.end();
  }
} catch (e) {
  ok = false; console.log('step error:', e.code, redact(String(e.message)));
} finally {
  await new Promise((r) => setTimeout(r, 2000));
  await adminQuery(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  const left = await adminQuery(`select count(*)::int n from pg_database where datname like 'spendsense_migrate_check_%'`);
  console.log(`step: dropped ${name}; leftover check databases: ${left.rows[0].n}`);
}
console.log(ok ? 'RESULT: OK' : 'RESULT: FAILED');
