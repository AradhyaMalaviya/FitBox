import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import createJiti from 'jiti';

const jiti = createJiti(import.meta.url, { alias: {
  '@/lib/env': path.resolve('scripts/mock-env.mjs'), '@': path.resolve('src'),
} });
const { coachIntent, personalAnswer } = jiti('@/lib/ai/personalCoach');
const { checkRateLimit } = jiti('../supabase/functions/_shared/chatQuota.ts');
const now = new Date(2026,11,16,12);
const bench = { name: 'Bench Press', id: '2', sets: 4, reps: '8', muscleGroup: 'Chest', equipment: 'Barbell' };
const split = { days: Array.from({ length: 7 }, (_,i) =>
  ({ dayName: ['Monday','Tuesday','Wednesday'][i], title: 'Private plan', exercises: [bench], isRest: false })) };
const history = [1,2,3,3,15].map((d,i) => ({
  startedAt: new Date(2026,11,d,8+i).toISOString(), name: 'Leg day ' + i,
  exercises: [{ exerciseId: '2', exerciseName: 'Bench Press', sets: [{ reps: 10, weight: 50 + i }] }],
}));
const ask = (question, id) => {
  const intent = coachIntent(question);
  assert.ok(intent, question);
  return personalAnswer(question, intent, history, split, id, now);
};

test('personal statistics use calendar dates and distinct training days', () => {
  const progress = ask('How has my bench press changed over the last month?');
  assert.match(progress.text, /\+4 kg/);
  assert.doesNotMatch(progress.aggregate, /Bench|Leg|Private|2026/);
  const missed = ask('Which exercises have I skipped this week?').text;
  assert.match(missed, /Monday/);
  assert.doesNotMatch(missed, /Tuesday|Thursday/);
  assert.match(missed, /Today, pending/);
  assert.match(ask('Show me my last three leg workouts.').text, /Leg day 4.*\n.*Leg day 3.*\n.*Leg day 2.*$/);
  assert.match(ask('How many workouts did I complete this month?').text, /^5 completed/);
  assert.match(ask('What was my most consistent training week?').text, /Nov 30, 2026 .*3 distinct/);
  assert.match(ask('Show my weekly training volume').text, /^540 kg/);
  assert.match(ask('My personal records').text, /54 kg/);
  assert.match(ask('What equipment do I have?').text, /Barbell/);
  assert.match(ask("What's my workout today?").text, /Bench Press/);
  assert.equal(coachIntent('Add bench 3x10'), undefined);
  assert.equal(coachIntent('How do I warm up for legs?'), undefined);
  assert.equal(coachIntent('What is my 1rm for 80kg 6 reps'), undefined);
});

test('drafts respect exercise context and time without changing the original', () => {
  const before = structuredClone(split);
  const replacement = ask('Replace this exercise with a dumbbell alternative.', '2');
  assert.equal(replacement.preview.workout.exercises[0].name, 'Dumbbell Bench Press');
  assert.match(ask('Replace this exercise with a dumbbell alternative.').text, /name the movement/);
  const long = structuredClone(split);
  long.days[2].exercises = Array(8).fill(bench);
  const draft = personalAnswer("Build a 30-minute version of today's planned workout.", 'shorten', [], long, undefined, now);
  assert.equal(coachIntent("Build a 30-minute version of today's planned workout."), 'shorten');
  assert.ok(draft.preview.workout.durationMinutes <= 30);
  assert.ok(draft.preview.workout.exercises.length < 8);
  assert.deepEqual(split, before);
  assert.equal(personalAnswer('today', 'shorten', [], null).preview, undefined);
  assert.match(personalAnswer('my bench', 'progress', [], null).text, /No completed/);
});

test('PostgreSQL rate limit shares counters, rolls over and denies browser roles', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec('create role authenticated; create role anon; create role service_role;');
  await db.exec(readFileSync('supabase/migrations/20261220010000_chat_quotas.sql','utf8'));
  const call = (assistant='fitness-chat', id='a') => db.query('select consume_chat_request($1,$2) ok',
    [assistant, 'member:' + id.repeat(64)]).then(r => r.rows[0].ok);
  await db.exec('set role authenticated');
  await assert.rejects(call(), /permission denied/);
  await db.exec('set role service_role');
  for (let i=0;i<15;i++) assert.equal(await call(), true);
  assert.equal(await call(), false);
  assert.equal(await call('fitness-chat','b'), true);
  assert.equal(await call('project-assistant'), true);
  await db.exec("reset role; update chat_request_windows set started_at = now() - interval '61 seconds';");
  assert.equal(await call(), true);
});

test('edge checks verify members, separate guests and fail closed without a quota service', async t => {
  const calls = [];
  const request = (auth, service='fitness-chat') => checkRateLimit(new Request('https://test.invalid', {
    method: 'POST', headers: { ...(auth ? { Authorization: 'Bearer fixture' } : {}), 'cf-connecting-ip': '192.0.2.1' },
  }),service,{},'https://test.invalid','fixture-key');
  t.mock.method(globalThis,'fetch', async (url, options) => {
    if (url.endsWith('/auth/v1/user')) return Response.json({ id:'fixture-member' });
    calls.push(JSON.parse(options.body));
    return Response.json(false);
  });
  assert.equal((await request(false)).status,401);
  assert.equal((await request(true)).status,429);
  assert.equal((await request(false,'project-assistant')).status,429);
  assert.match(calls[0].p_subject,/^member:/);
  assert.match(calls[1].p_subject,/^guest:/);
  assert.doesNotMatch(JSON.stringify(calls), /fixture|192\.0/);
  globalThis.fetch.mock.mockImplementation(async () => Response.json(null,{ status:503 }));
  assert.equal((await request(true)).status,503);
});


