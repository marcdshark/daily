// The running average of the hundred first screens, ungraded: avg-k.jpg is the exact mean of the first k in the order they are folded in.
import {execFileSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const V=path.resolve(new URL('..',import.meta.url).pathname),P=V+'/../hundred',W=1600,H=900;
// the first eight have visibly different layouts; order cannot change the last average
export const FIRST=[45,5,23,3,62,37,13,89];
export const ORDER=[...FIRST,...Array.from({length:100},(_,i)=>i+1).filter(i=>!FIRST.includes(i))];
fs.mkdirSync(V+'/public/avg',{recursive:true});fs.mkdirSync(V+'/public/tiles',{recursive:true});
const sum=new Float64Array(W*H*3),out=Buffer.alloc(W*H*3);
const png=(buf,file,extra=[])=>execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',`${W}x${H}`,'-i','-',...extra,file],{input:buf});
ORDER.forEach((n,k)=>{
  const raw=execFileSync('ffmpeg',['-nostdin','-loglevel','error','-i',`${P}/${n}.png`,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:1e8});
  for(let i=0;i<sum.length;i++){sum[i]+=raw[i];out[i]=Math.round(sum[i]/(k+1))}
  png(out,`${V}/public/avg/${String(k+1).padStart(3,'0')}.jpg`,['-q:v','2']);
  if(k==99)png(out,`${V}/public/avg/final.png`);
});
// the opening page and the eight same-title pages land large and stay lossless; the rest are small tiles
for(let n=1;n<=100;n++)if([45,31,41,48,51,70,77,84,94].includes(n))fs.copyFileSync(`${P}/${n}.png`,`${V}/public/tiles/${n}.png`);
  else execFileSync('ffmpeg',['-nostdin','-loglevel','error','-y','-i',`${P}/${n}.png`,'-vf','scale=480:270:flags=lanczos','-q:v','2',`${V}/public/tiles/${n}.jpg`]);
fs.copyFileSync(V+'/public/avg/final.png',V+'/public/ghost.png');
fs.writeFileSync(V+'/src/order.json',JSON.stringify(ORDER));
console.log('averaged',ORDER.length,new Set(ORDER).size);
