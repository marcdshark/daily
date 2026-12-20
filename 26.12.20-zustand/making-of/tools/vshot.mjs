// vshot.mjs <out.png> <frame> [frame...]  : video-mode screenshots of the 1080x1350 stage
import puppeteer from "puppeteer-core";
const [,, out, ...fr] = process.argv;
const b = await puppeteer.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true,args:["--disable-gpu","--force-color-profile=srgb","--font-render-hinting=none","--disable-lcd-text"]});
const p = await b.newPage(); await p.setViewport({width:1080,height:1350,deviceScaleFactor:1});
page_err: p.on("pageerror", e=>console.log("PAGEERR", e.message));
await p.goto(`file://${process.cwd()}/../dist/index.html?video=1`); await p.evaluate(()=>document.fonts.ready);
for (const f of fr){ await p.evaluate(f=>window.setT(+f), f); await (await p.$("#wrap1")).screenshot({path: out.replace(".png",`-${f}.png`)}); }
await b.close();
