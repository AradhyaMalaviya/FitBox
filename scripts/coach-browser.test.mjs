import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { loadEnv, preview } from 'vite';

test('member insights and preview consent across fitness and public chats', async t => {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const baseURL = 'http://127.0.0.1:' + server.httpServer.address().port;
  const host = new URL(loadEnv('production', process.cwd()).VITE_SUPABASE_URL).hostname;
  const key = 'sb-' + host.split('.')[0] + '-auth-token';
  const id = '20000000-0000-4000-8000-000000000001';
  const library = 'fitbox:' + id + ':library:v2';
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(8000);
  const errors = [], sent = [];
  let reads = 0;
  page.on('pageerror', e => errors.push(e.message));
  await page.routeWebSocket(/wss?:.*/, ws => ws.close());
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.pathname.endsWith('/profiles')) return route.fulfill({ json: [{ id:'profile-test', auth_user_id:id, username:'Tester' }] });
    if (url.pathname.endsWith('/workout_sessions')) {
      reads++;
      assert.equal(url.searchParams.get('user_id'),'eq.profile-test');
      const stamp = new Date(Date.now()-1000).toISOString();
      return route.fulfill({ json: [{ id:'private-id', name:'Private leg session', started_at:stamp, ended_at:stamp,
        workout_logs:[{ id:'log', exercise_id:'2', exercise_name:'Bench Press', order_index:0,
          workout_sets:[{ id:'set', set_number:1, completed:true, reps:8, weight:65 }] }] }] });
    }
    if (url.pathname.includes('/functions/v1/')) {
      sent.push(route.request().postDataJSON());
      if (url.pathname.endsWith('/project-assistant')) return route.fulfill({ json:{reply:'Public code response'} });
      return route.fulfill({ contentType:'text/event-stream',
        body:'data: {"choices":[{"delta":{"content":"Explanation received"}}]}\n\ndata: [DONE]\n\n' });
    }
    if (url.pathname.includes('/rest/v1/')) return route.fulfill({ json:[] });
    return route.abort();
  });
  await page.addInitScript(({key,id,library}) => {
    localStorage.setItem(key, JSON.stringify({ user:{id,email:'member@example.invalid',user_metadata:{}},
      access_token:'fixture',refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600 }));
    const day = {dayId:'mon',dayName:'Monday',isRest:false,title:'Secret plan',exercises:[
      {id:'2',name:'Bench Press',muscleGroup:'Chest',equipment:'Barbell',sets:4,reps:'8'}]};
    localStorage.setItem(library, JSON.stringify({custom:[],favoriteWorkouts:[],favoriteRoutines:[],
      split:{version:2,name:'Test split',templateId:null,updatedAt:'v1',days:Array(7).fill(day)}}));
  },{id,key,library});
  const button = name => page.getByRole('button',{name,exact:true});
  const see = str => page.getByText(str).first().waitFor();
  const read = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)),library);
  const ask = async (value, placeholder=/Ask FitBox/) => {
    const field = page.getByPlaceholder(placeholder);
    await field.fill(value);
    await field.press('Enter');
  };
  await page.goto('/split-builder');
  await button('Open FitBox Assistant').click();
  const count = 'How many workouts did I complete this month?';
  await ask(count);
  await see('Turn on Personal insights above');
  assert.equal(reads,0);
  const opt = page.getByRole('checkbox',{name:'Personal insights'});
  await opt.check();
  await ask(count);
  await see('1 completed workout this month.');
  assert.equal(reads,1);
  assert.equal(sent.length,0);
  await page.getByText('Get an AI explanation').click();
  await button('Share summary and explain').click();
  await see('Explanation received');
  assert.equal(sent.length,1);
  assert.equal(sent[0].messages.length,1);
  assert.doesNotMatch(JSON.stringify(sent[0]), /private|Secret plan|Bench|profile-test|65|How many/i);
  await ask('Show me my last three leg workouts');
  await see('Private leg session');
  await ask('What is the difference between dynamic and static stretching?');
  await page.getByText('Explanation received').nth(1).waitFor();
  assert.equal(sent.length,2);
  assert.equal(sent[1].messages.length,1);
  assert.doesNotMatch(JSON.stringify(sent[1]),/private|completed workout|leg workout/i);
  assert.equal(await page.getByPlaceholder(/Ask FitBox/).count(), 1);
  const before = await read();
  await ask('Replace bench press with a dumbbell alternative');
  await see('Dumbbell Bench Press');
  assert.deepEqual(await read(),before);
  await button('Dismiss').click();
  assert.deepEqual(await read(),before);
  await ask("Build a 30-minute version of today's planned workout.");
  await button('Save a copy').click();
  assert.equal((await read()).custom.length,1);
  assert.deepEqual((await read()).split,before.split);
  await ask('Replace bench press with a dumbbell alternative');
  page.once('dialog', d => d.accept());
  await button('Replace today’s plan').click();
  await see('Updated today’s saved split.');
  assert.equal((await read()).split.days.filter(d => d.exercises[0].id==='26').length,1);
  await opt.uncheck();

  assert.equal(await page.getByText(/Private leg session/).count(),0);
  await button('Close FitBox Assistant').click();
  await button('Open FitBox Assistant').click();
  await see('Explanation received');
  await ask('How do I warm up for legs?');
  await see('dynamic warm-up');
  await ask('Describe the codebase organization.');
  await see('Public code response');
  assert.equal(sent.at(-1).messages.length,1);
  await ask(count);
  await see('Turn on Personal insights above');
  assert.equal(reads,2);
  assert.equal(sent.length,3);
  assert.deepEqual(errors,[]);
});
