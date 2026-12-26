// Proves the migrations rebuild a database from scratch (Task 1.2.24):
// creates a throwaway database on the same server as DIRECT_URL, runs
// `prisma migrate reset` twice and `migrate status` against it, checks
// every app table has RLS, then drops it. The dev database is never reset.
//
//   npm run db:verify-migrations
import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import pg from 'pg';

const base = new URL(process.env.DIRECT_URL ?? '');
const name = `spendsense_migrate_check_${Date.now()}`;
const target = new URL(base);
target.pathname = `/${name}`;
const redact = (s) =>
  s.split(target.toString()).join('<url>').split(base.password).join('<password>');

async function adminQuery(sql) {
  const client = new pg.Client({ connectionString: base.toString() });
  await client.connect();
  try {
    return await client.query(sql);
  } finally {
    await client.end();
  }
}

function prisma(...args) {
  // Overrides the URLs for this child only; dotenv never overwrites them.
  const env = { ...process.env, DIRECT_URL: target.toString(), DATABASE_URL: target.toString() };
  const r = spawnSync('npx', ['prisma', ...args], { env, encoding: 'utf8', shell: true });
  const out = redact(`${r.stdout ?? ''}${r.stderr ?? ''}`);
  if (r.status !== 0) {
    throw new Error(`prisma ${args.join(' ')} failed:\n${out}`);
  }
  console.log(`ok: prisma ${args.join(' ')}`);
}

await adminQuery(`CREATE DATABASE "${name}"`);
console.log(`created ${name}`);
let failed = false;
try {
  prisma('migrate', 'reset', '--force');
  prisma('migrate', 'reset', '--force'); // reset again: it must be repeatable
  prisma('migrate', 'status');
  const client = new pg.Client({ connectionString: target.toString() });
  await client.connect();
  const { rows } = await client.query(`
    SELECT c.relname FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND c.relname <> '_prisma_migrations' AND NOT c.relrowsecurity`);
  await client.end();
  if (rows.length > 0) {
    throw new Error(`tables without RLS: ${rows.map((r) => r.relname).join(', ')}`);
  }
  console.log('ok: every app table has row level security');
} catch (error) {
  failed = true;
  console.error(redact(String(error instanceof Error ? error.message : error)));
} finally {
  await adminQuery(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  console.log(`dropped ${name}`);
}
console.log(failed ? 'FAILED' : 'Migrations verified.');
process.exit(failed ? 1 : 0);
