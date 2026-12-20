import puppeteer from "puppeteer-core";
const b = await puppeteer.launch({executablePath:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",headless:true});
const p = await b.newPage(); await p.setViewport({width:1080,height:1350});
await p.goto(`file://${process.cwd()}/../dist/index.html?video=1`); await p.evaluate(()=>document.fonts.ready);
const r = await p.evaluate(()=>{ const out={fonts:[...document.fonts].map(f=>f.family+" "+f.status)};
 out.rows=[];for(const f of [0,100,200,276,330,540]){setT(f);for(const id of ["say","sc","store","view","wrong","right","src"]){const el=document.getElementById(id);out.rows.push([f,id,Math.round(el.getBoundingClientRect().width),el.scrollWidth<=el.clientWidth+1])}}
 const card=document.getElementById("card").getBoundingClientRect();out.card=[card.left,card.right,card.width];
 out.fontUsed=getComputedStyle(document.getElementById("head")).fontFamily;return out});
console.log(JSON.stringify(r.fonts), r.card, r.fontUsed); console.log(r.rows.filter(x=>!x[3]).length+" overflowing of "+r.rows.length, r.rows.filter(x=>x[0]==540).map(x=>x.join(":")).join(" "));
await b.close();
