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
      const last = sent.at(-1).messages.at(-1).content;
      if (last === 'Explain how to pace a run' && sent.filter(r=>r.messages.at(-1).content===last).length === 1)
        return route.fulfill({status:429,body:""});
      if (last === 'Explain endurance training') {
        await new Promise(resolve => setTimeout(resolve, 1000));
        return route.abort().catch(()=>{});
      }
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
  await ask("Explain how to pace a run");
  await see("Retry in a minute");
  await button("Try again").click();
  await page.getByRole("log",{name:"Conversation"}).locator(":scope > div").last().getByText("Explanation received").waitFor();
  assert.equal(sent.at(-1).messages.filter(m => m.content === 'Explain how to pace a run').length, 1);
  await ask("Explain endurance training");
  await button("Stop reply").click();
  await see("Reply stopped.");
  await page.keyboard.press("Escape");
  await button("Open FitBox Assistant").waitFor();
  assert.deepEqual(errors,[]);
});


test('guest coach fits small phones and desktop, follows up and opens the correct plan', async t => {
  const server = await preview({preview:{host:'127.0.0.1', port:0,open:false}});
  t.after(()=>server.close());
  const browser = await chromium.launch();
  t.after(()=>browser.close());
  const baseURL = 'http://127.0.0.1:' + server.httpServer.address().port;
  const errors = [];
  for (const width of [390, 1366, 320]) {
    const height = width === 320 ? 568 : 844;
    const page = await browser.newPage({baseURL, viewport:{width,height}, hasTouch:width<600});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      if (url.pathname.includes('/functions/v1/')) errors.push(url.pathname);
      return url.origin===baseURL ? route.continue() : route.abort();
    });
    await page.addInitScript(()=>localStorage.setItem('fitBoxUser',JSON.stringify({
      isGuest:true, username:'Test', guestSessionId:'guest-coach-test',
    })));
    await page.goto('/dashboard');
    const click = name => page.getByRole('button',{name,exact:typeof name==='string'}).first().click();
    const dialog = page.getByRole('dialog',{name:'FitBox Assistant'});
    const input = dialog.getByRole('textbox');
    const ask = async text=>{await input.fill(text); await input.press('Enter');};
    const settled = () => dialog.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
    const snapshot = async name=>{
      await settled();
      if(process.env.COACH_SCREENSHOTS) await dialog.screenshot({path:'tmp/preview_coach-'+width+'-'+name+'.png',animations:'disabled'});
      const box = await dialog.boundingBox();
      assert.ok(box.x>=0 && box.x+box.width<=width && box.y>=0 && box.y+box.height<=height,JSON.stringify(box));
      const log = dialog.getByRole('log');
      assert.ok(await log.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      const rect = await input.boundingBox();
      assert.ok(rect.y+rect.height<=height);
    };
    await click('Open FitBox Assistant');
    await snapshot('start');
    if(width>600) {
      await click('Expand chat');
      await settled();
      assert.ok((await dialog.boundingBox()).width>500);
      await click('Collapse chat');
      await settled();
    }
    await click(/Plan a session/);
    await click('No equipment');
    await click('20 minutes');
    await click('Full body');
    await snapshot('plan');
    await click('Squats');
    await click('How many sets?');
    await dialog.getByText(/2 sets of 8 reps/).waitFor();
    await input.fill('bench');
    await click('Bench Press');
    await snapshot('form');
    await click('Draft workout entry');
    assert.equal(await input.inputValue(), 'Add Bench Press 4x8');
    assert.equal(await dialog.getByText(/Added Bench Press/).count(),0);
    await ask('Add bench 3x10');
    await dialog.getByText(/Added Bench Press/).waitFor();
    await dialog.getByRole('link',{name:'Open workout tracker'}).click();
    await page.waitForURL('**/workout/active');
    await page.getByText('Bench Press',{exact:true}).first().waitFor();
    await click('Open FitBox Assistant');
    await click('New chat');
    await click('Clear chat');
    await click(/Plan my week/);
    await ask('3 days');
    await click('Wednesday');
    await snapshot('week');
    await dialog.getByRole('link',{name:'View Wednesday in routine'}).click();
    await page.waitForURL('**/routines?plan=full-body-3day&day=Wednesday');
    await page.getByRole('heading',{name:/Full Body B/}).waitFor();
    await page.close();
  }
  assert.deepEqual(errors,[]);
});
