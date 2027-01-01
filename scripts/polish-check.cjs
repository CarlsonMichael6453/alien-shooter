/* Candidate-only QA. Run against the local production export (not user saves). */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const root = process.env.POLISH_URL || 'http://127.0.0.1:4184/alien-shooter/';
const out = process.env.ARTIFACTS_DIR;
const shot = async (page, name) => { if(out) await page.screenshot({path:path.join(out,name+'.png')}); };
(async () => {
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || '/usr/bin/chromium',headless:true});
 try {
  const page=await browser.newPage({viewport:{width:390,height:760},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await require('./local-qa.cjs')(page);
  const btn=(s)=>page.getByRole('button',{name:s,exact:true});
  const snap=()=>page.evaluate(()=>window.__ALIEN__.snapshot());
  await page.goto(root+'?debug=1',{waitUntil:'networkidle'});
  await btn('Endless').waitFor();
  assert.match(await page.locator('body').innerText(),/KOIFLAME STUDIOS[\s\S]*AZHUREL/);
  assert.doesNotMatch(await page.locator('body').innerText(),/STARFIGHTER|FLIGHT READY/i);
  await shot(page,'candidate-title');
  await btn('Settings').tap();
  await btn('Text speed instant').tap();
  const reduce=page.getByRole('switch',{name:'Reduced effects'});
  await reduce.tap();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('alien-shooter:messages')||'{}').reducedEffects === true);
  await btn('Close').tap();
  await btn('Campaign').tap();
  await page.getByText('Continue to transmission',{exact:true}).waitFor();
  const ready=await snap();assert.equal(ready.mode,'ready');assert.equal(ready.shotsFired,0);
  await shot(page,'candidate-intro-instant');
  await btn('Continue to transmission').tap();
  await btn('Continue').waitFor();
  await shot(page,'candidate-prologue');
  await btn('Skip opening story').tap();
  await btn('Pause').waitFor();
  assert.equal((await snap()).shotsFired,0,'skip cannot fire into the new campaign');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('alien-shooter:campaign-checkpoint')||'{}').kind==='breakout');
  await shot(page,'candidate-breakout');
  // The first playable campaign run owns the one automatic tutorial, after held story clears.
  await btn('Skip message').waitFor();
  await btn('Skip message').tap();
  await page.waitForFunction(()=>window.__ALIEN__.snapshot().cue==='move');
  await page.getByText('Drag to move',{exact:true}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('alien-shooter:tutorial')||'{}').runSeen===true);
  await shot(page,'candidate-campaign-first-tutorial');

  // Start a second, clean Cinder session through the supplied loopback QA route.
  await page.goto(root+'?debug=1&sector=1',{waitUntil:'networkidle'});
  await btn('Campaign').tap();
  await page.waitForFunction(()=>window.__ALIEN__?.snapshot().mode==='playing');
  assert.equal((await snap()).cue,null,'returning campaign does not repeat the tutorial');
  // Actual Cinder opening has Vera's held dialogue on screen. Regression: pause menu owns input
  // and visuals, even long enough that the line would otherwise automatically continue.
  await btn('Skip message').waitFor();
  await page.getByTestId('vera-comms-portrait').waitFor();
  await shot(page,'candidate-vera-talking');
  const active=await snap();assert.ok(active.comms);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('alien-shooter:campaign-checkpoint')||'{}').kind==='sector');
  const mark=await page.evaluate(()=>localStorage.getItem('alien-shooter:campaign-checkpoint'));
  await btn('Pause').tap();
  await btn('Resume').waitFor();
  assert.equal(await btn('Skip message').count(),0);
  assert.equal(await page.getByTestId('vera-comms-portrait').isVisible(),false);
  await shot(page,'candidate-pause-over-vera');
  await page.waitForTimeout(1000*(Math.min(14,Math.max(1.6,active.comms.length*.05))+.5));
  const paused=await snap();assert.equal(paused.comms,active.comms);assert.equal(paused.shotsFired,active.shotsFired);
  assert.equal(await page.evaluate(()=>localStorage.getItem('alien-shooter:campaign-checkpoint')),mark);
  await btn('Settings').tap();
  await btn('Back').tap();
  await btn('Resume').waitFor();
  // Keyboard confirmation selects Resume, not the unavailable dialogue skip target.
  await page.keyboard.press('Enter');
  await btn('Skip message').waitFor();
  await page.getByTestId('vera-comms-portrait').waitFor();
  assert.equal((await snap()).comms,active.comms);
  assert.equal((await snap()).shotsFired,active.shotsFired);
  await btn('Pause').tap();
  await btn('Quit to menu').tap();
  await btn('Endless').waitFor();
  assert.equal((await snap()).comms,'');
  assert.equal((await snap()).shotsFired,0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('alien-shooter:campaign-checkpoint')),mark);
  // Existing New Campaign checkpoint confirmation after leaving must also be free of Vera.
  await page.goto(root+'?debug=1',{waitUntil:'networkidle'});
  await btn('Campaign').tap();
  await btn('New Campaign').tap();
  await btn('Start over').waitFor();
  assert.equal(await page.getByTestId('vera-comms-portrait').isVisible(),false);
  assert.equal(await btn('Skip message').count(),0);
  await shot(page,'candidate-campaign-confirmation');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>localStorage.getItem('alien-shooter:campaign-checkpoint')),mark);
  // Start Cinder again for the existing assist-fire test.
  await page.goto(root+'?debug=1&sector=1',{waitUntil:'networkidle'});
  await btn('Campaign').tap();
  await page.waitForFunction(()=>window.__ALIEN__?.snapshot().mode==='playing');
  // Clear only held opening lines for a bounded visual/combat check; no mutations in a real player's save.
  await page.evaluate(()=>window.__ALIEN__.apply(s=>{
    s.commsText='';s.commsQueue=[];s.commsHold=false;s.hold=false;s.introTimer=0;s.sectorBanner=0;
    s.spawnCooldown=999;s.invuln=10;s.veraCooldown=0;
    s.enemies=[{id:99999,shape:'dart',x:170,y:210,vx:0,vy:0,r:19,rot:0,rotSpeed:0,phase:0,wobbleAmp:0,wobbleFreq:0,tint:0.2,score:50,hp:90,maxHp:90,gun:999}];
    s.enemyBullets=[{id:99998,x:120,y:340,vx:0,vy:0,r:5}];
  }));
  await page.waitForFunction(()=>{let shots=0;window.__ALIEN__?.apply(s=>{shots=s.bullets.filter(b=>b.veraAssist).length});return shots===2;});
  await shot(page,'candidate-cinder');
  assert.equal((await snap()).shotsFired,0,'Vera shots are independent of the pilot trigger');
  await btn('Pause').tap();
  await btn('Quit to menu').tap();
  await btn('Settings').tap();
  await page.waitForFunction(()=>{let reduced=false;window.__ALIEN__?.apply(s=>{reduced=s.reducedEffects===true});return reduced;});
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('alien-shooter:messages')||'{}'));
  assert.equal(saved.reducedEffects,true,'reduced effects persists on reload');
  assert.equal(saved.speed,'instant','instant text persists on reload');
  assert.deepEqual(errors,[]);
  await page.close();
  // First-run policy is shared regardless of mode; use fresh isolated browser saves.
  for (const first of ['Endless','Daily challenge']) {
    const p=await browser.newPage({viewport:{width:390,height:760},isMobile:true,hasTouch:true});
    await require('./local-qa.cjs')(p);
    const b=n=>p.getByRole('button',{name:n,exact:true});
    await p.goto(root+'?debug=1',{waitUntil:'networkidle'});
    await b(first).tap();
    if(first==='Daily challenge')await b('Play daily challenge').tap();
    await p.waitForFunction(()=>window.__ALIEN__?.snapshot().cue==='move');
    await p.getByText('Drag to move',{exact:true}).waitFor();
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('alien-shooter:tutorial')||'{}').runSeen===true);
    await shot(p,first==='Endless'?'candidate-endless-first-tutorial':'candidate-daily-first-tutorial');
    await b('Pause').tap();await b('Quit to menu').tap();await b('Endless').waitFor();
    // Change to the other mode without completing the first tutorial.
    const second=first==='Endless'?'Daily challenge':'Endless';
    await b(second).tap();
    if(second==='Daily challenge')await b('Play daily challenge').tap();
    await p.waitForFunction(()=>window.__ALIEN__.snapshot().mode==='playing');
    await p.waitForTimeout(250);
    assert.equal(await p.evaluate(()=>window.__ALIEN__.snapshot().cue),null,'later run does not repeat first-run guidance');
    await p.close();
  }
  // Practice is normally unavailable before an actual boss; a legacy eligible pilot
  // must not unexpectedly get the tutorial again. Explicit replay remains available.
  const practice=await browser.newPage({viewport:{width:390,height:760},hasTouch:true});
  await require('./local-qa.cjs')(practice);
  await practice.addInitScript(()=>localStorage.setItem('alien-shooter:profile',JSON.stringify({bestScore:2500,bestWave:3,lastBossWave:3,shipId:'classic'})));
  const pb=n=>practice.getByRole('button',{name:n,exact:true});
  await practice.goto(root+'?debug=1',{waitUntil:'networkidle'});
  await pb('Boss practice').tap();
  await practice.waitForFunction(()=>window.__ALIEN__.snapshot().mode==='playing');
  assert.equal(await practice.evaluate(()=>window.__ALIEN__.snapshot().cue),null);
  await pb('Pause').tap();await pb('Quit to menu').tap();
  await pb('Settings').tap();await pb('Replay tutorial').tap();
  await pb('Boss practice').tap();
  await practice.waitForFunction(()=>window.__ALIEN__.snapshot().cue==='move');
  await practice.close();
  // Spoiler guard also covers the accessibility name and Continue checkpoint label.
  const secret=await browser.newPage({viewport:{width:390,height:760},isMobile:true,hasTouch:true});
  await require('./local-qa.cjs')(secret);
  await secret.goto(root+'?debug=1&unlockAll=1',{waitUntil:'networkidle'});
  const sb=n=>secret.getByRole('button',{name:n,exact:true});
  await sb('Campaign').tap();
  await sb('Unknown destination').waitFor();
  assert.equal(await sb('Vera').count(),0,'developer unlock alone must not reveal the name');
  await secret.close();
  const finale=await browser.newPage({viewport:{width:390,height:760},isMobile:true,hasTouch:true});
  await require('./local-qa.cjs')(finale);
  await finale.addInitScript(()=>{
    if(localStorage.getItem('alien-shooter:campaign')===null){
      localStorage.setItem('alien-shooter:campaign',JSON.stringify({sector:5,breakout:true,belt:true,finale:true,cleared:false}));
      localStorage.setItem('alien-shooter:campaign-checkpoint',JSON.stringify({kind:'finale',sector:5,score:0,ammo:200,lives:3,shieldHits:0,wave:1}));
      localStorage.setItem('alien-shooter:messages',JSON.stringify({speed:'instant',keep:true}));
    }
  });
  const fb=n=>finale.getByRole('button',{name:n,exact:true});
  await finale.goto(root+'?debug=1',{waitUntil:'networkidle'});
  await fb('Campaign').tap();
  await fb('Unknown destination').waitFor();
  assert.equal(await fb('Vera').count(),0);
  assert.match(await finale.locator('body').innerText(),/Unknown destination/);
  await shot(finale,'candidate-unrevealed-finale-map');
  await fb('Continue').tap();
  await fb('Skip message').waitFor();
  for(let i=0;i<3;i++){
    const text=await finale.evaluate(()=>window.__ALIEN__.snapshot().comms);
    await fb('Skip message').tap();
    await finale.waitForFunction(t=>window.__ALIEN__.snapshot().comms!==t,text);
  }
  assert.equal(await finale.evaluate(()=>JSON.parse(localStorage.getItem('alien-shooter:campaign')||'{}').veraRevealed===true),false);
  await fb('Skip message').tap();
  await finale.waitForFunction(()=>JSON.parse(localStorage.getItem('alien-shooter:campaign')||'{}').veraRevealed===true);
  await fb('Pause').tap();await fb('Quit to menu').tap();await fb('Endless').waitFor();
  await fb('Campaign').tap();await fb('Vera').waitFor();
  await shot(finale,'candidate-revealed-finale-map');
  await finale.reload({waitUntil:'networkidle'});await fb('Campaign').tap();await fb('Vera').waitFor();
  await finale.close();
  const legacy=await browser.newPage({viewport:{width:390,height:760},isMobile:true,hasTouch:true});
  await require('./local-qa.cjs')(legacy);
  await legacy.addInitScript(()=>{
    localStorage.setItem('alien-shooter:campaign',JSON.stringify({sector:5,breakout:true,belt:true,finale:true,cleared:false}));
    localStorage.setItem('alien-shooter:campaign-checkpoint',JSON.stringify({kind:'finale',sector:5,score:150,ammo:200,lives:3,shieldHits:0,wave:2}));
  });
  await legacy.goto(root+'?debug=1',{waitUntil:'networkidle'});
  await legacy.getByRole('button',{name:'Campaign',exact:true}).tap();
  await legacy.getByRole('button',{name:'Vera',exact:true}).waitFor();
  assert.match(await legacy.locator('body').innerText(),/Vera · 150/);
  await legacy.close();

  // Verify failure disclosure without risking any real saves; fresh browser storage.
  const fail=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
  await fail.addInitScript(()=>{Storage.prototype.setItem=function(){throw new Error('Test storage unavailable')}});
  await fail.goto(root,{waitUntil:'networkidle'});
  await fail.getByRole('button',{name:'Settings',exact:true}).tap();
  await fail.getByRole('switch',{name:'Reduced effects'}).tap();
  await fail.getByText('Device storage unavailable. New progress or settings may not save.',{exact:true}).waitFor();
  await fail.close();
  console.log('PASS 390x760 title and original-art prologue; instant speed; reduced effects; skip without firing; Cinder Vera pause/keyboard resume/quit/checkpoint confirmation; Cinder paired ally tracers; shared first-run guidance and replay; pre/post revelation labels; 320x568 injected save failure warning');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
