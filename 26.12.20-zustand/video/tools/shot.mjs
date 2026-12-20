import puppeteer from "puppeteer-core";
const [,, v, step, out, w="1080"] = process.argv;
const b = await puppeteer.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true});
const p = await b.newPage(); await p.setViewport({width:+w,height:Math.round(+w*1.25)+120});
await p.goto(`file://${process.cwd()}/../dist/index.html?step=${step}&video=${process.env.VIDEO||0}`);
await (await p.$("#stage")).screenshot({path:out}); await b.close();
