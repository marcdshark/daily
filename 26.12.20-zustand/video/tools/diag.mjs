import puppeteer from "puppeteer-core";
import { createHash } from "node:crypto";
const html = process.argv[2];
const h=[];
for (let r=0;r<3;r++){
 const b = await puppeteer.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true,args:["--disable-gpu","--force-color-profile=srgb","--font-render-hinting=none","--disable-lcd-text"]});
 const p = await b.newPage(); await p.setViewport({width:1080,height:1350,deviceScaleFactor:1});
 await p.goto(`file://${process.cwd()}/../${html}?video=1`); await p.evaluate(()=>document.fonts.ready);
 const out=[];for(const f of [0,100,300,500]){await p.evaluate(f=>window.setT(f),f);const buf=await (await p.$("#stage")).screenshot();out.push(createHash("md5").update(buf).digest("hex").slice(0,8))}
 h.push(out.join(" ")); await b.close();
}
console.log(html, "\n"+h.join("\n"));
