// Flashes, roughly WCAG 2.3.1: a flash is a pair of opposing changes in relative luminance of 0.1 or more, darker side under 0.8, over a quarter or more of the frame.
import fs from 'node:fs';const b=fs.readFileSync(process.argv[2]),W=+process.argv[3]||192,H=+process.argv[4]||108,N=W*H,F=b.length/N;
const L=v=>{const c=Math.max(0,Math.min(1,(v-16)/219));return c<=.04045?c/12.92:((c+.055)/1.055)**2.4};
const ref=Float32Array.from({length:N},(_,i)=>L(b[i])),dir=new Int8Array(N),ext=Float32Array.from(ref),changes=[];
for(let f=1;f<F;f++){let up=0,dn=0;for(let i=0;i<N;i++){const v=L(b[f*N+i]);
  if(dir[i]>=0&&v>ext[i]){ext[i]=v;dir[i]=1}else if(dir[i]<=0&&v<ext[i]){ext[i]=v;dir[i]=-1}
  if(v-ref[i]>=.1&&Math.min(v,ref[i])<.8){up++;ref[i]=v}else if(ref[i]-v>=.1&&Math.min(v,ref[i])<.8){dn++;ref[i]=v}
  else if(Math.abs(v-ref[i])>0&&((v>ref[i])!==(dir[i]>0))){ }}
  if(up>N/4)changes.push([f,1]);if(dn>N/4)changes.push([f,-1])}
let last=0,pairs=[],open=null;for(const [f,d] of changes){if(open&&d!==open[1]){pairs.push(f);open=null}else open=[f,d]}
let worst=0,at=0;for(const p of pairs){const n=pairs.filter(q=>q>=p&&q<p+60).length;if(n>worst){worst=n;at=p}}
const mean=f=>{let s=0;for(let i=0;i<N;i++)s+=L(b[f*N+i]);return +(s/N).toFixed(3)};
console.log('frames',F,'flashes',pairs.map(f=>(f/60).toFixed(2)).join(' '),'| most in any second',worst,'at',(at/60).toFixed(2));
console.log('mean luminance at the eight landings (frame before -> 0.1 s after):',[1.85,2.4,2.675,2.95,3.225,3.5,3.775,4.05].map(t=>mean(Math.round(t*60)-13)+'->'+mean(Math.round(t*60)+6)).join('  '));
