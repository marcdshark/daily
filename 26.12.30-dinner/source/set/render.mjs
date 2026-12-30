// node render.mjs            all 855 frames, preview.mp4, read-back check, contrast, contact sheet
// node render.mjs 0 165 480  only those frames, into out/spot/
import {chromium} from 'playwright';import http from 'http';import fs from 'fs';import path from 'path';import {execFileSync as run} from 'child_process';
import {readTable} from './map.mjs';
import {contrast} from './measure.mjs';
import {check} from './check.mjs';
const here=path.dirname(new URL(import.meta.url).pathname),root=path.resolve(here,'..'),out=path.join(here,'out'),dir=path.join(out,'frames');
const read=p=>fs.readFileSync(path.join(here,p),'utf8');
readTable(read('../eating/eating_by_10min.csv'),JSON.parse(read('node_modules/world-atlas/countries-50m.json')).objects.countries.geometries.map(g=>g.id));
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png'};
const server=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':types[path.extname(p)]||'text/plain'});r.end(d)})}).listen(0,'127.0.0.1');
await new Promise(r=>server.on('listening',r));
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu']});
const page=await browser.newPage({viewport:{width:1080,height:1350}});
let broke=false;page.on('pageerror',e=>{broke=true;console.log('ERR',e.message)});
await page.goto(`http://127.0.0.1:${server.address().port}/set/index.html`);
await page.waitForFunction(()=>window.ready,null,{timeout:90000});
const name=f=>String(f).padStart(4,'0')+'.png';
const shoot=async(f,to,opt)=>{const s=await page.evaluate(([f,o])=>frame(f,o),[f,opt||{}]);await page.screenshot({path:path.join(to,name(f))});return s};
const ff=(...a)=>run('ffmpeg',['-nostdin','-loglevel','error','-y',...a]);
const post=process.argv[2]==='post';   // checks and sheet again, from the preview already made
const spot=post?[]:process.argv.slice(2).map(Number);
if(spot.length){fs.mkdirSync(`${out}/spot`,{recursive:true});for(const f of spot)console.log(f,JSON.stringify({...await shoot(f,`${out}/spot`),light:undefined}))}
else{
  let strings,differ=0;
  if(post){strings=JSON.parse(fs.readFileSync(`${out}/strings.json`,'utf8'));fs.rmSync(`${out}/sheet`,{recursive:true,force:true})}else{
  fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  strings=[];for(let f=0;f<855;f++)strings.push(await shoot(f,dir));
  fs.writeFileSync(`${out}/strings.json`,JSON.stringify(strings));
  ff('-framerate','30','-i',`${dir}/%04d.png`,'-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-profile:v','high','-crf','17','-preset','slow','-r','30',
     '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',`${out}/preview.mp4`);
  // frame(f) is pure: 40 frames drawn again, out of order, must match to the byte
  fs.mkdirSync(`${out}/again`);
  for(let i=0;i<40;i++){const f=(i*389+17)%855;await shoot(f,`${out}/again`);if(!fs.readFileSync(path.join(dir,name(f))).equals(fs.readFileSync(path.join(out,'again',name(f)))))differ++}
  fs.rmSync(`${out}/again`,{recursive:true});console.log('redrawn frames differing:',differ,'of 40');
  }
  // contrast on the encoded 17:00 frame at phone width, and the contact sheet, both from preview.mp4
  const grab=(f,to,w)=>ff('-i',`${out}/preview.mp4`,'-vf',`select=eq(n\\,${f}),scale=${w}:-2:flags=lanczos:in_color_matrix=bt709`,'-frames:v','1',to);
  grab(450,`${out}/1700-phone.png`,390);
  await page.evaluate(()=>frame(450));
  const measured=[];for(const c of ['ES','FR','IT'])measured.push(await contrast(page,'out/1700-phone.png',c));
  fs.writeFileSync(`${out}/contrast.json`,JSON.stringify(measured));for(const m of measured)console.log('17:00 slab against wood',m.code,m.median,'worst',m.againstLightestTenthOfWood);
  const rows=[['holds',[0,142,270,382,450,682,800]],['third',[142,530,583,627]],['title',[59,66,72,77,82,90]],['loop',[840,854,0,15]]];
  fs.mkdirSync(`${out}/sheet`);
  for(const[row,list]of rows){list.forEach((f,i)=>grab(f,`${out}/sheet/${row}-${i}.png`,390));
    ff(...list.flatMap((_,i)=>['-i',`${out}/sheet/${row}-${i}.png`]),'-filter_complex',`hstack=inputs=${list.length},pad=2730:ih+12:0:0:white`,'-frames:v','1',`${out}/sheet/row-${row}.png`)}
  ff(...rows.flatMap(([r])=>['-i',`${out}/sheet/row-${r}.png`]),'-filter_complex',`vstack=inputs=${rows.length}`,'-frames:v','1',`${out}/sheet.png`);
  // frames round "Dinner" (in and out) and round Italy, and the knife's travel
  const strip=(list,crop,cols,file)=>ff(...list.flatMap(f=>['-i',path.join(dir,name(f))]),'-filter_complex',list.map((_,i)=>`[${i}]crop=${crop}[c${i}]`).join(';')+';'+list.map((_,i)=>`[c${i}]`).join('')+`xstack=inputs=${list.length}:layout=`+list.map((_,i)=>{const[w,h]=crop.split(':');return `${(i%cols)*w}_${Math.floor(i/cols)*h}`}).join('|')+':fill=white','-frames:v','1',`${out}/${file}`);
  const seq=(a,b,n=1)=>Array.from({length:Math.floor((b-a)/n)+1},(_,i)=>a+i*n);
  strip([...seq(404,414),404,...seq(479,489),479],'320:300:760:310',12,'dinner.png');
  strip([605,609,615,627,645,649],'600:420:0:900',3,'italy.png');
  const moves=[[60,120],[165,240],[300,375],[480,660],[705,750]].map(([a,b])=>{let top=0;for(let f=a;f<b;f++){const d=((strings[f+1].knife-strings[f].knife)%360+360)%360;top=Math.max(top,Math.min(d,360-d))}return `${a}-${b}: ${top.toFixed(2)}`});
  console.log('knife, peak degrees per frame:',moves.join('  '));
  const bad=check(strings,read('../eating/eating_by_10min.csv'));
  console.log(bad.length?`READ-BACK FAILED (${bad.length})\n`+bad.slice(0,20).join('\n'):'read-back passed on all 855 frames');
  if(bad.length||differ)broke=true;
}
await browser.close();server.close();
if(broke)process.exit(1);
