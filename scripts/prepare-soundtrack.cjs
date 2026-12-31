'use strict';
// Create game-ready score assets from the composer's own local 48 kHz stereo WAV masters.
// No downloads, source overwrites, or generated music. Usage:
// node scripts/prepare-soundtrack.cjs "<master-folder>" "<scratch-folder>" "<MF encoder.exe>"
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const [masters, scratch, encoder] = process.argv.slice(2).map(p => path.resolve(p));
if (!masters || !scratch || !encoder) throw Error('Provide masters, scratch, Media Foundation encoder paths');
if (masters === scratch) throw Error('Scratch must not equal originals');
const output = path.resolve(__dirname, '../assets/soundtrack');
const docs = path.resolve(__dirname, '../docs/soundtrack-manifest.json');
const titles = {
  'Cosmic Frontier': ['cosmic-frontier', 'title/hangar'],
  'Neon Breach': ['neon-breach', 'breakout'],
  'Alien Forge': ['alien-forge', 'cinder'],
  'Neon Bloom': ['neon-bloom', 'rose'],
  'Abyssal Current': ['abyssal-current', 'tide'],
  'Asteroid Drift': ['asteroid-drift', 'shatter'],
  'Search and Seize': ['search-and-seize', 'drift'],
  'Frozen Velocity': ['frozen-velocity', 'rime'],
  'Sector Breach': ['sector-breach', 'umbra'],
  'Abyssal Core': ['abyssal-core', 'boss'],
  'Final Confrontation': ['final-confrontation', 'finale'],
  'Quiet Horizons': ['quiet-horizons', 'credits']
};
fs.mkdirSync(scratch,{recursive:true});
const rate=48000, sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function readWave(file) {
  const b=fs.readFileSync(file);
  let pos=12,fmt,data;
  if (b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WAVE') throw Error('not WAV: '+file);
  while(pos+8<=b.length){
    const n=b.readUInt32LE(pos+4), tag=b.toString('ascii',pos,pos+4);
    if(tag==='fmt ')fmt=b.subarray(pos+8,pos+8+n);
    if(tag==='data')data=b.subarray(pos+8,pos+8+n);
    pos+=8+n+(n%2);
  }
  if (!fmt || !data || fmt.readUInt16LE(0)!==1 || fmt.readUInt16LE(2)!==2 || fmt.readUInt32LE(4)!==rate || fmt.readUInt16LE(14)!==16 || data.length%4) throw Error('need stereo 48 kHz 16-bit PCM: '+file);
  return {bytes:b,data,frames:data.length/4};
}
function get(data,frame,channel){return data.readInt16LE(frame*4+2*channel);}
function rms(data, a, b){
  const frames=data.length/4; a=Math.max(0,Math.round(a));b=Math.min(frames,Math.round(b));
  let sum=0;
  for(let i=a;i<b;i+=4){const l=get(data,i,0)/32768,r=get(data,i,1)/32768;sum+=l*l+r*r;}
  return Math.sqrt(sum/Math.max(1,2*Math.ceil((b-a)/4)));
}
const db=x=>20*Math.log10(Math.max(1e-8,x));
function feature(data,a,b) {
  const n=4, values=[]; const h=(b-a)/n;
  for(let i=0;i<n;i++) values.push(db(rms(data,a+h*i,a+h*(i+1))));
  return values;
}
function chooseLoop(data, frames){
  const bin=Math.round(.08*rate), env=[];
  for(let p=0;p+bin<=frames;p+=bin)env.push(db(rms(data,p,p+bin)));
  let first=0;
  for(let i=0;i+3<env.length;i++) if(env.slice(i,i+4).filter(v=>v>-40).length>=3){first=i;break;}
  let last=env.length-1;
  for(let i=env.length-1;i>=3;i--)if(env.slice(i-3,i+1).filter(v=>v>-29).length>=3){last=i;break;}
  const a=Math.max(0,first*bin-Math.round(.04*rate)); const x=Math.round(.216*rate);
  // Match the short head/tail energy contours in an active region before the generated outro fade.
  const h=feature(data,a,a+x);
  let best={score:Infinity,end:Math.min(frames,(last+1)*bin)};
  const upper=Math.min(frames,(last+1)*bin), lower=Math.max(a+2*x,upper-2*rate);
  for(let end=lower;end<=upper;end+=Math.round(.02*rate)){
    const t=feature(data,end-x,end);
    if(Math.max(...t)<-37 || Math.min(...t)<-55) continue;
    const d=t.reduce((v,e,j)=>v+Math.pow(Math.max(-45,e)-Math.max(-45,h[j]),2),0)/4;
    const score=d+Math.pow((upper-end)/rate,2)*4;
    if(score<best.score)best={score,end};
  }
  const b=best.end;
  if(b-a<20*rate)throw Error('too short after trim');
  // A circular overlap: the tail blends into the source head. At EOF the next sample
  // naturally follows the last blended head sample. The initial 216 ms is not repeated.
  const pcm=Buffer.alloc((b-a-x)*4);
  const count=b-a-2*x;
  data.copy(pcm,0,(a+x)*4,(b-x)*4);
  for(let i=0;i<x;i++){
    const t=i/(x-1),w=t*t*(3-2*t);
    for(let c=0;c<2;c++){
      const y=Math.round(get(data,b-x+i,c)*(1-w)+get(data,a+i,c)*w);
      pcm.writeInt16LE(y,(count+i)*4+2*c);
    }
  }
  const seam=Math.max(...[0,1].map(c=>Math.abs(get(pcm,0,c)-get(pcm,pcm.length/4-1,c))))/32768;
  const expected=Math.max(...[0,1].map(c=>Math.abs(get(data,a+x,c)-get(data,a+x-1,c))))/32768;
  if(Math.abs(seam-expected)>1/32768)throw Error('non-contiguous circular splice');
  return {pcm,start:a/rate,end:b/rate,overlap:x/rate,seamDelta:seam,seamTailDb:db(rms(pcm,pcm.length/4-x,pcm.length/4)),seamHeadDb:db(rms(pcm,0,x))};
}
function writeWave(file,pcm) {
  const head=Buffer.alloc(44); head.write('RIFF',0);head.writeUInt32LE(36+pcm.length,4);
  head.write('WAVEfmt ',8);head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(2,22);
  head.writeUInt32LE(rate,24);head.writeUInt32LE(rate*4,28);head.writeUInt16LE(4,32);head.writeUInt16LE(16,34);
  head.write('data',36);head.writeUInt32LE(pcm.length,40);
  fs.writeFileSync(file,Buffer.concat([head,pcm]));
}
function boxes(b,a,z){
  const out=[];while(a<z){const n=b.readUInt32BE(a),type=b.toString('ascii',a+4,a+8);if(n<8||a+n>z)throw Error('bad MP4 box');out.push({type,a,n});a+=n;}return out;
}
function fastStart(file){
  const b=fs.readFileSync(file),ts=boxes(b,0,b.length), mo=ts.find(x=>x.type==='moov'),md=ts.find(x=>x.type==='mdat');
  if(!mo||!md||mo.a<md.a)return;
  if(mo.a+mo.n!==b.length||md.a+md.n!==mo.a)throw Error('unexpected MP4 layout');
  const m=Buffer.from(b.subarray(mo.a));let offsets=0;
  function patch(a,z){for(const k of boxes(m,a,z)){
    if(['moov','trak','mdia','minf','stbl'].includes(k.type))patch(k.a+8,k.a+k.n);
    if(k.type==='co64')throw Error('large file offsets unexpected');
    if(k.type==='stco'){const n=m.readUInt32BE(k.a+12);for(let i=0;i<n;i++){const p=k.a+16+4*i, old=m.readUInt32BE(p);if(old<md.a||old>=mo.a)throw Error('bad chunk offset');m.writeUInt32BE(old+m.length,p);offsets++;}}
  }}
  patch(0,m.length);if(!offsets)throw Error('missing sample offsets');
  fs.writeFileSync(file,Buffer.concat([b.subarray(0,md.a),m,b.subarray(md.a,mo.a)]));
}
function run(args){const r=spawnSync(encoder,args,{encoding:'utf8',windowsHide:true});if(r.status!==0)throw Error(r.error||r.stderr||r.stdout);return r.stdout.trim();}
const manifest=[];
for(const [title,[slug,scene]] of Object.entries(titles)){
  const source=path.join(masters,title+'.wav'), w=readWave(source);
  const loop=scene!=='credits';const edit=loop?chooseLoop(w.data,w.frames):{pcm:w.data,start:0,end:w.frames/rate,overlap:0,seamDelta:null,seamTailDb:null,seamHeadDb:null};
  const edited=path.join(scratch,slug+'.wav'),encoded=path.join(output,slug+'.m4a');
  writeWave(edited,edit.pcm);
  run([edited,encoded]);fastStart(encoded);
  const decoded=run([edited,encoded,'verify']);
  const {pcm,...measured}=edit;
  manifest.push({title,scene,source: title+'.wav',sourceSha256:sha(w.bytes),originalSeconds:w.frames/rate,loop,editedSeconds:pcm.length/(rate*4),...measured,aacSha256:sha(fs.readFileSync(encoded)),aacBytes:fs.statSync(encoded).size,decoded});
  console.log(title,scene,JSON.stringify(measured),decoded);
}
fs.writeFileSync(docs,JSON.stringify({source:"User-provided original Flow Music WAV files for Azhurel, 2026-12-31. Original WAV masters and generation/license records are retained separately; only edited game-ready recordings are bundled.",method:"Trim game loops to active lead/tail; circular 216 ms smooth overlap, retains generated musical variety; natural credits; per-track gain around -16 LUFS, AAC 48 kHz stereo nominal 192 kb/s; verify decode and sample correlation.",tracks:manifest},null,2)+'\n');
