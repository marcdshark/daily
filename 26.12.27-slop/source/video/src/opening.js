// Shots 1 to 3: the prompt, the hundred, the ghost. One 2D world whose zoom is one number, so the opening page is a tile of the wall.
import {LANDINGS,EIGHT,FLIERS,count,prog,lerp,inOut,out,clamp,FPS} from './timeline.mjs';
import {bake,strand,resample} from './wool.js';
import ORDER from './order.json';
const INK='#0B3327',CREAM='#FFF9EF',NAVY='#0b1626';
const F=(w,s)=>`${w} ${s}px SFR`;
const pad=(i,n=4)=>String(i).padStart(n,'0');
const TW=164,TH=92.25,X0=140,Y0=18;
const home=n=>[X0+((n-1)%10)*TW,Y0+Math.floor((n-1)/10)*TH];
const FOCUS=[X0+4.5*TW,Y0+4.5*TH],Z0=1652/TW;
const rnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;
// ---- what each moment needs loaded ----
const averaged=t=>{ // how many sheets are in the average at t
  if(t<6.4)return 0;if(t<7.1)return 1+Math.min(6,Math.floor((t-6.4+1e-6)/.1));return Math.round(lerp(7,100,prog(t,7.1,7.33)))};
export function needs(t){
  const list=[];
  if(t<2.2)list.push(`open45/${pad(Math.min(129,Math.round(t*FPS)))}.jpg`);
  if(t<6.5)list.push('tiles/45.png');
  if(t>=1.6&&t<6.5){for(const n of [45,...EIGHT])list.push(`tiles/${n}.png`);for(const f of FLIERS)list.push(`tiles/${f.n}.jpg`)}
  const k=averaged(t);
  if(k){list.push(`avg/${pad(k,3)}.jpg`,`tiles/${ORDER[k-1]}.${ORDER[k-1]===45||EIGHT.includes(ORDER[k-1])?'png':'jpg'}`);if(k>1)list.push(`avg/${pad(k-1,3)}.jpg`)}
  if(t>=7.3)list.push('ghost.png');
  return list;
}
// ---- camera ----
function zoom(t){
  if(t<1.85)return Z0;
  if(t<4.05)return Z0*Math.pow(8.3/Z0,prog(t,1.85,4.05));
  if(t<5.2)return Math.pow(8.3,1-out(prog(t,4.05,5.2)));
  return 1-.012*prog(t,5.2,6);
}
const view=t=>{const Z=zoom(t),u=Math.log(Math.max(1,Z))/Math.log(Z0),S=[lerp(FOCUS[0],960,u),lerp(FOCUS[1],482.5,u)];
  return {Z,pt:([x,y])=>[S[0]+(x-FOCUS[0])*Z,S[1]+(y-FOCUS[1])*Z]}};
