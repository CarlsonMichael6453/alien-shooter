'use strict';
// Run on an actual web export served at SOUNDTRACK_URL (the local preview is
// supported too). This exercises real AAC decode and WebAudio, not just mocks.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const base = process.env.SOUNDTRACK_URL || 'http://127.0.0.1:4176/alien-shooter/';
const targets = ['neon-breach','alien-forge','neon-bloom','abyssal-current','asteroid-drift','hollow-drift','frozen-velocity','sector-breach','final-confrontation','quiet-horizons'];
const sectors = ['breakout','1','2','3','asteroids','4','5','6','finale','credits'];

async function main() {
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--autoplay-policy=user-gesture-required']});
  const ctx=await browser.newContext({viewport:{width:390,height:766},hasTouch:true});
  const page=await ctx.newPage(), errors=[];
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  await require('./local-qa.cjs')(page);
  await page.addInitScript(()=>{
    window.testMedia=[];
    window.playGestures=[];
    let lastGesture='';
    for(const type of ['pointerdown','pointerup','touchstart','touchend','click','keydown']){
      window.addEventListener(type,e=>{if(e.isTrusted)lastGesture=e.type},{capture:true});
    }
    const A=window.Audio;
    window.Audio=class extends A{
      constructor(...args){super(...args);window.testMedia.push(this)}
      play(){window.playGestures.push(lastGesture);return super.play()}
    };
    const source=AudioContext.prototype.createMediaElementSource;
    const wave=AudioContext.prototype.createWaveShaper;
    let streamMeter,masterMeter;
    function tap(node){
      const meter=node.context.createAnalyser();meter.fftSize=1024;node.connect(meter);
      const data=new Float32Array(meter.fftSize);
      return ()=>{meter.getFloatTimeDomainData(data);let p=0;for(const s of data)p=Math.max(p,Math.abs(s));return p};
    }
    AudioContext.prototype.createMediaElementSource=function(media){
      const node=source.call(this,media);streamMeter=tap(node);return node;
    };
    AudioContext.prototype.createWaveShaper=function(){
      const node=wave.call(this);if(!masterMeter)masterMeter=tap(node);return node;
    };
    window.streamPeak=()=>streamMeter?.()??0;
    window.masterPeak=()=>masterMeter?.()??0;
  });
  const button=n=>page.getByRole('button',{name:n,exact:true});
  const check=async slug=>{
    await page.waitForFunction(n=>window.testMedia.some(m=>decodeURIComponent(m.currentSrc).replaceAll('_','-').includes(n) && !m.paused && m.currentTime>.09 && window.streamPeak()>1e-5),slug);
    const data=await page.evaluate(()=>window.testMedia.map(m=>({src:m.currentSrc,loop:m.loop,time:m.currentTime,duration:m.duration,paused:m.paused,signal:window.streamPeak()})));
    assert.equal(data.length,1);assert.equal(data[0].loop,slug!=='quiet-horizons');
    assert.ok(Number.isFinite(data[0].duration));
    console.log('PASS actual playback',slug,data[0].duration.toFixed(2));
  };
  try{
    await page.goto(base+'?debug=1');
    await button('Endless').waitFor();
    await button('Tap to enable sound').waitFor();
    assert.equal(await page.evaluate(()=>window.testMedia.length),0,'no audible autoplay before a browser gesture');
    await page.getByText('AZHUREL',{exact:true}).tap();
    await check('cosmic-frontier');
    await button('Tap to enable sound').waitFor({state:'hidden'});
    assert.equal((await page.evaluate(()=>window.__ALIEN__.snapshot())).mode,'ready');
    assert.equal((await page.evaluate(()=>window.__ALIEN__.snapshot())).ui,'none');
    assert.equal(await page.evaluate(()=>window.__ALIEN__.snapshot().shotsFired),0);
    assert.ok(['pointerup','touchend','click'].includes(await page.evaluate(()=>window.playGestures[0])),'first touch attempt occurs on lift, never down');
    const startTime=await page.evaluate(()=>window.testMedia[0].currentTime);
    await page.getByText('AZHUREL',{exact:true}).tap();
    assert.ok(await page.evaluate(t=>window.testMedia.length===1 && window.testMedia[0].currentTime>=t,startTime));
    console.log('PASS first title tap starts menu music; second tap does not restart or navigate');
    await button('Settings').tap();
    await button('Mute Music').click();
    await button('Unmute Music').waitFor();
    await page.waitForFunction(()=>window.testMedia[0].paused);
    assert.ok(await button('Mute SFX').isVisible(),'muting music must not mute effects');
    await page.reload({waitUntil:'networkidle'});
    await button('Endless').waitFor();
    assert.equal(await button('Tap to enable sound').count(),0,'saved mute suppresses the prompt');
    await page.getByText('AZHUREL',{exact:true}).tap();
    await page.waitForTimeout(250);
    assert.ok(await page.evaluate(()=>window.testMedia.every(m=>m.paused)),'a title tap must respect saved mute');
    await button('Settings').tap();
    await button('Unmute Music').click();
    await button('Mute Music').waitFor();
    await check('cosmic-frontier');
    await button('Mute SFX').click();
    await button('Unmute SFX').waitFor();
    await check('cosmic-frontier');
    await button('Unmute SFX').click();
    await button('Mute SFX').waitFor();
    await page.keyboard.press('Escape');
    // Open from the unchanged menu; keep the same player/playhead through every page.
    await button('Campaign').tap();
    await button('Reveal full text').waitFor();
    await check('mysterious-transmission');
    await button('Reveal full text').tap();
    const storyStart=await page.evaluate(()=>window.testMedia[0].currentTime);
    await button('Continue to transmission').tap();
    await button('Reveal full message').waitFor();
    await check('mysterious-transmission');
    assert.ok(await page.evaluate(t=>window.testMedia[0].currentTime>=t,storyStart),'intro → signal → Vera retains the playhead');
    assert.equal(await page.evaluate(()=>window.__ALIEN__.snapshot().shotsFired),0);
    // Prologue wrap while reading; actual media signal survives wrapping.
    await page.evaluate(()=>{const m=window.testMedia[0];m.currentTime=m.duration-.25});
    await page.waitForFunction(()=>{const m=window.testMedia[0];return !m.paused&&m.currentTime>.02&&m.currentTime<2&&window.streamPeak()>1e-5});
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
    await page.waitForFunction(()=>window.testMedia[0].paused);
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
    await check('mysterious-transmission');
    for(let i=0;i<4;i++){
      const reveal=button('Reveal full message');
      if(await reveal.isVisible())await reveal.tap();
      const next=button(i<3?'Continue':'To the ship');
      await next.waitFor();
      await check('mysterious-transmission');
      await next.tap();
    }
    await check('neon-breach');
    assert.equal(await page.evaluate(()=>window.__ALIEN__.snapshot().shotsFired),0,'story actions do not shoot into gameplay');
    await button('Pause').tap();
    await button('Quit to menu').tap();
    await check('cosmic-frontier');
    console.log('PASS opening continuity, loop, visibility pause/resume, reveal/continue/to-ship labels and no-shot launch');
    await button('Endless').tap();
    await check('alien-forge');
    await page.evaluate(()=>{const media=window.testMedia[0];media.currentTime=media.duration-.25});
    await page.waitForFunction(()=>{const m=window.testMedia[0];return !m.paused&&m.currentTime>.02&&m.currentTime<2&&window.streamPeak()>1e-5});
    console.log('PASS actual wrap into loop head');
    await button('Pause').tap();
    await page.waitForFunction(()=>window.testMedia[0].paused);
    const pausedTime=await page.evaluate(()=>window.testMedia[0].currentTime);
    await page.waitForTimeout(200);
    assert.ok(Math.abs(await page.evaluate(()=>window.testMedia[0].currentTime)-pausedTime)<.03);
    await button('Resume').tap();await check('alien-forge');
    assert.ok(await page.evaluate(t=>window.testMedia[0].currentTime>=t-.03,pausedTime));
    console.log('PASS pause and resume retain position');
    // Synthetic visibility event isolates the audio policy from browser tab throttling.
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
    await page.waitForFunction(()=>window.testMedia[0].paused);
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
    await button('Resume').waitFor();
    assert.ok(await page.evaluate(()=>window.testMedia[0].paused));
    await button('Resume').tap();
    await check('alien-forge');
    console.log('PASS visibility pause/resume policy');
    await page.keyboard.down('Space');
    await page.keyboard.down('ArrowRight');
    const peak=await page.evaluate(async()=>{
      let p=0;for(let i=0;i<50;i++){p=Math.max(p,window.masterPeak());await new Promise(r=>setTimeout(r,16))}return p;
    });
    await page.keyboard.up('ArrowRight');await page.keyboard.up('Space');
    assert.ok(peak>.001 && peak<.95, 'audible master output stays below clipping: '+peak);
    console.log('PASS music + keyboard firing output peak',peak.toFixed(4));
    // Verify all campaign cue placements using a fresh local game context and
    // the existing loopback-only game QA route. No actual saves are loaded.
    for(const [i,id] of sectors.entries()){
      await page.goto(base+'?debug=1&unlockCampaign=1&sector='+id);
      await page.getByRole('button',{name:/campaign/i}).first().waitFor();
      await page.keyboard.press('Shift');
      await page.getByRole('button',{name:/campaign/i}).first().tap();
      await check(targets[i]);
      if(targets[i]==='hollow-drift'){
        await page.evaluate(()=>{const m=window.testMedia[0];m.currentTime=m.duration-.25});
        await page.waitForFunction(()=>{const m=window.testMedia[0];return !m.paused&&m.currentTime>.02&&m.currentTime<2&&window.streamPeak()>1e-5});
        assert.equal(await page.evaluate(()=>window.testMedia.some(m=>m.currentSrc.includes('search-and-seize'))),false);
        console.log('PASS Hollow Drift replacement loops with real audio output');
      }
    }
    await page.goto(base+'?debug=1');
    await button('Endless').tap();
    await check('alien-forge');
    await page.evaluate(()=>window.__ALIEN__.apply(s=>{s.wave=3;s.waveBreak=s.waveSpawned=0;s.score=425;s.enemies=[];}));
    await check('abyssal-core');
    // The same real boss-spawn entry point in another regular sector.
    await page.goto(base+'?debug=1');
    await button('Endless').tap();
    await check('alien-forge');
    await page.evaluate(()=>window.__ALIEN__.apply(s=>{s.wave=8;s.waveBreak=.001;s.waveSpawned=0;s.score=425;s.enemies=[];}));
    await check('nebula-overlord');
    await page.evaluate(()=>{const m=window.testMedia[0];m.currentTime=m.duration-.25});
    await page.waitForFunction(()=>{const m=window.testMedia[0];return !m.paused&&m.currentTime>.02&&m.currentTime<2&&window.streamPeak()>1e-5});
    await button('Pause').tap();
    await page.waitForFunction(()=>window.testMedia[0].paused);
    await button('Resume').tap();
    await check('nebula-overlord');
    // Fresh title with sound-on: keyboard capture must work even when game navigation
    // would otherwise consume Tab; the explicit sound action is also independently usable.
    await page.goto(base+'?debug=1');
    await button('Tap to enable sound').waitFor();
    await page.keyboard.press('Tab');
    await check('cosmic-frontier');
    assert.equal(await page.evaluate(()=>window.__ALIEN__.snapshot().mode),'ready');
    await page.goto(base+'?debug=1');
    await button('Tap to enable sound').tap();
    await check('cosmic-frontier');
    assert.equal(await page.evaluate(()=>window.__ALIEN__.snapshot().ui),'none');
    assert.deepEqual(errors,[]);
    console.log('All 14 real AAC cues, first-title tap, persisted mute, keyboard and sound action passed with no browser errors.');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
