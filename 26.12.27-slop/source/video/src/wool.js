// Wool, baked once per colour as a straight strip (the art director's plies and halo), then bent along any path.
const rnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mix=(a,b,p)=>'rgb('+a.map((v,i)=>v+(b[i]-v)*p|0)+')';
// dark, mid, light. White is shaded in warm pink-grey, never neutral grey.
const ramp=h=>h==='green-lit'?[rgb('#0F6B4C'),rgb('#23895F'),rgb('#2FA577')]:h==='#FCF5F2'?[rgb('#8F5C6E'),rgb('#FCF5F2'),rgb('#FFFFFF')]:[rgb(h).map(v=>v*.48),rgb(h),rgb(h).map(v=>v+(255-v)*.3)];
export const TEX={W:56,H:112,L:9600};
export function bake(colours){
  const {W:w,H,L}=TEX,R=rnd(11),cv=document.createElement('canvas');cv.width=L;cv.height=H;const c=cv.getContext('2d');c.lineCap='round';
  const ramps=colours.map(ramp),at=i=>ramps[0];
  const col=(i,k)=>{const [d,m,l]=at(i);return k<.55?mix(d,m,k/.55):mix(m,l,(k-.55)/.45)},y0=H/2;
  for(let i=0;i<L;i+=2){c.fillStyle=col(i,.12);c.beginPath();c.arc(i,y0,w*.44,0,7);c.fill()}
  for(let i=0;i<L;i+=1.3)for(let y=0;y<3;y++)for(let f=0;f<5;f++){const ph=i/(w*.62)+y*2.0944+(f-2)*.19,z=Math.cos(ph);if(z<-.1)continue;
    const o=Math.sin(ph)*w*.46*(1+(R()-.5)*.08),k=Math.max(0,Math.min(1,.45+.42*z-.2*Math.sin(ph)-Math.abs(f-2)*.08+(R()-.5)*.16)),da=Math.cos(ph)*.72;
    c.strokeStyle=col(i,k);c.lineWidth=w*.055;c.beginPath();c.moveTo(i,y0+o);c.lineTo(i+Math.cos(da)*w*.13,y0+o+Math.sin(da)*w*.13);c.stroke()}
  for(let i=0;i<L;i+=.7){const s=R()<.5?-1:1,o=w*.4,l=w*(.08+.2*R()+(R()<.02?.3:0)),b=(R()*2-1)*l,[,m]=at(i);
    c.lineWidth=1.3;c.strokeStyle=`rgba(${m},${.2+.35*R()})`;c.beginPath();c.moveTo(i,y0+s*o);c.quadraticCurveTo(i,y0+s*(o+l*.7),i+b,y0+s*(o+l));c.stroke()}
  return cv;
}
// The hand-off yarn: straight red and white blocks across it, each as long as the yarn is thick, fibres along it.
export function bakeBlocks(){
  const {W:w,H,L}=TEX,R=rnd(5),cv=document.createElement('canvas');cv.width=L;cv.height=H;const c=cv.getContext('2d'),y0=H/2;
  const red=i=>Math.floor(i/w)%2===0,base=i=>red(i)?'#E4301B':'#FCF5F2';
  for(let i=0;i<L;i+=w){c.fillStyle=base(i);c.fillRect(i,y0-w*.47,w,w*.94)}
  const g=c.createLinearGradient(0,y0-w*.5,0,y0+w*.5);
  [[0,'rgba(90,10,30,.18)'],[.28,'rgba(255,255,255,.16)'],[.6,'rgba(90,10,30,0)'],[1,'rgba(90,10,30,.42)']].forEach(a=>g.addColorStop(...a));
  c.globalCompositeOperation='source-atop';c.fillStyle=g;c.fillRect(0,0,L,H);c.globalCompositeOperation='source-over';
  c.lineCap='round';c.lineWidth=1.4;
  for(let n=0;n<L*2.2;n++){const x=R()*L,y=y0+(R()-.5)*w*.9,l=6+R()*14;c.strokeStyle=R()<.5?'rgba(255,240,235,.3)':'rgba(110,15,30,.22)';c.beginPath();c.moveTo(x,y);c.lineTo(x+l,y+(R()-.5)*3);c.stroke()}
  for(let i=0;i<L;i+=1.7){const s=R()<.5?-1:1,o=w*.44,l=w*(.04+.1*R()),b=(R()*2-1)*l*1.5;c.lineWidth=1.3;c.strokeStyle=red(i)?`rgba(228,48,27,${.3+.4*R()})`:`rgba(252,245,242,${.4+.5*R()})`;
    c.beginPath();c.moveTo(i,y0+s*o);c.quadraticCurveTo(i,y0+s*(o+l*.7),i+b,y0+s*(o+l));c.stroke()}
  return cv;
}
export const resample=(pts,n=180)=>{
  const d=[0];for(let i=1;i<pts.length;i++)d.push(d[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const L=d.at(-1),o=[];let j=1;
  for(let k=0;k<n;k++){const s=L*k/(n-1);while(j<pts.length-1&&d[j]<s)j++;const p=(s-d[j-1])/(d[j]-d[j-1]||1);
    o.push([pts[j-1][0]+(pts[j][0]-pts[j-1][0])*p,pts[j-1][1]+(pts[j][1]-pts[j-1][1])*p])}
  return o};
// Draw a strand: one soft shadow, then the strip in short slices along the path.
export function strand(c,pts,width,tex,{from=0,to=1,shadow=true,shade='rgba(8,24,20,.36)',soft=9,drop=[.4,.75],pin=false}={}){
  const a=Math.floor(from*(pts.length-1)),b=Math.ceil(to*(pts.length-1));if(b-a<1)return;const P=pts.slice(a,b+1);
  if(shadow){c.save();c.filter=`blur(${soft}px)`;c.strokeStyle=shade;c.lineWidth=width*.95;c.lineCap='round';c.lineJoin='round';
    c.beginPath();P.forEach((p,i)=>i?c.lineTo(p[0]+width*drop[0],p[1]+width*drop[1]):c.moveTo(p[0]+width*drop[0],p[1]+width*drop[1]));c.stroke();c.restore()}
  const wide=typeof width==='function',W=i=>wide?width(i/(pts.length-1)):width;let u=0;
  if(pin){let d=0;for(let i=1;i<=pts.length>>1;i++)d+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);u=TEX.L/2-d*TEX.W/W(0)}
  for(let i=0;i<pts.length-1;i++){const p=pts[i],q=pts[i+1],len=Math.hypot(q[0]-p[0],q[1]-p[1]),k=W(i)/TEX.W;
    if(i>=a&&i<b&&len>.01){c.save();c.translate(p[0],p[1]);c.rotate(Math.atan2(q[1]-p[1],q[0]-p[0]));
      c.drawImage(tex,u%(TEX.L-len/k-8),0,(len+1.2)/k,TEX.H,0,-TEX.H*k/2,len+1.2,TEX.H*k);c.restore()}
    u+=len/k}
}
