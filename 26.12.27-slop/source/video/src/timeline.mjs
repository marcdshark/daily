// Every time in the clip, in the video's own seconds (spec, shots 4 and 5).
export const FPS=60, END=25;
export const STRIKES=[9,10.1,11.2,12.3,13.4];
export const RISE=.3, DROP=.25, BAND=960, UP=500;
export const HOLD=.09;
export const YARN_END=.33; // the hand-off yarn wipes off after the curtain has landed
export const ADD=14.5, ADDED=15.1, MACHINE=15.5;
export const CONES=[640,800,960,1120,1280];
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const prog=(t,a,b)=>clamp((t-a)/(b-a));
export const lerp=(a,b,p)=>a+(b-a)*p;
export const inOut=p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
export const out=p=>1-Math.pow(1-p,4);
const E=1e-6;
export function curtainTop(t){
  if(t>=MACHINE-RISE)return lerp(BAND,0,inOut(prog(t,MACHINE-RISE,MACHINE)));
  for(const T of STRIKES){
    if(t>=T-RISE-E&&t<T-E)return lerp(T===STRIKES[0]?1080:BAND,UP,out(prog(t,T-RISE,T)));
    if(t>=T-E&&t<T+DROP-E)return lerp(UP,BAND,inOut(prog(t,T+HOLD,T+DROP)));
  }
  return BAND;
}
// The hand-off yarn: the four cuts between sites, only while the curtain moves.
export const yarnOn=t=>STRIKES.slice(1).some(T=>t>=T-RISE-E&&t<T+YARN_END-E);
// ---- shot 5: SLOP ----
export const KEYS=[16.65,16.72,16.78,16.85], ENTER=17.25;
const ease=p=>p*p*(3-2*p);
// the camera over the live scarf: push in on the input box, at rest before the S is typed, then one long ease back out
export const PUSH=[15.9,16.6],SHUTTER=4,SUBS=16;
export function camera(t,[ix,iy]){
  const M=5.5;
  if(t<17.5){ // a pure zoom: one straight line into the last framing
    const z=1+(M-1)*ease(prog(t,...PUSH)),r=(1-1/z)/(1-1/M),W=1920/M,H=1080/M;
    return {x:r*clamp(ix-W/2,0,1920-W),y:r*clamp(iy-H/2,0,1080-H),width:1920/z,height:1080/z,z}}
  const z=M-(M-1)*ease(Math.pow(prog(t,17.5,20.9),.6));
  const k=(z-1)/(M-1),w=1920/z,h=1080/z;
  const x=clamp(lerp(960,ix,k)-w/2,0,1920-w),y=clamp(lerp(540,iy,k)-h/2,0,1080-h);
  return {x,y,width:w,height:h,z};
}
// the camera's positions while the shutter is open for the frame at t: one when it is at rest
export function exposures(t,box){
  const open=SHUTTER/2/FPS;if(t<=PUSH[0]-open||t>=PUSH[1]+open)return [camera(t,box)];
  return Array.from({length:SUBS},(_,j)=>camera(t+SHUTTER*((j+.5)/SUBS-.5)/FPS,box))}
// ---- shot 2: the hundred ----
export const LANDINGS=[1.85,2.4,2.675,2.95,3.225,3.5,3.775,4.05];
export const EIGHT=[31,41,48,51,70,77,84,94];
const rest=Array.from({length:100},(_,i)=>i+1).filter(n=>n!==45&&!EIGHT.includes(n));
let seed=12;for(let i=rest.length-1;i>0;i--){seed=(seed*16807)%2147483647;const j=seed%(i+1);[rest[i],rest[j]]=[rest[j],rest[i]]}
// the other 91 land faster and faster, the last on 5.2
export const FLIERS=rest.map((n,i)=>({n,at:4.12+1.08*Math.pow(i/(rest.length-1),.7)}));
export const count=t=>1+LANDINGS.filter(a=>t>=a-E).length+FLIERS.filter(f=>t>=f.at-E).length;
