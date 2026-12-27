// The hand-off yarn's line at any time: off one real shape, into one hanging wave on the beat, onto the next shape.
import {STRIKES,RISE,YARN_END,yarnOn,prog,lerp,inOut,out} from './timeline.mjs';
export const siteScale=(t,T)=>lerp(1.04,1,out(prog(t,T,T+.5)));
const HALF=1700,STEP=8,N=HALF*2/STEP+1,S=Array.from({length:N},(_,i)=>-HALF+i*STEP);
const WAVE={y:90,amp:42,len:1500};
const wave=s=>WAVE.amp*Math.sin(2*Math.PI*s/WAVE.len+.9);
const HANG=S.map(s=>WAVE.y+wave(s));
// a real shape as height over x, held flat past its two ends
const along=(pts,scale)=>{const p=pts.map(([x,y])=>[960+(x-960)*scale,480+(y-480)*scale]);let j=1;
  return S.map(s=>{const x=960+s;if(x<=p[0][0])return p[0][1];if(x>=p.at(-1)[0])return p.at(-1)[1];
    while(j<p.length-1&&p[j][0]<x)j++;const a=p[j-1],b=p[j];return lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]||1))})};
// corners pull out of a line as it takes up slack
const soften=(ys,r)=>{const k=Math.round(r/STEP);if(!k)return ys;let a=ys;
  for(let n=0;n<3;n++){const sum=[0];for(const v of a)sum.push(sum.at(-1)+v);
    a=a.map((_,i)=>{const h=Math.min(k,i,a.length-1-i);return (sum[i+h+1]-sum[i-h])/(2*h+1)})}return a};
const level=ys=>ys.map((y,i)=>[960+S[i],y]);
// q 0: flat in the hanging wave. q 1: upright on the flags' middle halyard.
const upright=(q,scale)=>{const th=q*Math.PI/2,px=lerp(960,960-63*scale,q),py=lerp(WAVE.y,300,q),c=Math.cos(th),n=Math.sin(th);
  return S.map(s=>{const w=wave(s)*(1-q);return [px+s*c-w*n,py+s*n+w*c]})};
const FLAGS='flags';
const shapeAt=(i,shapes,scale,lifting)=>i===2?FLAGS:along([
  shapes.bells,[[0,440],[1920,440]],null,lifting?shapes.braidLift:shapes.braid,[[0,184],[1920,184]]][i],scale);
export function yarnPath(t,shapes){
  if(!yarnOn(t))return null;
  const i=STRIKES.findIndex((T,k)=>k>0&&t>=T-RISE-1e-6&&t<T+YARN_END-1e-6),T=STRIKES[i];
  if(t<=T+1e-6){const q=inOut(prog(t,T-RISE,T)),A=shapeAt(i-1,shapes,1,true);
    return A===FLAGS?upright(1-q,1):level(soften(A,Math.max(32,150*q)).map((y,j)=>lerp(y,HANG[j],q)))}
  const q=inOut(prog(t,T+.1,T+.21)),B=shapeAt(i,shapes,siteScale(t,T));
  return B===FLAGS?upright(q,siteScale(t,T)):level(soften(B,Math.max(16,150*(1-q))).map((y,j)=>lerp(HANG[j],y,q)));
}
// after landing it wipes away along its length
export const wipe=t=>{const T=STRIKES.find((T,k)=>k>0&&t>=T-RISE-1e-6&&t<T+YARN_END-1e-6);return T?prog(t,T+.21,T+YARN_END):0};