const { guideConversation: guide } = jiti('@/lib/ai/coachConversation');
const { library: catalog } = jiti('../supabase/functions/_shared/coachLibrary.ts');
const { suggestNames, matchesFor, resolveMovement } = jiti('../supabase/functions/_shared/coachLookup.ts');
const { fitboxHelp: help } = jiti('@/lib/ai/fitboxHelp');

test('every public entry is reachable, including both Face Pulls pages and movements unique to templates', () => {
  for (const entry of catalog) {
    const answer = guide(entry.name, entry.type === 'exercise' ? entry.path : undefined);
    assert.equal(answer?.path, entry.path, entry.name);
    assert.ok(answer.content.includes(entry.name),entry.name);
    if (['exercise','movement','stretch'].includes(entry.type)) {
      assert.ok(answer.content.includes(entry.steps), entry.name);
      assert.ok(guide('How many sets?',answer.topic).content.includes(entry.dose.replace(' x ',' of ')),entry.name);
      assert.ok(guide('Common mistakes',answer.topic).content.includes(entry.tip),entry.name);
    }
    if (!['routine','workout'].includes(entry.type)) continue;
    const days = entry.type === 'routine' ? answer.suggestions : [undefined];
    for (const day of days) {
      const show = day ? guide(day,answer.topic) : answer;
      assert.ok(show.content.includes(day ?? entry.name));
      for (const move of show.suggestions.filter(s=>!days.includes(s) && !s.startsWith('Show '))) {
        assert.ok(guide(move,show.topic)?.content.includes('Coach tip'),move);
      }
    }
  }
});

test('coach remembers context and respects equipment, privacy, food tools and tracker commands', () => {
  const first = guide('Plan a session');
  const second = guide('No equipment',undefined,first.plan);
  const third = guide('20 minutes',undefined,second.plan);
  const plan = guide('Full body',undefined,third.plan);
  assert.match(plan.content,/20 minutes/);
  assert.match(plan.content,/Squats/);
  const squat = guide('Squats', undefined, plan.plan, plan.schedule);
  assert.equal(squat.draft, 'Add Squats 2x8');
  assert.match(guide('How many sets?',squat.topic,undefined,squat.schedule).content,/2 sets of 8 reps/);
  assert.match(guide('Make it easier',squat.topic).content,/chair/);
  assert.equal(guide('Plank').draft,undefined);
  assert.match(help('How does GymBuddy scoring work?', '/dashboard',null,true),/30 points/);
  assert.equal(coachIntent('How do I see my workout history?'),undefined);
  assert.doesNotMatch(plan.content,/bar|bench|dips|hanging/i);
  assert.match(guide('3 days',guide('Show routines').topic).content,/Full Body 3-Day/);
  assert.match(guide('bench vs dumbbell bench press').content,/Dumbbell Bench Press/);
  assert.match(guide('How do I do RDL?').content,/Romanian/);
  assert.equal(guide('What equipment?', '/exercise/26').path,'/exercise/26');
  assert.match(guide('My shoulder hurts doing bench press').content,/Stop/);
  assert.match(guide('Chest pain during sets').content,/emergency/);
  assert.ok(suggestNames('bench').includes('Bench Press'));
  assert.equal(matchesFor('how to do incline dumbbell bench press')[0].path,'/exercise/27');
  for (const q of ['How much protein in 200g paneer?', 'Add bench 3x10', 'How has my bench press changed over the last month?', "Build a 30-minute version of today's planned workout.", 'How many workouts did I complete this month?']) assert.equal(guide(q),undefined,q);
  assert.match(help('Which file handles nutrition?', '/dashboard', null,true),/NutritionRoadmap/);
  assert.match(help('How do I plan meals in FitBox?', '/dashboard', null,true),/roadmap/);
});


test('template names win over recycled numeric IDs for summaries and plan edits', () => {
  assert.equal(resolveMovement('Barbell Bench Press','1').id,'2');
  assert.equal(resolveMovement('Hanging Leg Raise','90').id,'92');
  assert.equal(resolveMovement('Kettlebell Swing','72').name,'Kettlebell Swing');
  assert.equal(resolveMovement('Tricep Pushdowns','15').id,'77');
  const legacy = structuredClone(split);
  legacy.days[2].exercises[0] = {...bench, id:'1',name:'Barbell Bench Press'};
  const updated = personalAnswer('Replace bench press with dumbbells', 'replace', [], legacy, undefined, now);
  assert.ok(updated.preview.original);
  assert.equal(updated.preview.workout.exercises[0].id,'26');
  assert.match(guide('I have 20 minutes and no equipment').content,/Push-ups/);
});
