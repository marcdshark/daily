// The numbers on trial (shot 4) and where the strands end (shot 5). Expected values are the spec's literals.
import test from 'node:test';import assert from 'node:assert';
import {curtainTop,yarnOn,CONES,STRIKES,FPS} from './timeline.mjs';
const frames=(a,b)=>Array.from({length:Math.round((b-a)*FPS)},(_,i)=>a+i/FPS);
test('each step site has about 0.55 s with only the 120 px band on it',()=>{
  for(const T of [9,10.1,11.2,12.3,13.4]){
    const clear=frames(T,T+1.1).filter(t=>curtainTop(t)===960&&!yarnOn(t)).length/FPS;
    // the yarn wipes off until 0.33 s after a beat, so a slot it leaves is clear for less
    assert.ok(clear>=(T>9?.46:.53),`slot at ${T}: ${clear}`)}});
test('the curtain is up past half the frame for the 0.3 s before each strike',()=>{
  for(const T of [10.1,11.2,12.3,13.4]){
    assert.strictEqual(curtainTop(T),500);assert.ok(curtainTop(T-0.15)<=540);assert.strictEqual(curtainTop(T-0.31),960)}});
test('the hand-off yarn exists only while the curtain moves',()=>{
  assert.ok(yarnOn(9.85)&&yarnOn(10.3));assert.ok(!yarnOn(9.75)&&!yarnOn(10.45)&&!yarnOn(8.9)&&!yarnOn(14.45))});
test('the five strands meet the five cones',()=>{
  assert.deepStrictEqual(CONES,[640,800,960,1120,1280]);assert.deepStrictEqual(STRIKES,[9,10.1,11.2,12.3,13.4])});
import fs from 'node:fs';
import {yarnPath} from './yarn.mjs';
const shapes=JSON.parse(fs.readFileSync(new URL('./shapes.json',import.meta.url)));
test('no end of the hand-off yarn ever shows: both are off the frame or behind the curtain',()=>{
  for(const t of frames(0,15.5).filter(yarnOn))for(const [x,y] of [yarnPath(t,shapes).at(0),yarnPath(t,shapes).at(-1)])
    assert.ok(x<=-40||x>=1960||y<=-40||y>=curtainTop(t)+20,`end at ${x|0},${y|0} t=${t.toFixed(2)}`)});
test('the same wave hangs on every beat, over the pale strip (y 0 to 170)',()=>{
  const at=T=>yarnPath(T,shapes).map(p=>p.map(Math.round).join()).join();
  assert.ok([11.2,12.3,13.4].every(T=>at(T)===at(10.1)));
  for(const [x,y] of yarnPath(13.4,shapes))if(x>0&&x<1920)assert.ok(y>=20&&y<=150)});
import {count,FLIERS,EIGHT,camera} from './timeline.mjs';
test('the counter and the tiles both number 100 by 5.2 s',()=>{
  assert.strictEqual(count(1.84),1);assert.strictEqual(count(1.85),2);assert.strictEqual(count(4.05),9);assert.strictEqual(count(5.2),100);
  assert.strictEqual(new Set([45,...EIGHT,...FLIERS.map(f=>f.n)]).size,100)});
test('the camera never looks off the page, and is full frame before SLOP arrives',()=>{
  for(const t of frames(15.5,25)){const c=camera(t,[800,1024]);assert.ok(c.x>=0&&c.y>=0&&c.x+c.width<=1920.001&&c.y+c.height<=1080.001)}
  assert.strictEqual(camera(22,[800,1024]).z,1)});
