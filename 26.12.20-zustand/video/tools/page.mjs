import puppeteer from "puppeteer-core";
const b = await puppeteer.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true,args:["--disable-gpu"]});
const p = await b.newPage(); await p.setViewport({width:390,height:844,deviceScaleFactor:2});
await p.goto(`file://${process.cwd()}/../dist/index.html`); await p.evaluate(()=>document.fonts.ready);
console.log("scrollWidth>innerWidth:", await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth), "pageHeight", await p.evaluate(()=>document.documentElement.scrollHeight));
await p.screenshot({path:"../shots/page2-390.png"}); await p.screenshot({path:"../shots/page2-390-full.png",fullPage:true});
await p.evaluate(()=>setStep(2)); await p.screenshot({path:"../shots/page2-390-step2.png"});
await b.close();