// ---- helpers ----
let K;
function kit(){
  if(K)return K;
  const noise=document.createElement('canvas');noise.width=noise.height=512;const n=noise.getContext('2d'),d=n.createImageData(512,512),R=rnd(3);
  for(let i=0;i<d.data.length;i+=4){d.data[i]=d.data[i+1]=d.data[i+2]=R()*255;d.data[i+3]=255}n.putImageData(d,0,0);
  const small=document.createElement('canvas');small.width=96;small.height=54;
  return K={noise,small,red:bake(['#E4301B'])};
}
const grain=(c,a=.06)=>{c.save();c.globalAlpha=a;c.globalCompositeOperation='overlay';c.fillStyle=c.createPattern(K.noise,'repeat');c.fillRect(0,0,1920,1080);c.restore()};
function sheet(c,img,x,y,w,h,{r=14,shadow=.5,alpha=1,dim=0,blur=0}={}){
  if(x>1920||y>1080||x+w<0||y+h<0||alpha<=0)return;
  c.save();c.globalAlpha=alpha;if(blur>.3)c.filter=`blur(${blur}px)`;
  c.beginPath();c.roundRect(x,y,w,h,Math.min(r,w*.05));
  if(shadow){c.save();c.shadowColor=`rgba(3,8,20,${shadow})`;c.shadowBlur=w*.05;c.shadowOffsetY=w*.025;c.fillStyle=NAVY;c.fill();c.restore()}
  c.clip();c.drawImage(img,x,y,w,h);if(dim){c.fillStyle=`rgba(8,14,32,${dim})`;c.fillRect(x,y,w,h)}c.restore();
}
function ambient(c,img){
  const s=K.small.getContext('2d');s.filter='blur(3px) brightness(.36) saturate(1.1)';s.drawImage(img,-4,-3,104,60);
  c.drawImage(K.small,-160,-90,2240,1260);
}
// a line of type with digits all one width, so the count does not jitter
function line(c,str,x,y,size,{colour=CREAM,align='left',weight=700,shadow=true}={}){
  c.save();c.font=F(weight,size);c.fillStyle=colour;c.textBaseline='alphabetic';
  if(shadow){c.shadowColor='rgba(6,14,36,.8)';c.shadowBlur=size*.08;c.shadowOffsetY=size*.035}
  const dw=c.measureText('0').width,parts=str.match(/\d|\D+/g)||[],wid=p=>/^\d$/.test(p)?dw:c.measureText(p).width,w=parts.reduce((s,p)=>s+wid(p),0);
  let px=align==='centre'?x-w/2:x;for(const p of parts){c.fillText(p,px+(/^\d$/.test(p)?(dw-c.measureText(p).width)/2:0),y);px+=wid(p)}
  c.restore();return w;
}
const width=(c,str,size,weight=700)=>{c.save();c.font=F(weight,size);const w=c.measureText(str).width;c.restore();return w};
// ---- shot 1: the strand that types ----
// the part nearest the lens: one solid strand, thicker and softer the higher it goes, two blurs cross-faded by adding
let work;
function near(c,pts){
  work=work||[0,1,2].map(()=>{const v=document.createElement('canvas');v.width=1920;v.height=1080;return v});
  const [src,sum,part]=work,[s,m,q]=work.map(v=>v.getContext('2d'));
  s.clearRect(0,0,1920,1080);strand(s,pts,f=>lerp(62,34,clamp(f/.3)),K.red,{to:.31,shadow:false});
  m.clearRect(0,0,1920,1080);
  const half=(blur,a0,a1)=>{q.clearRect(0,0,1920,1080);q.globalCompositeOperation='source-over';q.filter=`blur(${blur}px)`;q.drawImage(src,0,0);q.filter='none';
    const g=q.createLinearGradient(0,20,0,230);g.addColorStop(0,`rgba(0,0,0,${a0})`);g.addColorStop(1,`rgba(0,0,0,${a1})`);q.globalCompositeOperation='destination-in';q.fillStyle=g;q.fillRect(0,0,1920,1080);
    m.globalCompositeOperation='lighter';m.drawImage(part,0,0)};
  half(9,1,0);half(2.5,0,1);c.drawImage(sum,0,0);
}
function cursor(c,t,right,top,bot,ease){
  const sway=10*Math.sin(t*4.2),lift=1-inOut(prog(t,1.74,1.95)); // yanked up out of frame as page two slams down
  const up=(1-lift)*-1150,cx=right+34,mid=(top+bot)/2,in_=-105*ease;
  const P=[[1235,-190],[1330,-40],[1452+sway,120],[1640+sway,235],[1742+sway,330],[1720+sway,452],[1598+sway,470],[1548+sway,372],[1640+sway,262],[1792,300],[1838,470],[1770,640],[cx+lerp(26,-8,ease),750],[cx,top+6],[cx,mid],[cx,bot]];
  P.slice(0,12).forEach(p=>p[0]+=in_);
  const spline=[];for(let i=0;i<P.length-1;i++){const a=P[Math.max(0,i-1)],b=P[i],d=P[i+1],e=P[Math.min(P.length-1,i+2)];
    const f=(p,q,r,s,u)=>.5*(2*q+(r-p)*u+(2*p-5*q+4*r-s)*u*u+(3*q-p-3*r+s)*u*u*u);
    for(let k=0;k<20;k++)spline.push([f(a[0],b[0],d[0],e[0],k/20),f(a[1],b[1],d[1],e[1],k/20)+up])}
  const pts=resample(spline,420);
  strand(c,pts,34,K.red,{from:.27,shade:'rgba(7,16,38,.55)',soft:14,drop:[.5,.9]});
  // the frayed end
  const [ex,ey]=pts[pts.length-1],R=rnd(21);c.save();c.lineCap='round';
  for(let i=0;i<46;i++){const x=ex-15+30*R(),l=14+22*R();c.strokeStyle=['#FF5A43','#E4301B','#A01C10'][i%3];c.lineWidth=1+1.4*R();c.beginPath();c.moveTo(x,ey-4);c.quadraticCurveTo(x+(x-ex)*.2,ey+l*.5,x+(x-ex)*.7+6*R()-3,ey+l);c.stroke()}
  c.restore();
  near(c,pts);
}
const TYPED='Make a beautiful website.';
// where the typed line stands once the camera is out: the strand leaves from there
function typedEnd(c){const size=Math.min(150,150*(1729-84)/(width(c,TYPED,150)-.022*150*TYPED.length));
  c.save();c.font=F(700,size);c.letterSpacing=`${-.022*size}px`;const right=84+c.measureText(TYPED).width;c.restore();return {size,right}}
