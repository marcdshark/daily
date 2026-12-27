// Everything we make on top of the real sites: the band (curtain), type, the five strands, the hand-off yarn.
import {STRIKES,RISE,DROP,HOLD,BAND,UP,ADD,ADDED,MACHINE,CONES,curtainTop,yarnOn,prog,lerp,inOut,out,clamp} from './timeline.mjs';
import {bake,bakeBlocks,strand,resample} from './wool.js';
import {yarnPath,wipe,siteScale} from './yarn.mjs';
export {siteScale};
import shapes from './shapes.json';
export const INK='#0B3327',CREAM='#FFF9EF',PINK='#F5A8C8';
const WOOL=['#E4301B','#FCF5F2','#2A49DB','#F6B80E','#0A5239'];
const PHRASES=[['subject','dusk'],['palette','navy to peach'],['typeface','thin serif'],['layout','headline top left'],['interaction','scroll to move the sun']];
export const ADDLINE='+ Let motion carry it: really cool motion design';
const F=(w,s)=>`${w} ${s}px SFR`;
let K;
function kit(c){
  if(K)return K;
  const tex=WOOL.map(h=>bake([h])),yarn=bakeBlocks(),lit=bake(['green-lit']);
  const widths=PHRASES.map(([cat])=>{c.font=F(850,64);return c.measureText(cat).width});
  const gap=(1680-widths.reduce((a,b)=>a+b))/4;let x=120;
  const row=widths.map(w=>{const o={x,w};x+=w+gap;return o});
  const habit=PHRASES.map(([,h])=>{c.font=F(1000,200);return Math.min(232,200*1680/c.measureText(h).width)});
  const noise=document.createElement('canvas');noise.width=noise.height=512;const n=noise.getContext('2d'),d=n.createImageData(512,512);let s=3;
  for(let i=0;i<d.data.length;i+=4){s=(s*16807)%2147483647;d.data[i]=d.data[i+1]=d.data[i+2]=s%256;d.data[i+3]=255}n.putImageData(d,0,0);
  return K={tex,lit,yarn,row,habit,noise};
}
const grain=(c,x,y,w,h)=>{c.save();c.globalAlpha=.06;c.globalCompositeOperation='overlay';c.fillStyle=c.createPattern(K.noise,'repeat');c.fillRect(x,y,w,h);c.restore()};
function text(c,str,x,y,weight,size,colour){
  c.save();c.font=F(weight,size);c.fillStyle=colour;c.textBaseline='alphabetic';
  if(colour===CREAM){c.shadowColor='rgba(12,22,52,.75)';c.shadowBlur=size*.14;c.shadowOffsetY=size*.04}
  c.fillText(str,x,y);c.restore();
}
function band(c,top,open){
  if(top>=1080)return;
  c.save();c.shadowColor='rgba(11,51,39,.45)';c.shadowBlur=60;c.shadowOffsetY=-20;c.fillStyle=PINK;c.fillRect(-80,top,2080,1180-top);c.restore();
  const g=c.createRadialGradient(960,top,0,960,top,1500);g.addColorStop(0,'#FBC0D8');g.addColorStop(.55,PINK);g.addColorStop(1,'#EE93B9');
  c.save();c.globalAlpha=1-open;c.fillStyle=g;c.fillRect(0,top,1920,1080-top);grain(c,0,top,1920,1080-top);c.restore();
}
// ---- strand shapes, all 180 points so any one can turn into any other ----
function bigPath(t,T,dy){
  const wave=26*(1-prog(t,T-.05,T)),sag=3+19*out(prog(t,T+HOLD+.01,T+HOLD+.13));
  return resample(Array.from({length:90},(_,i)=>{const u=i/89,x=lerp(-90,2010,u);
    const rope=u>.8?-190*Math.pow((u-.8)/.2,2):u<.07?70*Math.pow((.07-u)/.07,2):0;
    return [x,762+dy+rope+sag*Math.sin(Math.PI*u)+wave*Math.sin(u*19-t*55)*Math.sin(Math.PI*u)]}));
}
const rowPath=k=>{const {x,w}=K.row[k];return resample([[x-74,1120],[x-52,1040],[x-20,1017],[x+w*.3,1015],[x+w*.65,1017],[x+w+24,1010]])};
const tautPath=(k,slack)=>resample(Array.from({length:30},(_,i)=>{const u=i/29;return [lerp(-60,1980,u),1040+k*8.5+slack*Math.sin(Math.PI*u*(2+k%2)+k)]}));
const conePath=k=>{const x=CONES[k];return resample(Array.from({length:40},(_,i)=>{const u=i/39; // u=0 at the cone
  return [x+(k-2)*60*u*u*u,lerp(102,935,u)]}))};
