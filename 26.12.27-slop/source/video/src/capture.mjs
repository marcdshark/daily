// Captures the real sites as frames at 2x, with each page's clock faked and stepped 1/60 s. No site file is edited.
import {spawn,execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const {exposures,KEYS,ENTER,MACHINE}=await import('./timeline.mjs');
const V=path.resolve(new URL('..',import.meta.url).pathname),W=V+'/..';
fs.mkdirSync(V+'/log',{recursive:true});
const only=process.argv.slice(2);
const log=m=>{console.log(m);fs.appendFileSync(V+'/log/build.log',m+'\n')};
const z=ms=>new Promise(r=>setTimeout(r,ms));
const clock=`(()=>{let t=0,id=1,seed=7;const timers=new Map(),rafs=new Map(),born=new WeakMap();
const D=Date,base=new D(2026,11,27,16,0,0).getTime();
window.Date=class extends D{constructor(...a){a.length?super(...a):super(base+t)}static now(){return base+t}};
performance.now=()=>t;Math.random=()=>(seed=(seed*16807)%2147483647)/2147483647;
window.requestAnimationFrame=f=>(rafs.set(id,f),id++);window.cancelAnimationFrame=i=>rafs.delete(i);
window.setTimeout=(f,ms=0,...a)=>(timers.set(id,{f,a,at:t+ms}),id++);window.setInterval=(f,ms=0,...a)=>(timers.set(id,{f,a,at:t+ms,every:Math.max(4,ms)}),id++);
window.clearTimeout=window.clearInterval=i=>timers.delete(i);
const node=()=>{const p={value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}};return{frequency:p,gain:p,connect:n=>n,start(){},stop(){}}};
window.AudioContext=class{get currentTime(){return t/1000}resume(){return Promise.resolve()}createOscillator(){return node()}createGain(){return node()}createDynamicsCompressor(){return node()}get destination(){return node()}};
window.__step=ms=>{const end=t+ms;for(;;){let k,n;for(const [i,v] of timers)if(v.at<=end&&(!n||v.at<n.at)){k=i;n=v}if(!n)break;t=Math.max(t,n.at);if(n.every)n.at+=n.every;else timers.delete(k);n.f(...n.a)}
t=end;const due=[...rafs.values()];rafs.clear();due.forEach(f=>f(t));
for(const a of document.getAnimations()){if(!born.has(a))born.set(a,t-ms);a.pause();a.currentTime=t-born.get(a)}};})()`;
const prof=fs.mkdtempSync(path.join(os.tmpdir(),'cap-'));
const c=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--hide-scrollbars','--user-data-dir='+prof,'about:blank'],{stdio:'ignore'});
let port;for(let i=0;i<100&&!port;i++){await z(100);try{port=fs.readFileSync(prof+'/DevToolsActivePort','utf8').split('\n')[0]}catch{}}
const tg=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.type=='page');
const w=new WebSocket(tg.webSocketDebuggerUrl);await new Promise(r=>w.onopen=r);let n=0;const P={};w.onmessage=e=>{const m=JSON.parse(e.data);P[m.id]?.(m.result||m)};
const s=(method,params={})=>new Promise(r=>{P[++n]=r;w.send(JSON.stringify({id:n,method,params}))});
const js=async e=>{const r=await s('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||e);return r.result.value};
await s('Page.enable');await s('Page.addScriptToEvaluateOnNewDocument',{source:clock});
const step=async(k=1)=>{for(let i=0;i<k;i++)await js('__step(1000/60)')};
async function load(file,h){await s('Emulation.setDeviceMetricsOverride',{width:1920,height:h,deviceScaleFactor:2,mobile:false});
  await s('Page.navigate',{url:'file://'+file});await z(1200);await js('document.fonts.ready.then(()=>1)')}
async function open(file,h){await s('Emulation.setDeviceMetricsOverride',{width:1920,height:h,deviceScaleFactor:2,mobile:false});
  await s('Page.navigate',{url:'file://'+file});await z(1200);await js('document.fonts.ready.then(()=>1)');await step(180);await z(300);await step(30)}
const shot=async(f,clip)=>fs.writeFileSync(f,Buffer.from((await s('Page.captureScreenshot',{format:'jpeg',quality:94,...(clip&&{clip:{x:clip.x,y:clip.y,width:clip.width,height:clip.height,scale:clip.z}})})).data,'base64'));
const dir=name=>{const d=`${V}/public/${name}`;fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true});return d};
const pad=i=>String(i).padStart(4,'0');
const key=ch=>s('Input.dispatchKeyEvent',{type:'keyDown',key:ch,text:ch}).then(()=>s('Input.dispatchKeyEvent',{type:'keyUp',key:ch}));
const braid=()=>js(`(()=>{const o=[];for(const p of document.querySelectorAll('#braid g[data-b="1"] path')){const m=p.getScreenCTM(),L=p.getTotalLength();for(let i=0;i<=L;i+=3){const q=p.getPointAtLength(i).matrixTransform(m);if(q.x>-200&&q.x<2100)o.push([Math.round(q.x),Math.round(q.y)])}}return o.sort((a,b)=>a[0]-b[0])})()`);
const shapes=JSON.parse(fs.readFileSync(V+'/src/shapes.json'));
let box;
const jobs={
  // site 45 of the hundred, its sun sinking by its own scroll; the headline stays "Dusk" up to 0.148 of the way
  open45:{file:W+'/hundred/45.html',h:1080,frames:130,at:async i=>js(`(t=>scrollTo(0,.148*Math.min(1,t/1.85)*(document.getElementById('track')||document.documentElement).scrollHeight-.148*Math.min(1,t/1.85)*innerHeight))(${i/60})`)},
  site1:{file:W+'/steps/1.html',h:960,frames:66,before:async()=>{await js('play.click()');await step(50)}},
  // live: the page starts weaving about 1.3 s before the yarn lands, so it is still weaving while it is on screen
  site2:{file:W+'/steps/2.html',h:960,frames:66,raw:true,before:async()=>{await step(63)}},
  site3:{file:W+'/steps/3.html',h:960,frames:66,before:async()=>{await step(120)}},
  // ringing long enough that the braid is travelling
  site4:{file:W+'/steps/4.html',h:960,frames:66,before:async()=>{await js('play.click()');await step(660)},
    at:async i=>{if(i==13)shapes.braid=await braid();if(i==48)shapes.braidLift=await braid()}},
  site5:{file:W+'/steps/5.html',h:960,frames:126,at:async i=>{if(i==15)await js('word.focus();word.select()');const t='knitwear';if(i>=16&&(i-16)%4==0&&(i-16)/4<t.length)await key(t[(i-16)/4])}},
  scarf:{file:W+'/steps/6.html',h:1080,frames:Math.round((25-MACHINE)*60),before:async()=>{await step(150);box=await js('(r=>[r.x+r.width/2,r.y+r.height/2])(word.getBoundingClientRect())')},
    clips:i=>exposures(MACHINE+i/60,box),
    at:async i=>{const t=MACHINE+i/60,on=a=>Math.abs(t-a)<1/120;
      KEYS.forEach(()=>0);for(const [k,a] of KEYS.entries())if(on(a)){await js('word.focus()');await key('SLOP'[k])}
      if(on(ENTER)){await s('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'});await s('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});log('submitted '+await js('live.textContent'))}}},
};
for(const [name,j] of Object.entries(jobs)){if(only.length&&!only.includes(name))continue;
  if(j.raw)await load(j.file,j.h);else await open(j.file,j.h);await j.before?.();const d=dir(name);
  for(let i=0;i<j.frames;i++){await j.at?.(i);await step();const cs=j.clips?.(i)||[undefined];
    if(cs.length===1)await shot(`${d}/${pad(i)}.jpg`,cs[0]);
    else{const m=fs.mkdtempSync(path.join(os.tmpdir(),'sub-')); // one page moment, the camera moving through it: the real blur of the push
      for(const [k,q] of cs.entries())await shot(`${m}/${pad(k)}.jpg`,q);
      execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-i',m+'/%04d.jpg','-vf',`tmix=frames=${cs.length},select='eq(n,${cs.length-1})'`,'-frames:v','1','-q:v','2',`${d}/${pad(i)}.jpg`]);fs.rmSync(m,{recursive:true})}}
  log(`captured ${name}: ${j.frames} frame(s)`)}
fs.writeFileSync(V+'/src/shapes.json',JSON.stringify(shapes));
w.close();c.kill();process.exit()
