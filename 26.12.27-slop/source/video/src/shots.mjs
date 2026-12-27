// The first screen of each of the hundred pages, 1600x900, on the machine's own clock and date.
import {execFileSync} from 'node:child_process';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {pathToFileURL} from 'node:url';
const D=path.resolve(new URL('../../hundred',import.meta.url).pathname),prof=fs.mkdtempSync(path.join(os.tmpdir(),'shot-'));
for(let i=1;i<=100;i++)execFileSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--hide-scrollbars','--window-size=1600,900','--virtual-time-budget=6000','--user-data-dir='+prof,`--screenshot=${D}/${i}.png`,pathToFileURL(`${D}/${i}.html`).href],{stdio:'ignore',timeout:90000});
