import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const device = '10000000-0000-4000-8000-000000000001';
const existing = '20000000-0000-4000-8000-000000000001';
const target = '30000000-0000-4000-8000-000000000001';
const other = '30000000-0000-4000-8000-000000000002';

try {
  await db.exec(`
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$select '${device}'::uuid$$;
    create function auth.jwt() returns jsonb language sql as $$select '{"is_anonymous":true}'::jsonb$$;
    create table profiles (
      id uuid primary key, username text, display_name text, role text,
      auth_user_id uuid, selectable boolean, created_at timestamptz default now()
    );
    create table device_sessions (device_user_id uuid primary key, profile_id uuid, mode text, updated_at timestamptz);
    create table events (id uuid primary key, is_active boolean);
    create table event_members (event_id uuid, profile_id uuid, role text, primary key (event_id, profile_id));
    insert into events values ('${target}', true), ('${other}', true);
    insert into profiles (id, display_name, selectable) values ('${existing}', 'Existing', true);
    insert into event_members values ('${other}', '${existing}', 'player');
  `);
  const base = await readFile(new URL('./sql/roster_phone_sessions.sql', import.meta.url), 'utf8');
  await db.exec(base.slice(base.indexOf('create or replace function public.join_open_events'), base.indexOf('create or replace function public.handle_new_user')));
  const migration = await readFile(new URL('./sql/weekend_explicit_membership.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  await db.exec(migration);
  await db.query('select assume_profile($1)', [existing]);
  assert.deepEqual((await db.query('select event_id, profile_id from event_members')).rows, [{ event_id: other, profile_id: existing }]);
  assert.equal((await db.query('select profile_id from device_sessions')).rows[0].profile_id, existing);

  const created = (await db.query("select create_roster_profile('QA newcomer', true) as profile")).rows[0].profile;
  assert.equal(created.created, true);
  assert.equal((await db.query('select profile_id from device_sessions')).rows[0].profile_id, created.id);
  assert.deepEqual((await db.query('select event_id from event_members where profile_id=$1', [created.id])).rows, []);
  await db.query("insert into event_members values ($1,$2,'player')", [target, created.id]);
  await db.query('select assume_profile($1)', [created.id]);
  assert.deepEqual((await db.query('select event_id from event_members where profile_id=$1', [created.id])).rows, [{ event_id: target }]);
  await db.query('select assume_house()');
  assert.deepEqual((await db.query('select profile_id, mode from device_sessions')).rows, [{ profile_id: null, mode: 'house' }]);
  assert.equal((await db.query('select count(*)::int as count from event_members')).rows[0].count, 2);
  console.log('Explicit membership passed: repeatable migration, existing memberships, new and existing names, re-selection, and house isolation.');
} finally {
  await db.close();
}
