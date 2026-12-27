import fs from 'node:fs';import {LANDINGS,STRIKES,ADD,ADDED,MACHINE,KEYS,ENTER,FLIERS} from './timeline.mjs';
const c=[...LANDINGS.map((t,i)=>({t,cue:'page slams down, counter tick',n:i+2})),{t:5.2,cue:'biggest hit, counter 100'},{t:6,cue:'wall folds'},{t:7.2,cue:'label: all 100, averaged'},
 ...STRIKES.map(t=>({t,cue:'strike hit'})),{t:ADD,cue:'added line types'},{t:ADDED,cue:'added line done'},{t:MACHINE,cue:'carriage clack, the scarf starts'},...KEYS.map(t=>({t,cue:'key'})),{t:ENTER,cue:'Knit it'}];
fs.writeFileSync(new URL('../cues.json',import.meta.url),JSON.stringify(c,null,1));console.log(c.length,'cues;',FLIERS.length,'fliers');
