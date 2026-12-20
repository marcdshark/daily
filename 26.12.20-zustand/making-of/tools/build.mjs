import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
const fp = "node_modules/@fontsource-variable/";
const b64 = f => readFileSync(f).toString("base64");
const ff = (fam, file, w, extra="") => `@font-face{font-family:"${fam}";font-style:normal;font-display:block;font-weight:${w};${extra}src:url(data:font/woff2;base64,${b64(fp+file)}) format("woff2")}`;
const fonts = ff("Source Serif 4","source-serif-4/files/source-serif-4-latin-opsz-normal.woff2","200 900") +
              ff("JetBrains Mono","jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2","100 800");
let h = readFileSync("../src.html","utf8").replace("/*FONTS*/",()=>fonts).replace("/*GRAPH*/null",()=>readFileSync("../graph.json","utf8"));
mkdirSync("../dist",{recursive:true}); writeFileSync("../dist/index.html",h);
const m="../find/model/";
for (const [a,b] of [["trace-full.txt","trace.txt"],["repro.mjs","repro.mjs"],["vanilla.ts","vanilla.ts"],["zs2.tla.ts","zs2.tla.ts"],["zs2-v1.tla.ts","zs2-v1.tla.ts"]]) copyFileSync(m+a,"../dist/"+b);
console.log("dist/index.html", (h.length/1024|0)+" KB");
