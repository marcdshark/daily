// capture.mjs <out.mp4>   Drives dist/index.html?video=1 by frame number (setT), 60 fps, ffmpeg encode.
import puppeteer from "puppeteer-core";
import { mkdirSync, rmSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const out = process.argv[2] || "../out.mp4", FPS = 60;
const dir = `${process.cwd()}/../frames`; rmSync(dir,{recursive:true,force:true}); mkdirSync(dir,{recursive:true});
const b = await puppeteer.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true,args:["--disable-gpu","--force-color-profile=srgb","--font-render-hinting=none","--disable-lcd-text"]});
const p = await b.newPage(); await p.setViewport({width:1080,height:1350,deviceScaleFactor:1});
await p.goto(`file://${process.cwd()}/../dist/index.html?video=1`); await p.evaluate(()=>document.fonts.ready);
const frames = await p.evaluate(()=>window.FRAMES);
// warm-up: draw a few frames and discard, so the first captured frame does not depend on a cold browser
for (const f of [0,120,300,500]) { await p.evaluate(f=>window.setT(f), f); await (await p.$("#wrap1")).screenshot(); }
const moving = f => [0,60,168,276].some(s => f>=s && f<=s+40) || f>=276;   // camera + fades move until the end of the last step's first 40 frames; later frames are static
let lastFile=null, lastSig=null, shots=0;
for (let f=0; f<frames; f++){
  const name = `${dir}/${String(f).padStart(5,"0")}.png`;
  const sig = await p.evaluate(f=>window.setT(f), f);   // setT returns a string of everything it set; same string = same picture
  if (sig!==lastSig || !lastFile){ await (await p.$("#wrap1")).screenshot({path:name}); lastFile=name; lastSig=sig; shots++; }
  else copyFileSync(lastFile, name);
}
await b.close();
execFileSync("ffmpeg",["-nostdin","-loglevel","error","-y","-framerate",String(FPS),"-i",`${dir}/%05d.png`,"-c:v","libx264","-profile:v","high","-qp","10","-bf","0","-g","600","-keyint_min","600","-sc_threshold","0","-pix_fmt","yuv420p","-r",String(FPS),"-movflags","+faststart",out]);
console.log("frames:", frames, "screenshots:", shots);
