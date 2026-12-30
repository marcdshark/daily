import test from 'node:test';import assert from 'node:assert';import fs from 'fs';
import {readTable,SHAPES} from './map.mjs';
const csv=fs.readFileSync(new URL('../eating/eating_by_10min.csv',import.meta.url),'utf8');
const atlas=JSON.parse(fs.readFileSync(new URL('./node_modules/world-atlas/countries-50m.json',import.meta.url)));
const ids=atlas.objects.countries.geometries.map(g=>g.id);
test('all 21 columns have a map shape',()=>{const t=readTable(csv,ids);assert.equal(Object.keys(t['17:00']).length,21);assert.equal(t['17:00'].NO,13.1)});
test('a column with no shape fails the build',()=>{assert.throws(()=>readTable(csv.replace('TR_2010','XX_2010'),ids),/XX/)});
test('a shape missing from the atlas fails the build',()=>{assert.throws(()=>readTable(csv,ids.filter(i=>+i!==SHAPES.NO)),/NO/)});
