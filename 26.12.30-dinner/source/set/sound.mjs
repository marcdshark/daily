// node sound.mjs: the whole soundtrack, synthesised from the same frames as the picture. Seeded, no recordings, no music.
// Writes out/sound-raw.wav (48 kHz stereo, 28.5 s).
import fs from 'fs';
const SR=48000,FPS=30,frames=JSON.parse(fs.readFileSync(new URL('out/strings.json',import.meta.url))),N=frames.length*SR/FPS;
let seed=20261230;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const bus=()=>[new Float64Array(N),new Float64Array(N)],dry=bus(),send=bus();
const add=(t,mono,pan=0,wet=.25)=>{const s=Math.round(t*SR),l=Math.cos((pan+1)*Math.PI/4),r=Math.sin((pan+1)*Math.PI/4);
  for(let i=0;i<mono.length&&s+i<N;i++){const a=mono[i]*l,b=mono[i]*r;dry[0][s+i]+=a;dry[1][s+i]+=b;send[0][s+i]+=a*wet;send[1][s+i]+=b*wet}};
// a resonant body: decaying partials [Hz, level, decay s] with a short noise strike
function strike(partials,len,noise=0,noiseDecay=.002){const x=new Float64Array(Math.round(len*SR));let prev=0;
  for(let i=0;i<x.length;i++){const t=i/SR,a=Math.min(1,t/.0006),w=rnd()*2-1,hp=w-prev;prev=w;
    let v=noise*hp*Math.exp(-t/noiseDecay);for(const[f,g,d]of partials)v+=g*Math.sin(2*Math.PI*f*t)*Math.exp(-t/d);
    x[i]=v*a*Math.min(1,(x.length-i)/240)}return x}
const clink=(amp,f0=1900+rnd()*2400,ring=1)=>strike([[f0,.55*amp,(.035+rnd()*.05)*ring],[f0*(2.29+rnd()*.08),.3*amp,.028*ring],[f0*(3.82+rnd()*.2),.14*amp,.014*ring],[f0*.51,.12*amp,.02]],.45*ring,.22*amp);
// 1. the clock: a soft wooden tick each time the digits change, a fuller one where it stops
let tock=0;
for(let f=1;f<frames.length;f++)if(frames[f].clock!==frames[f-1].clock){const hi=tock++%2?1.0:1.19;add(f/FPS,strike([[1150*hi,.09,.010],[2900*hi,.035,.004]],.06,.05,.0015),-.55,.12)}
for(const f of [120,240,375,660,750]){add(f/FPS,strike([[620,.20,.045],[1480,.09,.018],[3100,.03,.006]],.25,.07),-.55,.3);
  if(f===375||f===750)add((f+7)/FPS,strike([[1400,.05,.008]],.05,.02),-.55,.2)}       // the knife's rebound
// 2. cutlery on plates: as many as there are people eating, placed where their country is on screen
const X={BE:380,BG:720,DE:460,EE:670,EL:690,ES:180,FR:310,IT:490,LV:660,LT:650,LU:400,HU:590,NL:390,PL:590,RO:700,SI:530,FI:660,NO:480,UK:280,RS:640,TR:900};
const eating=s=>Object.fromEntries(Object.entries(s.light).map(([c,v])=>[c,Math.max(0,v-6)/30]));
for(let t=.04;t<25.6;){
  const f=Math.min(frames.length-1,Math.floor(t*FPS)),w=eating(frames[f]),all=Object.values(w).reduce((a,b)=>a+b,0);
  const hush=t>=12.5&&t<16?0:1;                                                        // 17:00: only the few forks below
  const out=t<25?1:1-(t-25)/.6;                                                         // 22:00: everyone else finishes
  const rate=(1.2+2.6*all)*hush*out;
  if(rate<.05){t+=.05;continue}
  let pick=rnd()*all,code='ES';for(const c in w){pick-=w[c];if(pick<=0){code=c;break}}
  const amp=(.05+.10*Math.min(1,all/9))*(.35+.65*rnd())*out;
  add(t,clink(amp),(X[code]/1080*2-1)*.7,.3);
  if(rnd()<.12)add(t+.03+rnd()*.05,clink(amp*.6),(X[code]/1080*2-1)*.7,.3);             // knife answers fork
  if(rnd()<.07)add(t,strike([[180+rnd()*90,amp*.9,.03],[410,amp*.3,.02]],.15,amp*.15),(X[code]/1080*2-1)*.7,.2);  // a plate set down
  t+=-Math.log(1-rnd())/rate*.75+.012;
}
// 3. 17:00: a few forks, Norway's
for(const[t,a,f0]of[[12.95,.20,2350],[13.12,.11,3150],[14.05,.17,2620],[14.85,.13,2210],[14.97,.09,3020],[15.6,.12,2480]])add(t,clink(a,f0,1.5),-.08,.45);
// 4. after 22:00: one fork still going, down in Spain
for(const[t,a,f0]of[[25.75,.19,2440],[25.9,.08,3300],[26.6,.17,2390],[27.3,.15,2460],[27.43,.06,3280],[27.95,.12,2410]])add(t,clink(a,f0,1),-.6,.3);
// a small room: four damped combs a side, then two allpasses
function room(x,lengths){const out=new Float64Array(N);
  for(const L of lengths){const buf=new Float64Array(L);let p=0,lp=0;for(let i=0;i<N;i++){const y=buf[p];lp=y*.65+lp*.35;buf[p]=x[i]+lp*.72;out[i]+=y/lengths.length;p=(p+1)%L}}
  for(const L of [241,83]){const buf=new Float64Array(L);let p=0;for(let i=0;i<N;i++){const d=buf[p],v=out[i]+d*.5;out[i]=d-v*.5;buf[p]=v;p=(p+1)%L}}
  return out}
const wet=[room(send[0],[1117,1361,1559,1801]),room(send[1],[1151,1399,1601,1847])];
// room tone, filtered round the loop so its end runs into its start
const tone=[0,1].map(()=>{const w=Float64Array.from({length:N},()=>rnd()*2-1),o=new Float64Array(N);let a=0,b=0;
  for(let k=0;k<2;k++)for(let i=0;i<N;i++){a+=.04*(w[i]-a);b+=.04*(a-b);o[i]=b}return o});
const wav=Buffer.alloc(44+N*4);wav.write('RIFF',0);wav.writeUInt32LE(36+N*4,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);
wav.writeUInt32LE(SR,24);wav.writeUInt32LE(SR*4,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(N*4,40);
let peak=0;
for(let i=0;i<N;i++){const edge=Math.min(1,i/(SR*.005),(N-1-i)/(SR*.04));          // events start and end at zero: no click at the loop
  for(const c of [0,1]){const v=(dry[c][i]+wet[c][i]*.8)*edge+tone[c][i]*.012;peak=Math.max(peak,Math.abs(v));wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+i*4+c*2)}}
fs.writeFileSync(new URL('out/sound-raw.wav',import.meta.url),wav);
console.log('samples',N,'seconds',N/SR,'peak before mastering',peak.toFixed(3));