function prompt(c,t){
  const n=16+Math.floor(clamp((t-.12)/.09,0,9)),str=TYPED.slice(0,n),m=inOut(prog(t,.06,.8)),x=lerp(96,84,m),y=lerp(985,1010,m);
  // the camera is out ahead of the letters: the line and its cursor never pass x 1729
  const size=Math.min(lerp(206,150,m),150*(1729-x)/(width(c,str,150)-.022*150*str.length));
  c.save();c.font=F(700,size);c.letterSpacing=`${-.022*size}px`;
  const g=c.createLinearGradient(0,y-size*.75,0,y-size*.3);g.addColorStop(0,'#FFE9BE');g.addColorStop(1,CREAM);
  c.fillStyle=g;c.shadowColor='rgba(4,12,28,.5)';c.shadowBlur=7;c.shadowOffsetY=5;c.fillText(str,x,y);
  const right=x+c.measureText(str).width;c.restore();
  if(t<1.96){const hop=14*Math.max(0,Math.sin(Math.PI*((t-.12)/.09%1)))*(t>.12&&t<.93?1:0);cursor(c,t,right,y-size*.72-hop,y+size*.08-hop,m)}
}
// ---- shot 2 ----
function hundred(c,t,img){
  const {Z,pt}=view(t),tile=n=>img[`tiles/${n}.${n===45||EIGHT.includes(n)?'png':'jpg'}`];
  const rect=n=>{const [x,y]=pt(home(n));return [x,y,TW*Z,TH*Z]};
  const r45=rect(45),r=Math.min(14,r45[2]*.05);
  ambient(c,tile(45));
  // the opening page: live until it is covered, then its first screen again
  const live=t<2.2?img[`open45/${pad(Math.min(129,Math.round(t*FPS)))}.jpg`]:null;
  if(t<1.85){const s=1+.012*t/1.85,[x,y,w,h]=r45;c.save();c.shadowColor='rgba(255,205,130,.3)';c.shadowBlur=140;c.fillStyle=NAVY;c.beginPath();c.roundRect(x+2,y+2,w-4,h-4,14);c.fill();c.restore();
    sheet(c,live,x-w*(s-1)/2,y-h*(s-1)/2,w*s,h*s,{r:14})}
  else sheet(c,live||tile(45),...r45,{r:14});
  // the eight "Dusk, by degrees" land on that exact spot, each pushing the stack back
  const landed=LANDINGS.filter(a=>t>=a).length;
  EIGHT.forEach((n,i)=>{
    const at=LANDINGS[i];if(t<at-.2)return;
    const go=inOut(prog(t,4.1+i*.05,4.6+i*.06)),[hx,hy,w,h]=rect(n),[sx,sy,sw,sh]=r45;
    const depth=Math.max(0,landed-1-i)*(1-go);
    const draw=(tt,alpha)=>{
      const p=prog(tt,at-.2,at),age=tt-at;
      const fall=p<1?1+.2*Math.pow(1-p,2):1+.022*Math.exp(-age*14)*Math.sin(age*38); // in from the lens, a small bounce
      const s=fall*Math.pow(.965,depth),ww=lerp(sw*s,w,go),hh=ww*TH/TW;
      const x=lerp(sx+sw/2,hx+w/2,go)-ww/2,y=lerp(sy+sh/2-depth*17-(p<1?70*(1-p):0),hy+h/2,go)-hh/2;
      sheet(c,tile(n),x,y,ww,hh,{r:14,alpha,dim:Math.min(.35,depth*.07),blur:go?0:Math.min(5,depth*1.1),shadow:alpha<1?0:.55});
    };
    if(t<at){for(let g=3;g>0;g--)draw(t-g*.014,.22);draw(t,1)}else draw(t,1);
  });
  // the other ninety-one fly from the lens to their own tiles
  const R=rnd(9);
  FLIERS.forEach(({n,at},i)=>{
    const jx=R(),jy=R();if(t<at-.26)return;
    const [hx,hy,w,h]=rect(n),draw=(tt,alpha)=>{
      const p=out(prog(tt,at-.26,at)),ww=w+Math.max(0,Math.min(2.6*w,520)-w)*(1-p),hh=ww*TH/TW;
      sheet(c,tile(n),lerp(260+jx*1400,hx+w/2,p)-ww/2,lerp(130+jy*700,hy+h/2,p)-hh/2,ww,hh,{r:14,alpha,shadow:alpha<1?0:.4});
    };
    if(t<at){draw(t-.024,.16);draw(t-.012,.28);draw(t,1)}else draw(t,1);
  });
}
// the biggest hit so far: the last page lands at 5.2
const shake=t=>t<5.2||t>5.55?[0,0]:[9*Math.exp(-(t-5.2)*13)*Math.sin((t-5.2)*75),14*Math.exp(-(t-5.2)*13)*Math.cos((t-5.2)*68)];
// ---- shot 3 ----
const STACK=[360,190,1200,675];
function fold(c,t,img){
  const tile=n=>img[`tiles/${n}.${n===45||EIGHT.includes(n)?'png':'jpg'}`];
  const {pt}=view(6);ambient(c,tile(45));
  // the wall bends like cloth, then squares into one deck; the last sheet of ORDER lies lowest
  for(let i=99;i>=0;i--){
    const n=ORDER[i],col=(n-1)%10,row=Math.floor((n-1)/10),[x,y]=pt(home(n)),Z=view(6).Z;
    const p=inOut(prog(t,6+.012*Math.abs(col-4.5),6.3+.022*Math.abs(row-4.5))),bend=Math.sin(Math.PI*p),z=bend*Math.sin(Math.PI*(col+.5)/10)*.34;
    const w0=TW*Z,h0=TH*Z,off=Math.min(i,24)*1.6;
    let cx=lerp(x+w0/2,STACK[0]+STACK[2]/2+off*.5,p),cy=lerp(y+h0/2,STACK[1]+STACK[3]/2+off,p)-bend*90*Math.sin(Math.PI*(col+.5)/10);
    const s=1+z,w=lerp(w0,STACK[2],p)*s,h=lerp(h0,STACK[3],p)*s;cx=960+(cx-960)*s;cy=540+(cy-540)*s;
    c.save();c.translate(cx,cy);c.transform(1,bend*.13*Math.cos(Math.PI*(col+.5)/10),0,1,0,0);
    sheet(c,tile(n),-w/2,-h/2,w,h,{r:14,shadow:p>.05&&i<30?.35:0});c.restore();
  }
}
// the finished ghost pushes in slowly and is still moving at 9.0
function finished(c,t,img){const s=lerp(1,1.04,prog(t,7.35,9)),w=1939.2*s,h=w*9/16;c.drawImage(img['ghost.png'],960-w/2,540-h/2,w,h)}
function ghost(c,t,img){
  const k=averaged(t),push=inOut(prog(t,6.4,7.35));
  const w=lerp(STACK[2],1939.2,push),h=w*9/16,x=960-w/2,y=lerp(STACK[1]+STACK[3]/2,540,push)-h/2;
  if(t>=7.35){finished(c,t,img);return}
  ambient(c,img[`avg/${pad(k,3)}.jpg`]);
  for(let j=Math.min(9,100-k);j>0;j--){c.save();c.fillStyle=`rgba(190,200,225,${.5-j*.04})`;c.beginPath();c.roundRect(x+j*5,y+j*9,w,h,14);c.fill();c.restore()}
  sheet(c,img[`avg/${pad(k,3)}.jpg`],x,y,w,h,{r:14*(1-push),shadow:.6});
  if(t<7.1){ // the first seven arrive one at a time, sharp, and sink into the average
    const age=((t-6.4+1e-6)%.1)/.1,n=ORDER[k-1];
    const drop=out(clamp(age/.34)),s=1+.12*(1-drop);
    sheet(c,img[`tiles/${n}.${n===45||EIGHT.includes(n)?'png':'jpg'}`]||img[`avg/${pad(k,3)}.jpg`],960-w*s/2,y+h/2-h*s/2-40*(1-drop),w*s,h*s,{r:14,alpha:k<7||age<.8?1:1-prog(age,.8,1),shadow:.4});
  }
}
export function drawOpening(c,t,img){
  kit();c.clearRect(0,0,1920,1080);c.fillStyle=NAVY;c.fillRect(0,0,1920,1080);
  if(t<6){
    c.save();c.translate(...shake(t));hundred(c,t,img);c.restore();
    if(t<1.85){grain(c);prompt(c,t)}
    else{ // the same request, asked again
      const str=`${TYPED} ×${count(t)}`,m=inOut(prog(t,4.05,4.9)),a=inOut(prog(t,1.85,2.1));
      const big=Math.min(lerp(160,126,a),lerp(160,126,a)*1728/width(c,str,lerp(160,126,a)));
      const size=lerp(big,88,m),w=width(c,str,size),x=lerp(84,960-w/2,m),y=lerp(1010,1041,m);
      const shade=c.createLinearGradient(0,850,0,1080);shade.addColorStop(0,'rgba(8,16,38,0)');shade.addColorStop(.7,'rgba(8,16,38,.78)');
      c.save();c.globalAlpha=1-m;c.fillStyle=shade;c.fillRect(0,850,1920,230);c.restore();
      line(c,str,x,y,size);
      grain(c,.04);
      if(t<1.96){const e=typedEnd(c);cursor(c,t,e.right,1010-e.size*.72,1010+e.size*.08,1)}
    }
  }else{
    if(t<6.4)fold(c,t,img);else if(t<7.9)ghost(c,t,img);
    else finished(c,t,img);
    grain(c);
    // the count runs down to one
    const left=t<6.4?100:Math.max(1,101-averaged(t));
    const gone=prog(t,7.9,8.05);c.save();c.globalAlpha=1-gone;c.translate(0,40*gone*gone);
    if(t<8.05)line(c,left===1?'1 site':`${left} sites`,960,1041,88,{align:'centre'});
    if(t>=7.2&&t<8.05){const s=1+.08*(1-out(prog(t,7.2,7.35)));line(c,'all 100, averaged',960,560,136*s,{align:'centre',weight:850})}
    c.restore();
  }
}
