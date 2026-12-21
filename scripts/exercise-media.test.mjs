import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import createJiti from 'jiti';

const load = createJiti(import.meta.url,{alias:{'@':path.resolve('src')}});
const { exercises } = load('@/data/exercises');
const { WORKOUT_TEMPLATES, ROUTINE_PROGRAMS } = load('@/data/workoutTemplates');
const { demonstration,planDemonstration } = load('@/data/demonstrations');

test('every directory and program movement has local media',()=>{
  assert.equal(new Set(exercises.map(e=>e.id)).size,96);
  const rows = [...WORKOUT_TEMPLATES,...ROUTINE_PROGRAMS.flatMap(p=>p.days)].flatMap(w=>w.exercises);
  const generator=fs.readFileSync('src/pages/MuscleWikiGenerator.tsx','utf8');
  const splits=[...generator.matchAll(/id: '\d+', name: '(.*?)', muscleGroup/g)].map(m=>m[1]);
  assert.ok(splits.length>=70);
  for(const name of [...rows.map(row=>row.name),...splits]) assert.ok(planDemonstration(name,exercises).poster,name);
  assert.equal(planDemonstration("Barbell Bench Press",exercises).video,demonstration("2").video);
  assert.equal(planDemonstration("Lat Pulldown",exercises).video,demonstration("6").video);
  for (const ex of exercises) {
    assert.ok(ex.poster,ex.name);
    for(const url of [ex.poster, ex.mid, ex.end, ex.video].filter(Boolean)) {
      assert.match(url,/^\/(demos|videos)\//);
      assert.ok(fs.statSync('public'+url).size>0,url);
    }
  }
});

test('directory media and interaction', {timeout:180000},async t=>{
  let baseURL = process.env.FITBOX_LOCAL;
  if (!baseURL) {
    const server = await preview({preview:{host:'127.0.0.1',port:0,open:false}});
    t.after(()=>server.close());
    baseURL='http://127.0.0.1:'+server.httpServer.address().port;
  }
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  const errors=[];
  const page=await browser.newPage({baseURL,viewport:{width:1440,height:960}});
  page.setDefaultTimeout(16000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400 && r.url().startsWith(baseURL))errors.push(r.url());});
  await page.route('**/*',r=>new URL(r.request().url()).origin===baseURL?r.continue():r.abort());
  await page.addInitScript(()=>localStorage.setItem('fitBoxUser',JSON.stringify({isGuest:true,username:'Demo',guestSessionId:'demo-media'})));
  const shot=async name=>{if(process.env.MEDIA_PREVIEWS)await page.screenshot({path:'tmp/preview_demo-'+name+'.png'})};
  const play=()=>page.waitForFunction(()=>[...document.querySelectorAll('[data-demo] video')].some(v=>v.currentTime>0 && !v.paused && v.loop && v.muted && v.playsInline));
  await page.goto('/exercises');
  await page.locator('article [data-demo]').first().waitFor();
  assert.equal(await page.locator('article [data-demo]').count(),exercises.length);
  await play();
  await shot('desktop');
  const initial=await page.locator('[data-demo] video').count();
  assert.ok(initial<13 && initial>0);
  console.log('Initial active videos',initial);
  const prior=await page.locator('[data-demo] video').first().elementHandle();
  await page.getByRole('button',{name:'Pause previews'}).click();
  await page.waitForFunction(el=>el.paused,prior);
  await page.getByRole('button',{name:'Resume previews'}).click();
  await play();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
  await page.waitForFunction(el=>el.paused&&!el.isConnected,prior);
  await page.evaluate(()=>window.scrollTo(0,0));
  // Exercise each row in the running UI, including WebM and static holds.
  const cards = page.locator('article [data-demo]');
  for (let start=0;start<exercises.length;start+=4) {
    await cards.nth(start).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForFunction(({start,videoNames})=>{
      return Array.from(document.querySelectorAll('article [data-demo]')).slice(start,start+4).every(box=>{
        const still=box.querySelector('img');
        const clip=box.querySelector('video');
        return still?.naturalWidth>0 && (!videoNames.includes(box.dataset.demo) ||
          (clip && !clip.paused && clip.currentTime>0 && clip.muted && clip.loop && clip.playsInline));
      });
    },{start,videoNames:exercises.filter(e=>e.video).map(e=>e.name)}).catch(async error=>{
      console.log("Row",start,await cards.evaluateAll((boxes,i)=>boxes.slice(i,i+4).map(box=>{
        const v=box.querySelector("video");
        return {name:box.dataset.demo,top:box.getBoundingClientRect().top,poster:box.querySelector("img")?.naturalWidth,
          time:v?.currentTime,paused:v?.paused,ready:v?.readyState,control:box.querySelector("button")?.title};
      }),start));
      throw error;
    });
  }
  await page.evaluate(()=>window.scrollTo(0,0));
  for(const width of [820,390,320]){
    await page.setViewportSize({width,height:850});
    await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
    await shot(width);
  }
  await page.getByLabel('Equipment',{exact:true}).selectOption('Dumbbells');
  await page.getByLabel('Difficulty',{exact:true}).selectOption('Beginner');
  await page.getByLabel('Sort exercises').selectOption('name-desc');
  const list=exercises.filter(e=>e.difficulty==='Beginner'&&e.equipment==='Dumbbells').map(e=>e.name).sort((a,b)=>b.localeCompare(a));
  assert.deepEqual(await page.locator('article h3').allTextContents(),list);
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  for(const group of new Set(exercises.map(e=>e.muscleGroup))){
    await page.getByRole('button',{name:new RegExp('^'+group)}).first().click();
    assert.equal(await page.locator('article').count(),exercises.filter(e=>e.muscleGroup===group).length);
  }
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await page.getByLabel('Search exercises',{exact:true}).fill('Bench Press');
  await page.getByRole('link',{name:'Bench Press',exact:true}).click();
  await page.waitForURL('**/exercise/2');
  await play();
  await page.waitForFunction(()=>window.scrollY===0 && document.documentElement.scrollWidth<=innerWidth);
  await shot('detail');
  const movie=page.locator('[data-demo] video').first();
  await page.getByRole('button',{name:'Half speed'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-demo] video').playbackRate===0.5);
  await movie.evaluate(v=>{v.currentTime=v.duration-0.1;});
  await page.waitForFunction(()=>document.querySelector('[data-demo] video').currentTime<2);

  await page.goBack();
  await page.getByRole('link',{name:'Bench Press',exact:true}).waitFor();
  assert.equal(await page.getByLabel('Search exercises',{exact:true}).inputValue(),'Bench Press');
  for (const [route,expected] of [
    ['arms',exercises.filter(e=>e.muscleGroup==='Arms')],
    ['core',exercises.filter(e=>e.muscleGroup==='Core')],
    ['?difficulty=beginner',exercises.filter(e=>e.difficulty==='Beginner')],
    ['?equipment=Machine',exercises.filter(e=>e.equipment==='Machine')],
    ['?muscle=invalid',exercises],
  ]) {
    await page.goto('/exercises/'+route);
    await page.locator('article').first().waitFor();
    assert.deepEqual((await page.locator('article h3').allTextContents()).sort(),expected.map(e=>e.name).sort(),route);
  }
  await page.goto('/exercises?q=pushups');
  await page.getByRole('link',{name:'Push-ups',exact:true}).waitFor();
  await page.getByTitle('Toggle guided exercise search').click();
  await page.getByText('Best fit',{exact:false}).first().waitFor();
  assert.equal(await page.locator('article h3').first().textContent(),'Push-ups');
  await page.getByLabel('Sort exercises').selectOption('name-desc');
  const names=await page.locator('article h3').allTextContents();
  assert.deepEqual(names,[...names].sort((a,b)=>b.localeCompare(a)));
  await page.goto('/exercises/chest');
  await page.locator('article h3').first().waitFor();
  assert.equal(await page.locator('article').count(),exercises.filter(e=>e.muscleGroup==='Chest').length);
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await page.waitForURL('**/exercises');
  assert.equal(await page.locator('article').count(),exercises.length);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/exercise/7');
  const demo=page.locator('[data-demo]').first();
  await demo.getByRole('button',{name:'Play Squats'}).waitFor();
  await demo.getByRole('button',{name:/Next position/}).click();
  await demo.getByText('2 / 2').waitFor();
  await page.getByLabel('Reps Performed').fill('31');
  await page.getByText(/Enter a positive weight/).waitFor();
  await page.getByLabel('Reps Performed').fill('8');
  await page.getByText(/Enter a positive weight/).waitFor({state:'hidden'});
  await page.getByText('Add to Custom Routine').click();
  await page.waitForURL('**/workout-builder');
  await page.locator('[data-demo="Squats"]').waitFor();
  assert.equal(await page.locator('[data-demo]').count(),1);
  await page.route('**/demos/7-end.webp',route=>route.abort());
  await page.goto('/exercise/7');
  await demo.getByRole('button',{name:/Next position/}).click();
  await demo.getByRole('button',{name:/Next position/}).waitFor({state:'detached'});
  assert.ok(await demo.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
  await page.unroute('**/demos/7-end.webp');
  await page.goto('/exercise/2');
  await demo.getByRole('button',{name:'Play Bench Press'}).waitFor();
  assert.equal(await demo.locator('video').count(),0);
  await demo.getByRole('button',{name:'Play Bench Press'}).click();
  await play();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/demos/2.mp4',r=>r.abort());
  await page.reload();
  await demo.getByText(/Video unavailable/).waitFor();
  assert.ok(await demo.locator('img').evaluate(img=>img.naturalWidth>0&&getComputedStyle(img).opacity==='1'));
  await shot('fallback');
  await page.unroute('**/demos/2.mp4');
  await demo.getByRole('button',{name:'Retry Bench Press'}).click();
  await play();
  await page.goto('/workouts?plan=chest-triceps-hypertrophy');
  await page.locator('[data-demo]').first().waitFor();
  assert.equal(await page.locator('[data-demo]').count(),6);
  await play();
  await shot('program');
  await page.goto('/routines?plan=full-body-3day&day=Wednesday');
  await page.locator('[data-demo]').first().waitFor();
  assert.equal(await page.locator('[data-demo]').count(),4);
  const assets=[...exercises,...['swing','extension','walk'].map(demonstration)];
  const failures=await page.evaluate(async rows=>{
    const bad=[];
    const jobs=new Map();
    for(const row of rows) {
      for(const url of [row.poster,row.mid,row.end].filter(Boolean))jobs.set(url,async()=>{
        const img=new Image();img.src=url;await img.decode();if(!img.naturalWidth)throw Error(url);
      });
      if(row.video)jobs.set(row.video,()=>new Promise((resolve,reject)=>{
        const el=document.createElement('video');
        el.muted=true;el.playsInline=true;
        el.onloadeddata=()=>{if(!el.videoWidth||!el.duration)reject();else resolve();el.removeAttribute('src');el.load();};
        el.onerror=reject;el.src=row.video;el.load();
      }));
    }
    const queue=[...jobs.entries()];
    await Promise.all(Array.from({length:3},async()=>{while(queue.length){
      const [url,job]=queue.shift();
      try{await job()}catch{bad.push(url)}
    }}));
    return {bad,count:jobs.size};
  },assets);
  console.log('Browser decoded assets',failures.count);
  assert.deepEqual(failures.bad,[]);
  await page.addInitScript(()=>{
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){
      if(!sessionStorage.getItem('allowPlay')){
        this.autoplay=false;
        this.pause();
        return Promise.reject(new DOMException('Autoplay disabled','NotAllowedError'));
      }
      return play.call(this);
    };
  });
  await page.goto('/exercise/2');
  await demo.locator('video').waitFor({state:'attached'});
  await demo.getByRole('button',{name:'Play Bench Press'}).waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-demo] img')?.naturalWidth>0);
  assert.equal(await demo.locator('video').evaluate(v=>v.paused),true);
  await page.evaluate(()=>sessionStorage.setItem('allowPlay','1'));
  await demo.getByRole('button',{name:'Play Bench Press'}).click();
  await play();
  const visibleVideo=await demo.locator('video').elementHandle();
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(v=>v.paused&&!v.isConnected,visibleVideo);
  await page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await play();
  assert.deepEqual(errors,[]);
});
