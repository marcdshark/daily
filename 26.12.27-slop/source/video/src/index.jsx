import React,{useEffect,useRef,useState} from 'react';
import {registerRoot,Composition,AbsoluteFill,Img,staticFile,useCurrentFrame,delayRender,continueRender} from 'remotion';
import {FPS,END,MACHINE,ADD,prog,lerp} from './timeline.mjs';
import {draw,siteScale} from './overlay.js';
import {drawOpening,needs} from './opening.js';
const pad=i=>String(i).padStart(4,'0');
const SITES=[[9,'site1',66],[10.1,'site2',66],[11.2,'site3',66],[12.3,'site4',66],[13.4,'site5',126],[MACHINE,'scarf',Math.round((25-MACHINE)*FPS)]];
function Site({t}){
  let now;for(const s of SITES)if(t>=s[0]-1e-6)now=s;
  if(!now)return null;
  const [T,name,n]=now,src=staticFile(`${name}/${pad(Math.min(n-1,Math.round((t-T)*FPS)))}.jpg`);
  if(name==='scarf'){ // its camera is in the capture, at full sharpness
    return <Img src={src} style={{width:1920,height:1080}}/>;
  }
  const ask=name==='site5'&&t>=ADD; // the last ask: a slight push, from the left edge so "knitwear" stays whole
  return <Img src={src} style={{width:1920,height:960,transformOrigin:ask?'0% 50%':'50% 50%',transform:`scale(${siteScale(t,T)*(ask?lerp(1,1.02,prog(t,ADD,MACHINE)):1)})`}}/>;
}
const cache=new Map();
const load=src=>{if(!cache.has(src))cache.set(src,new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('missing '+src));i.src=staticFile(src)}));return cache.get(src)};
let font;
const fontReady=()=>font||(font=new FontFace('SFR',`url(${staticFile('SFNSRounded.ttf')})`,{weight:'1 1000'}).load().then(f=>document.fonts.add(f)));
function Video(){
  const frame=useCurrentFrame(),t=frame/FPS,over=useRef(null),under=useRef(null);
  const [hold]=useState(()=>new Map());
  if(!hold.has(frame))hold.set(frame,delayRender('frame '+frame));
  useEffect(()=>{let stale=false;(async()=>{
    await fontReady();
    const list=t<9?needs(t):[],imgs=Object.fromEntries(await Promise.all(list.map(async s=>[s,await load(s)])));
    if(!stale){const u=under.current.getContext('2d');if(t<9)drawOpening(u,t,imgs);else u.clearRect(0,0,1920,1080);
      draw(over.current.getContext('2d'),t)}
    continueRender(hold.get(frame));
  })();return()=>{stale=true}},[frame]);
  const layer={position:'absolute',inset:0};
  return <AbsoluteFill style={{background:'#F5A8C8'}}><canvas ref={under} width={1920} height={1080} style={layer}/><Site t={t}/><canvas ref={over} width={1920} height={1080} style={layer}/></AbsoluteFill>;
}
registerRoot(()=><Composition id="video" component={Video} width={1920} height={1080} fps={FPS} durationInFrames={Math.round(END*FPS)}/>);
