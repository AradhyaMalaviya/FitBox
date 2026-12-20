import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { loadEnv, preview } from 'vite';

test('FitBox production browser flows', async t => {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const baseURL = 'http://127.0.0.1:' + server.httpServer.address().port;
  const page = await browser.newPage({ baseURL, viewport: { width: 412, height: 890 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('fitBoxUser', JSON.stringify({
      isGuest: true, username: 'Browser tester', guestSessionId: localStorage.getItem('guest-test') || 'alpha',
    }));
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('fitbox:') && window.failStorage) throw new DOMException('Full', 'QuotaExceededError');
      write.call(this, key, value);
    };
  });
  const button = name => page.getByRole('button', { name, exact: true }).first();
  const text = name => page.getByText(name, { exact: true }).first().waitFor();
  const snapshot = () => page.evaluate(() => JSON.parse(localStorage.getItem('fitbox:guest:alpha:library:v2')));
  const fail = value => page.evaluate(v => { window.failStorage = v; }, value);
  const guest = name => page.evaluate(n => localStorage.setItem('guest-test', n), name);
  t.after(async () => { if (errors.length) console.error(errors); });

  await t.test('tabs follow URL, back, reload and stored template; rest preserves title', async () => {
    await page.goto('/workout-builder');
    await button('Split Planner').click();
    await page.waitForURL('**/split-builder');
    await page.getByText('Upper / Lower (4 Days)', { exact: true }).last().click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('fitbox:guest:alpha:library:v2'))?.split?.name.startsWith('Upper'));
    const saved = (await snapshot()).split;
    await fail(true);
    await button('Mark as Rest Day').click();
    await text('Split storage unavailable. Retry save');
    assert.equal((await snapshot()).split.days[0].isRest, false);
    await fail(false);
    await page.getByText('Split storage unavailable. Retry save').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('fitbox:guest:alpha:library:v2')).split.days[0].isRest);
    await page.reload();
    await button('Switch to Workout Day').click();
    await text(saved.days[0].title);
    assert.deepEqual((await snapshot()).split.days, saved.days);
    assert.equal((await snapshot()).split.templateId, saved.templateId);
    await button('Single Routine').click();
    await page.waitForURL('**/workout-generator');
    await page.goBack();
    await page.locator('button[aria-pressed=true]').filter({ hasText: 'Split Planner' }).waitFor();
  });

  await t.test('failed write preserves draft, retry saves, favorite and library are isolated', async () => {
    await page.goto('/workout-builder');
    const title = page.getByPlaceholder('e.g., Heavy Upper Push & Core');
    await title.fill('Alpha workout');
    await fail(true);
    await button('Save to My Workouts').click();
    await text('Workout could not be saved');
    assert.equal(await title.inputValue(), 'Alpha workout');
    assert.equal((await snapshot()).custom.length, 0);
    await fail(false);
    await button('Save to My Workouts').click();
    assert.equal((await snapshot()).custom[0].title, 'Alpha workout');
    await page.goto('/workouts');
    await text('Alpha workout');
    await fail(true);
    await button('Add to favorites').click();
    await text('Favorites unchanged');
    await fail(false);
    await button('Add to favorites').click();
    assert.equal((await snapshot()).favoriteWorkouts.length, 1);
    await guest('beta');
    await page.goto('/workouts');
    await text('Favorites (0)');
    assert.equal(await page.getByText('Alpha workout').count(), 0);
    await guest('alpha');
  });

  await t.test('complete, correct, rename, repeat, review and delete a workout', async () => {
    await page.goto('/workout-builder');
    await button('Launch Workout in Active Tracker').click();
    await page.getByRole('checkbox').first().click();
    await button('Finish').click();
    await button('Finish & Save').click();
    await text('Workout completed!');
    assert.equal(await page.getByRole('button', { name: 'Edit', exact: true }).count(), 1);
    await button('Edit').click();
    await page.locator('input[name=weight]').fill('62.5');
    await page.locator('input[name=reps]').fill('10');
    await button('Save set').click();
    await text('62.5 kg × 10');
    await button('Rename').click();
    await page.getByLabel('Workout name').fill('Completed push');
    await button('Save').click();
    await text('Completed push');
    await button('Repeat workout').click();
    await text('Previous: 62.5 kg × 10');
    assert.equal(await page.getByRole('checkbox').count(), 1);
    assert.equal(await page.getByRole('checkbox').isChecked(), false);
    await page.goto('/exercise/2');
    await page.getByRole('link').filter({ hasText: '62.5 kg × 10' }).waitFor();
    await page.goto('/history');
    await text('Completed push');
    await page.getByLabel('Workout date').fill('2000-01-01');
    await text('No sessions match these filters.');
    await page.getByLabel('Workout date').fill('');
    await text('Completed push');
    await page.getByLabel('Exercise', { exact: true }).fill('nonexistent');
    await text('No sessions match these filters.');
    await page.getByLabel('Exercise', { exact: true }).fill('Bench');
    await page.getByText('Completed push').click();
    page.once('dialog', d => d.dismiss());
    await button('Delete workout').click();
    await text('Completed push');
    page.once('dialog', d => d.accept());
    await button('Delete workout').click();
    await text('Finish your first workout to see your sets and personal bests here.');
  });
  await t.test('older guest history is opt-in, updates records and compares equivalent sessions', async () => {
    await page.evaluate(() => {
      const old = [70, 60].map((weight, i) => ({
        id: 'previous-' + i, name: 'Previous ' + i,
        startedAt: new Date(2025, 4, 10 - i, 9).toISOString(),
        endedAt: new Date(2025, 4, 10 - i, 10).toISOString(),
        exercises: [{ id: 'log', exerciseId: '2', exerciseName: 'Bench Press', sets: [
          { id: 's', setNumber: 1, weight, reps: 10, completed: true },
        ] }],
      }));
      localStorage.setItem('fitbox:guestWorkoutHistory', JSON.stringify(old));
    });
    await page.goto('/history');
    await text('Finish your first workout to see your sets and personal bests here.');
    page.once('dialog', d => d.accept());
    await button('Import older guest history').click();
    await page.getByText('Previous 0', { exact: true }).click();
    await text('16.7% volume change from the previous workout with these exercises');
    await page.getByText(/Heaviest so far.*Bench Press/).waitFor();
    await guest('beta');
    await page.goto('/history');
    await text('Finish your first workout to see your sets and personal bests here.');
    await guest('alpha');
  });

  await t.test('old library import requires consent and preserves current split and favorites', async () => {
    const current = await snapshot();
    await page.evaluate(value => {
      localStorage.setItem('fitbox_custom_workouts_v1', JSON.stringify([{ ...value.custom[0], id: 'legacy', title: 'Old plan' }]));
      localStorage.setItem('fitbox_favorite_routines_v1', JSON.stringify(['r1']));
      localStorage.setItem('fitbox_weekly_split_v1', JSON.stringify(value.split.days));
    }, current);
    await page.goto('/workouts');
    page.once('dialog', d => d.dismiss());
    await button('Import older browser library').click();
    assert.equal(await page.getByText('Old plan').count(), 0);
    page.once('dialog', d => d.accept());
    await button('Import older browser library').click();
    await text('Old plan');
    assert.deepEqual((await snapshot()).split, current.split);
    assert.deepEqual((await snapshot()).favoriteRoutines, ['r1']);
    assert.deepEqual((await snapshot()).favoriteWorkouts, current.favoriteWorkouts);
    await guest('beta');
    await page.goto('/routines');
    await button('Add to favorites').click();
    await button('Adopt Routine').click();
    await page.waitForURL('**/split-builder');
    const adopted = await page.evaluate(() => JSON.parse(localStorage.getItem('fitbox:guest:beta:library:v2')));
    assert.equal(adopted.split.templateId, null);
    assert.equal(adopted.favoriteRoutines.length, 1);
    const afterAdoption = await snapshot();
    assert.equal(afterAdoption.custom.length, 2);
    assert.deepEqual(afterAdoption.split, current.split);
    assert.deepEqual(afterAdoption.favoriteRoutines, ['r1']);
  });

  await t.test('two account sessions with mocked Supabase responses share a browser but not saved workouts', async () => {
    const host = new URL(loadEnv('production', process.cwd()).VITE_SUPABASE_URL).hostname;
    const key = 'sb-' + host.split('.')[0] + '-auth-token';
    const a = '10000000-0000-4000-8000-000000000001';
    const b = '10000000-0000-4000-8000-000000000002';
    await page.routeWebSocket(/wss?:.*/, socket => socket.close());
    const requests = [];
    const sessions = [];
    await page.route('**/rest/v1/**', route => {
      const url = new URL(route.request().url());
      const id = url.searchParams.get('auth_user_id')?.slice(3);
      if (url.pathname.endsWith('/rpc/save_completed_workout')) {
        const body = route.request().postDataJSON();
        requests.push(body);
        if (requests.length === 1) return route.fulfill({ status: 400, json: { message: 'Failed save fixture' } });
        sessions.push({ id: body.p_session_id, name: body.p_name, started_at: body.p_started_at,
          ended_at: new Date().toISOString(), workout_logs: body.p_exercises.map((e, i) => ({
            id: String(i), ...e, order_index: i, workout_sets: e.sets.map((s, j) => ({
              ...s, completed: true, id: String(j),
            })),
          })) });
        return route.fulfill({ json: { session_id: body.p_session_id, exercise_count: 1, set_count: 1 } });
      }
      if (url.pathname.endsWith('/workout_sessions')) {
        return route.fulfill({ json: url.searchParams.get('user_id') === 'eq.profile-' + a ? sessions : [] });
      }
      return route.fulfill({ json: url.pathname.endsWith('/profiles')
        ? [{ id: 'profile-' + id, auth_user_id: id, username: 'Tester' }] : [] });
    });
    async function enter(id) {
      await page.evaluate(({ id, key }) => {
        localStorage.setItem(key, JSON.stringify({
          user: { id, email: 'fixture@example.invalid', user_metadata: {} },
          expires_at: Math.floor(Date.now()/1000) + 3600, access_token: 'fixture', refresh_token: 'fixture',
        }));
      }, { id, key });
      await page.goto('/workouts');
      await text('Workout Library');
    }
    await enter(a);
    await page.goto('/workout-builder');
    await page.getByPlaceholder('e.g., Heavy Upper Push & Core').fill('Account A only');
    await button('Save to My Workouts').click();
    assert.ok(await page.evaluate(id => localStorage.getItem('fitbox:' + id + ':library:v2'), a));
    await enter(b);
    assert.equal(await page.getByText('Account A only').count(), 0);
    await button('Add to favorites').click();
    assert.ok(await page.evaluate(id => localStorage.getItem('fitbox:' + id + ':library:v2'), b));
    await enter(a);
    await text('Account A only');
    await text('Favorites (0)');
    await page.goto('/workout-builder');
    await button('Launch Workout in Active Tracker').click();
    await page.getByRole('checkbox').first().click();
    await button('Finish').click();
    await button('Finish & Save').click();
    await text('Error saving workout');
    assert.equal(await page.getByRole('checkbox').first().isChecked(), true);
    await button('Finish').click();
    await button('Finish & Save').click();
    await text('Workout completed!');
    await text('Bench Press');
    assert.deepEqual(requests[0], requests[1]);
    assert.equal(requests[0].p_exercises.length, 1);
    assert.equal(requests[0].p_profile_id, 'profile-' + a);
    await enter(b);
    await page.goto('/history');
    await text('Finish your first workout to see your sets and personal bests here.');
  });
  assert.deepEqual(errors, []);
});
