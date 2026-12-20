import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const migration = prefix => readFileSync('supabase/migrations/' +
  readdirSync('supabase/migrations').find(name => name.startsWith(prefix)), 'utf8');
const [a,b,other,match,profile,workout] = [1,2,3,4,5,6].map(n => '00000000-0000-4000-8000-00000000000' + n);

test('PostgreSQL migrations with controlled auth identities', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const rows = async sql => (await db.query(sql)).rows;
  const actor = id => db.exec("set role authenticated; set app.actor = '" + id + "'");
  await db.exec(`
    create publication supabase_realtime;
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select current_setting('app.actor')::uuid $$;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${a}'),('${b}'),('${other}');
    create table profiles(id uuid primary key, auth_user_id uuid);
    insert into profiles values ('${profile}','${a}');
    grant usage on schema auth to authenticated;
    ${migration('20251225093341')}
    ${migration('20261202000000').split('-- Merge independent')[0]}
    ${migration('20260427000000')}
    grant select,insert,update,delete on all tables in schema public to authenticated;
    ${migration('20261220000000')}
    insert into gymbuddy_matches(id,user1_id,user2_id) values ('${match}','${a}','${b}');
  `);
  const monday = "date_trunc('week', now() at time zone 'UTC')::date";
  const log = offset => rows(`select * from log_gymbuddy_session('${match}', ${monday} - ${offset}, null)`);
  await t.test('Sunday and Monday in different zones, duplicate retry and stale cache repair', async () => {
    await actor(a);
    await db.exec("set timezone='Asia/Kolkata'");
    const sunday = (await log(1))[0];
    assert.equal(sunday.current_streak, 1);
    assert.equal(sunday.logged_this_week, false);
    await db.exec("reset role; update gymbuddy_matches set shared_streak = 0");
    await actor(a);
    assert.deepEqual((await log(1))[0], sunday);
    assert.equal((await rows('select shared_streak from gymbuddy_matches'))[0].shared_streak, 1);
    await actor(b);
    await db.exec("set timezone='America/Los_Angeles'");
    assert.equal((await log(0))[0].current_streak, 2);
    await actor(a);
    assert.equal((await log(0))[0].current_streak, 2);
    assert.equal((await rows('select id from gymbuddy_session_logs')).length, 3);
    assert.equal((await log(22))[0].current_streak, 2);
    await actor(other);
    await assert.rejects(log(0), /Match unavailable/);
    await assert.rejects(db.exec('update gymbuddy_matches set shared_streak=4'), /permission denied/);
  });
  await t.test('failed match update rolls back the insert', async () => {
    await db.exec('reset role; alter table gymbuddy_matches add constraint simulated_failure check (shared_streak < 3)');
    await actor(a);
    await assert.rejects(log(14), /simulated_failure/);
    assert.equal((await rows('select id from gymbuddy_session_logs')).length, 4);
  });
  await t.test('workout retries, profile isolation, set correction, rename and cascading deletion', async () => {
    const save = () => rows(`select * from save_completed_workout('${workout}', '${profile}', 'Push', now(),
      '[{"exercise_name":"Bench Press","exercise_id":"2","sets":[{"set_number":1,"weight":60,"reps":8}]}]')`);
    await actor(a);
    assert.equal((await save())[0].set_count, 1);
    assert.equal((await save())[0].set_count, 1);
    await actor(b);
    await assert.rejects(save(), /profile is unavailable/);
    assert.deepEqual(await rows('select * from workout_sessions'), []);
    assert.deepEqual(await rows('update workout_sets set reps=14 returning reps'), []);
    assert.deepEqual(await rows('delete from workout_sessions returning id'), []);
    await actor(a);
    assert.deepEqual(await rows('update workout_sets set reps=10 returning reps'), [{ reps: 10 }]);
    assert.deepEqual(await rows("update workout_sessions set name='Upper' returning name"), [{ name: 'Upper' }]);
    assert.equal((await rows('delete from workout_sessions returning id')).length, 1);
    await db.exec('reset role');
    assert.deepEqual(await rows('select * from workout_sets'), []);
  });
});