const blend=(a,b,p)=>a.map((q,i)=>[lerp(q[0],b[i][0],p),lerp(q[1],b[i][1],p)]);
function strands(c,t){
  STRIKES.forEach((T,k)=>{
    if(t<T-.1)return;
    let pts,w,opts={};
    // struck letters and their strand fall as one piece, then the strand goes to its place in the row
    const fall=Math.min(curtainTop(Math.max(t,T-RISE))-UP,460);
    if(t<T+.32){
      const m=inOut(prog(t,T+.11,T+.32));pts=blend(bigPath(t,T,t<T-.1?0:fall),rowPath(k),m);w=lerp(29,12,inOut(prog(t,T+HOLD,T+.32)));
      if(t<T)opts.from=1-out(prog(t,T-.1,T-.005));
    }else if(t<ADD){pts=rowPath(k);w=12}
    else if(t<MACHINE-.18){const m=inOut(prog(t,ADD,ADD+.22));pts=blend(rowPath(k),tautPath(k,14*(1-prog(t,ADD,ADDED))),m);w=lerp(12,10,m)}
    else{const q=prog(t,MACHINE-.18,MACHINE),m=1+2.1*Math.pow(q-1,3)+1.1*Math.pow(q-1,2);pts=blend(tautPath(k,0).slice(),conePath(k),m);
      // the taut line runs left to right, the cone path top to bottom
      w=lerp(10,13,q);if(t>=MACHINE)opts.to=1-inOut(prog(t,MACHINE,MACHINE+.16));if(t>=MACHINE+.16)return}
    if(k===1){opts.shade='rgba(60,8,32,.52)'}
    if(k!==4)return strand(c,pts,w,K.tex[k],opts);
    // green is lit while it strikes and lies in the row, and darkens to the scarf's on its way up to the cone
    const dark=prog(t,MACHINE-.18,MACHINE);strand(c,pts,w,K.lit,opts);
    if(dark){c.save();c.globalAlpha=dark;strand(c,pts,w,K.tex[4],{...opts,shadow:false});c.restore()}
  });
}
// ---- the hand-off yarn: one line across the whole frame, never past the curtain's edge ----
function handoff(c,t){
  const path=yarnPath(t,shapes);if(!path)return;
  // the wipe after landing runs along it: left to right, or top to bottom when upright
  const p=wipe(t),up=Math.abs(path.at(-1)[1]-path[0][1])>2000,cut=lerp(-60,up?1000:1980,p);
  const left=p?path.filter(q=>q[up?1:0]>=cut):path;
  // close-set points, so the outside of a bend has no wedges in it
  const pts=resample(left,Math.ceil(left.reduce((n,q,i)=>i?n+Math.hypot(q[0]-left[i-1][0],q[1]-left[i-1][1]):0,0)/3)+2);
  c.save();c.beginPath();c.rect(0,0,1920,curtainTop(t));c.clip();
  strand(c,pts,40,K.yarn,{shade:'rgba(74,10,34,.88)',soft:5,drop:[.12,.34],pin:!p});
  c.restore();
}
export function draw(c,t){
  kit(c);c.clearRect(0,0,1920,1080);
  if(t<7.9)return;
  if(t>=7.9&&t<9){ // the ghost's five habits, filling the frame
    PHRASES.forEach(([a,b],k)=>{if(t<7.9+k*.06)return;c.font=F(1000,150);const s=Math.min(150,150*1700/c.measureText(`${a}: ${b}`).width);
      c.font=F(1000,s);const w=c.measureText(`${a}: ${b}`).width;const z=1+.14*(1-out(prog(t,7.9+k*.06,8.0+k*.06)));c.save();if(!k)c.globalAlpha=1-prog(t,8.7,8.85);c.translate(960,140+k*200);c.scale(z,z);text(c,`${a}: ${b}`,-w/2,50,1000,s,CREAM);c.restore()});
  }
  let top=curtainTop(t),open=0;
  if(t>=MACHINE-RISE){open=prog(t,MACHINE-RISE,MACHINE)}
  if(t<8.7){}else if(t<MACHINE){
    band(c,top,open);
    // the phrase rides the curtain: the one coming up, or the one just struck going down
    STRIKES.forEach((T,k)=>{
      if(t<T-RISE-1e-6||t>=T+.3)return;
      const [cat,h]=PHRASES[k],dy=curtainTop(Math.min(t,T))-UP,fall=curtainTop(t)-UP,col=INK;
      c.save();c.beginPath();c.rect(0,top,1920,Math.max(0,(k?952:1080)-top));c.clip();
      if(t<T+DROP){const d=t<T?dy:fall;text(c,h,112,842+d,1000,K.habit[k],col)}
      if(t<T)text(c,cat,120,590+dy,850,66,col);
      c.restore();
    });
    STRIKES.forEach((T,k)=>{
      if(t<T)return;const m=inOut(prog(t,T+HOLD,T+.34)),mx=out(prog(t,T+HOLD,T+.27)),gone=inOut(prog(t,ADD,ADD+.14));
      text(c,PHRASES[k][0],lerp(120,K.row[k].x,mx),Math.max(lerp(590,1026,m),curtainTop(t)+62)+gone*140,850,lerp(66,64,m),INK);
    });
  }else{
    // the pink opens downwards from under the cones; the added line's strip stays, then slides out
    const edge=lerp(150,BAND,inOut(prog(t,MACHINE,MACHINE+.3)));
    if(t<MACHINE+.3){c.fillStyle=PINK;c.fillRect(0,edge,1920,1080-edge)}
    const away=inOut(prog(t,16.1,16.38));if(away<1&&t>=MACHINE+.3){c.fillStyle=PINK;c.fillRect(0,BAND+away*140,1920,1080-BAND)}
  }
  if(t>=ADD&&t<16.38){
    const away=inOut(prog(t,16.1,16.38))*140,n=Math.round(ADDLINE.length*prog(t,ADD,ADDED));
    c.font=F(850,64);const w=c.measureText(ADDLINE).width;
    text(c,ADDLINE.slice(0,n),960-w/2,1012+away,850,64,INK);
    if(n<ADDLINE.length){c.fillStyle=WOOL[0];c.fillRect(960-w/2+c.measureText(ADDLINE.slice(0,n)).width+6,960,7,62)}
  }
  strands(c,t);
  handoff(c,t);
}
