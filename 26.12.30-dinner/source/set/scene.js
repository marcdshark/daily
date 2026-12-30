// One scene, one frame(state). Country light comes only from the fixed scale below.
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {geoAzimuthalEqualArea} from 'd3-geo';
import {feature} from 'topojson-client';
import {Line2} from 'three/addons/lines/Line2.js';
import {LineGeometry} from 'three/addons/lines/LineGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {SHAPES,readTable} from './map.mjs';
import {FRAMES,clockAt,hhmm} from './timeline.mjs';

const W=1080,H=1350;
const SCALE=[[0,'#000000'],[5,'#0a0605'],[7,'#1c0d07'],[10,'#4e200b'],[13,'#d8720f'],[17,'#f58d1c'],[30,'#ffbd52'],[50,'#fff0cf']].map(([v,h])=>[v,new T.Color(h)]);
const light=v=>{for(let i=1;i<SCALE.length;i++)if(v<=SCALE[i][0]){const[a,ca]=SCALE[i-1],[b,cb]=SCALE[i];return ca.clone().lerp(cb,(v-a)/(b-a))}return SCALE.at(-1)[1].clone()};
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,stencil:true});
R.setSize(W,H);R.toneMapping=T.NoToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.autoClear=false;document.body.append(R.domElement);
const env=new T.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;
const mkScene=()=>{const s=new T.Scene;s.environment=env;s.environmentIntensity=.1;
  const k=new T.DirectionalLight(0x9fb8e8,1.5);k.position.set(-120,130,-150);s.add(k);return[s,k]};
const[scene,key]=mkScene();scene.background=new T.Color(0x030405);
key.castShadow=true;Object.assign(key.shadow.camera,{left:-150,right:150,top:150,bottom:-150,far:600});key.shadow.mapSize.set(4096,4096);key.shadow.radius=4;key.shadow.bias=-.0004;key.shadow.normalBias=.12;

// camera: 26 degree lens, tilted 27 degrees
const cam=new T.PerspectiveCamera(26,W/H,1,2000),CX=-1,CZ=-13,DIST=345,TILT=27*Math.PI/180;
cam.position.set(CX,DIST*Math.cos(TILT),CZ+DIST*Math.sin(TILT));cam.lookAt(CX,0,CZ);cam.updateMatrixWorld();
const screen=(x,y,z)=>{const v=new T.Vector3(x,y,z).project(cam);return[(v.x+1)*W/2,(1-v.y)*H/2]};

// glass slab material: dark glass, lit from inside, with a cold rim on the edges that face the upper left
const GLASS=0x505258, RIM=new T.Color(0x5d7298);
function glass(side){
  const m=new T.MeshPhysicalMaterial({color:GLASS,roughness:.3,clearcoat:.7,clearcoatRoughness:.25});
  const u={uLight:{value:new T.Color(0,0,0)},uRim:{value:RIM},uShare:{value:0},uSide:{value:side}};
  m.userData.u=u;
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader='varying vec3 vW,vN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;vN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader=`uniform vec3 uLight,uRim;uniform float uSide,uShare;varying vec3 vW,vN;
      float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
      `+s.fragmentShader.replace('#include <color_fragment>',`
      // the lift is for unlit glass: as a slab lights up (13% and over) it goes back to dark glass, so amber stays amber
      diffuseColor.rgb*=mix(1.,.3,smoothstep(8.,14.,uShare));`).replace('#include <emissivemap_fragment>',`
      float inner=1.+(vn(vW.xz*.09)-.5)*.14;                       // the same faint variation in every slab
      vec3 n=normalize(vN);
      float bevel=smoothstep(.05,.3,n.y)*(1.-smoothstep(.9,.995,n.y));
      float rim=bevel*smoothstep(-.1,.8,dot(n.xz,vec2(-.6,-.8))/max(length(n.xz),1e-3));
      totalEmissiveRadiance=uLight*inner*mix(1.,.5,uSide)+uRim*rim;`);
  };
  m.customProgramCacheKey=()=>'glass';
  return m;
}

const q=new URLSearchParams(location.search);
const atlas=await(await fetch('node_modules/world-atlas/countries-50m.json')).json();
const feats=feature(atlas,atlas.objects.countries).features;
const table=readTable(await(await fetch('../eating/eating_by_10min.csv')).text(),feats.map(f=>f.id));
const byId=Object.fromEntries(Object.entries(SHAPES).map(([k,v])=>[v,k]));
const proj=geoAzimuthalEqualArea().rotate([-16,-54]).scale(1000/.62/10).translate([0,0]);
// soften coastlines: drop crowded points, then one smoothing pass
const soften=r=>{const o=[r[0]];for(const c of r)if(Math.hypot(c[0]-o.at(-1)[0],c[1]-o.at(-1)[1])>.55)o.push(c);
  return o.map((c,i)=>{const a=o[(i-1+o.length)%o.length],b=o[(i+1)%o.length];return[(a[0]+2*c[0]+b[0])/4,(a[1]+2*c[1]+b[1])/4]})};
const LEFT_OFF=new Set([643,504,12,788,434,818,682,400,760,368,364,268,31,51,376,275,398,422,304,352,744]); // Russia, North Africa, Middle East, Iceland, Greenland
const slabs={},rings={},noData=[];
const lineMat=new LineMaterial({color:0x5c5e62,linewidth:2.5,resolution:new T.Vector2(W,H)});
const greyLine=p=>new Line2(new LineGeometry().setPositions([...p,p[0]].flat()),lineMat);
const hatch=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec3 p;void main(){float s=mod(p.x+p.y,2.6);float a=smoothstep(.0,.14,s)*(1.-smoothstep(.4,.54,s));gl_FragColor=vec4(vec3(92.,94.,98.)/255.,a);}'});
for(const f of feats){
  if(LEFT_OFF.has(+f.id))continue;const code=byId[+f.id];
  for(const poly of f.geometry.type=='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates){
    const ll=poly[0],ax=ll.reduce((s,c)=>s+c[0],0)/ll.length,ay=ll.reduce((s,c)=>s+c[1],0)/ll.length;
    if(ax<-26||ax>62||ay<31||ay>74||(ax<-12&&ay<62)||(code=='NO'&&ax<0)||(code=='ES'&&ay<34))continue; // mainland, no overseas land
    const rs=poly.map(r=>soften(r.map(c=>proj(c)))).filter(r=>r.length>5);if(!rs.length)continue;
    const xs=rs[0].map(c=>c[0]);if(Math.max(...xs)-Math.min(...xs)<.9)continue;
    const shape=new T.Shape(rs[0].map(c=>new T.Vector2(c[0],-c[1])));rs.slice(1).forEach(r=>shape.holes.push(new T.Path(r.map(c=>new T.Vector2(c[0],-c[1])))));
    if(code){
      const geo=new T.ExtrudeGeometry(shape,{depth:2.4,bevelEnabled:true,bevelThickness:.45,bevelSize:.28,bevelOffset:-.34,bevelSegments:3});
      const s=slabs[code]??={mats:[glass(0),glass(1)]};
      const mesh=new T.Mesh(geo,s.mats);mesh.rotation.x=-Math.PI/2;mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
      (rings[code]??=[]).push(rs[0]);(s.meshes??=[]).push(mesh);
    }else{
      noData.push(rs[0]);
      const m=new T.Mesh(new T.ShapeGeometry(shape),hatch);m.rotation.x=-Math.PI/2;m.position.y=.15;scene.add(m);
      scene.add(greyLine(rs[0].map(c=>[c[0],.2,c[1]])));
    }
  }
}

// the table: CC0 dark wood (Poly Haven), nearly black, grain brought out only by the countries' own light
const woodImg=await new T.TextureLoader().loadAsync('assets/dark_wood.jpg');
woodImg.wrapS=woodImg.wrapT=T.MirroredRepeatWrapping;woodImg.repeat.set(1.45,1.45);woodImg.anisotropy=16;woodImg.colorSpace=T.SRGBColorSpace;
const spillSrc=document.createElement('canvas');spillSrc.width=spillSrc.height=2048;
const spill=document.createElement('canvas');spill.width=spill.height=1024;
const spillTex=new T.CanvasTexture(spill);spillTex.colorSpace=T.SRGBColorSpace;
const woodMat=new T.MeshStandardMaterial({color:0x1b1410,map:woodImg,roughness:.8,bumpMap:woodImg,bumpScale:.4,emissive:0xffffff,emissiveMap:spillTex});
woodMat.onBeforeCompile=s=>{
  s.vertexShader='varying float vZ;varying vec2 vP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvZ=-position.y;vP=position.xy;');
  s.fragmentShader='varying float vZ;varying vec2 vP;\n'+s.fragmentShader
    .replace('#include <map_fragment>',`
      float soft=max(smoothstep(-55.,-115.,vZ),smoothstep(62.,105.,vZ))*3.5;   // bare wood goes soft far and near
      vec3 wood=texture2D(map,vMapUv,soft).rgb; float lum=dot(wood,vec3(.2126,.7152,.0722));
      diffuseColor.rgb*=mix(vec3(lum),wood,.55);`)
    .replace('#include <emissivemap_fragment>','totalEmissiveRadiance=texture2D(emissiveMap,vEmissiveMapUv).rgb*1.15*mix(1.,clamp(lum/.05,0.,2.),.26)+vec3(.0050,.0036,.0026)*clamp(lum/.045-.35,0.,2.)*(1.-smoothstep(20.,58.,distance(vP,vec2(-43.,63.5))));');
};
const wood=new T.Mesh(new T.PlaneGeometry(320,320),woodMat);wood.rotation.x=-Math.PI/2;wood.receiveShadow=true;scene.add(wood);
function paintSpill(vals){
  const g=spillSrc.getContext('2d'),px=x=>(x+160)*2048/320;g.fillStyle='#000';g.fillRect(0,0,2048,2048);
  for(const code in rings){g.fillStyle='#'+light(vals[code]).getHexString();for(const r of rings[code]){g.beginPath();r.forEach((c,i)=>g[i?'lineTo':'moveTo'](px(c[0]),px(c[1])));g.fill()}}
  const b=spill.getContext('2d');b.globalCompositeOperation='source-over';b.filter='none';b.globalAlpha=1;b.fillStyle='#000';b.fillRect(0,0,1024,1024);
  b.globalCompositeOperation='lighter';
  b.filter='blur(4px)';b.globalAlpha=.85;b.drawImage(spillSrc,0,0,1024,1024);   // tight glow
  b.filter='blur(20px)';b.globalAlpha=.8;b.drawImage(spillSrc,0,0,1024,1024); // wider pool
  spillTex.needsUpdate=true;
}

// the plate is the clock: fork = hours, knife = minutes
const plate=new T.Group();const PX=-43,PZ=-63.5,PR=21.5;plate.position.set(PX,.2,PZ);plate.scale.setScalar(PR/10);scene.add(plate);
const profile=[[0,.35],[6.6,.35],[7,.42],[7.4,.8],[9.55,1.12],[9.85,1.22],[10,1.18],[10,1.02],[9.7,.92],[7.2,.4],[6,0],[0,0]].map(a=>new T.Vector2(...a));
const porcelain=new T.MeshPhysicalMaterial({color:0xf3ead9,roughness:.3,clearcoat:1,clearcoatRoughness:.06,envMap:env,envMapIntensity:.2,side:T.DoubleSide});
const dish=new T.Mesh(new T.LatheGeometry(profile,200),porcelain);dish.castShadow=true;plate.add(dish);
const ink=new T.MeshStandardMaterial({color:0x17191e,roughness:.5});
for(let i=0;i<12;i++){const a=i*Math.PI/6,m=new T.Mesh(new T.BoxGeometry(i%3?.17:.34,.05,i%3?.85:1.35),ink);m.position.set(Math.sin(a)*8.65,1.1,-Math.cos(a)*8.65);m.rotation.order='YXZ';m.rotation.y=-a;m.rotation.x=.15;plate.add(m)}
const black=new T.MeshStandardMaterial({color:0x07080a,roughness:.45});
const solid=(s,h)=>{const m=new T.Mesh(new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:2}),black);m.rotation.x=-Math.PI/2;m.castShadow=true;const g=new T.Group;g.add(m);return g};
const fk=new T.Shape();fk.moveTo(-.2,-1.6);fk.lineTo(-.18,2.4);fk.quadraticCurveTo(-.9,2.9,-.9,3.7);fk.lineTo(-.9,5.6);
for(let i=0;i<4;i++){const x=-.9+i*.5;fk.lineTo(x+.3,5.6);if(i<3){fk.lineTo(x+.3,3.9);fk.lineTo(x+.5,3.9);fk.lineTo(x+.5,5.6)}}
fk.lineTo(.9,3.7);fk.quadraticCurveTo(.9,2.9,.18,2.4);fk.lineTo(.2,-1.6);
const kn=new T.Shape();kn.moveTo(-.2,-2);kn.lineTo(-.2,3);kn.lineTo(-.25,8.1);kn.quadraticCurveTo(.62,7.5,.62,5.8);kn.lineTo(.56,3.3);kn.lineTo(.2,2.8);kn.lineTo(.2,-2);
const fork=solid(fk,.16),knife=solid(kn,.12);fork.position.y=.78;
const forkOnly=black.clone();Object.assign(forkOnly,{stencilWrite:true,stencilRef:1,stencilZPass:T.ReplaceStencilOp});
fork.children[0].material=forkOnly;fork.children[0].renderOrder=1;
const edge=new T.Mesh(new T.ExtrudeGeometry(kn,{depth:.001,bevelEnabled:true,bevelSize:.22,bevelThickness:0,bevelSegments:1}),
  new T.MeshBasicMaterial({color:0xc2b8aa,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFunc:T.EqualStencilFunc}));
edge.rotation.x=-Math.PI/2;edge.renderOrder=2;edge.position.y=1.02-1.08;knife.add(edge);knife.children[0].renderOrder=3;fork.scale.z=.9;knife.position.y=1.08;plate.add(fork,knife);
const pin=new T.Mesh(new T.CylinderGeometry(.46,.46,.35,40),black);pin.position.y=1.2;plate.add(pin);
const lamp=new T.SpotLight(0xffdfb0,27000,0,.24,.9);lamp.position.set(PX-60,120,PZ+20);lamp.target=plate;lamp.castShadow=true;lamp.shadow.radius=4;lamp.shadow.mapSize.set(2048,2048);lamp.shadow.bias=-.0003;lamp.shadow.normalBias=.3;scene.add(lamp);

// legend swatches: the same glass shader, seen straight down
const[legend,lkey]=mkScene();lkey.intensity=.55;legend.environmentIntensity=.05;const ortho=new T.OrthographicCamera(0,W,0,-H,1,100);ortho.position.set(0,50,0);ortho.up.set(0,0,-1);ortho.lookAt(0,0,0);
Object.assign(ortho,{left:0,right:W,top:0,bottom:-H});ortho.updateProjectionMatrix();
const KEY_X=[596,662,728,794,860],KEY_Y=1228,SHOWN=[5,10,15,30,50];
const swatches=SHOWN.map((v,i)=>{const m=glass(0);m.userData.u.uLight.value=light(v);const s=new T.Mesh(new T.BoxGeometry(44,1,26),m);s.position.set(KEY_X[i]+22,0,KEY_Y+13);legend.add(s);return m});
{const box=x=>[[x,KEY_Y],[x+44,KEY_Y],[x+44,KEY_Y+26],[x,KEY_Y+26]].map(([a,b])=>new T.Vector3(a,2,b));
 KEY_X.forEach(x=>legend.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(box(x)),new T.LineBasicMaterial({color:0x4a505a}))));
 legend.add(greyLine(box(958).map(v=>v.toArray())));
 for(let k=10;k<70;k+=10){const a=Math.max(0,k-26),b=Math.min(44,k);legend.add(new Line2(new LineGeometry().setPositions([958+a,2,KEY_Y+k-a,958+b,2,KEY_Y+k-b]),lineMat))}}

// words
const html=h=>document.body.insertAdjacentHTML('beforeend',h);
html('<div id=vig></div><canvas id=grain width=1080 height=1350></canvas><svg id=ink width=1080 height=1350 fill=none></svg>');
{const g=grain.getContext('2d'),im=g.createImageData(W,H);for(let i=0;i<im.data.length;i+=4){im.data[i]=im.data[i+1]=im.data[i+2]=rnd()*255;im.data[i+3]=255}g.putImageData(im,0,0);
 const rim=Array.from({length:64},(_,i)=>{const a=i*Math.PI/32;return screen(PX+Math.sin(a)*PR,2.8,PZ+Math.cos(a)*PR)});
 g.globalCompositeOperation='destination-out';g.beginPath();rim.forEach((p,i)=>g[i?'lineTo':'moveTo'](...p));g.fill()} // no speckle on the porcelain
html('<div id=title>Who’s eating right now?</div>');
const foot=screen(PX,0,PZ+PR);html(`<div id=clock style="left:${foot[0]-150}px;top:${foot[1]+14}px"><span></span><small>local time</small></div>`);
html('<div id=head>Share of people eating</div><div id=meal></div>');
html('<div id=src><b>Share of people eating</b>Eurostat diaries, 2000–2015.<br>Norway 2010–11, Spain 2009–10.</div>');
html('<div id=key>'+[...SHOWN.map((v,i)=>[KEY_X[i]+22,v+'%']),[980,'no data']].map(([x,t])=>`<span style="left:${x-50}px">${t}</span>`).join('')+'</div>');

// labels: fixed places on screen. Leader lines go to the country; some words are printed on it.
const LABELS={NO:{name:'Norway',at:[800,330],from:[786,354],to:[25.6,70.4]},
  ES:{name:'Spain',at:[32,720],from:[96,868],to:[-5.6,43]},
  FR:{name:'France',on:[2.0,46.7],size:66},
  NL:{name:'Netherlands',at:[752,576],from:[740,602],to:[5.6,52.3],size:72},
  IT:{name:'Italy',at:[258,1084],from:[418,1174],to:[14.1,37.6],size:64}};
for(const k in LABELS)html(`<div class="l${LABELS[k].on?' ink':''}" id=L${k} style="${LABELS[k].at?`left:${LABELS[k].at[0]}px;top:${LABELS[k].at[1]}px`:''}"><i>${LABELS[k].name}</i><em></em><b></b></div>`);
const cells=t=>[...t].map(c=>/\d/.test(c)?`<u>${c}</u>`:c).join('');
const anchor=(lo,la)=>{const p=proj([lo,la]);return screen(p[0],3,p[1])};
const capEdges=code=>{const out=[];const size=m=>m.geometry.attributes.position.count;
  for(const mesh of [slabs[code].meshes.reduce((a,b)=>size(b)>size(a)?b:a)]){   /* the mainland; islets would become white dots */const g=mesh.geometry,v=g.attributes.position,cap=g.groups[0];
  let top=-1e9;for(let i=cap.start;i<cap.start+cap.count;i++)top=Math.max(top,v.getZ(i));
  const seen=new Map,key=i=>v.getX(i).toFixed(3)+','+v.getY(i).toFixed(3);
  for(let i=cap.start;i<cap.start+cap.count;i+=3){if(v.getZ(i)<top-.01)continue;
    for(const[a,b]of[[i,i+1],[i+1,i+2],[i+2,i]]){const k=[key(a),key(b)].sort().join('|');seen.has(k)?seen.delete(k):seen.set(k,[a,b])}}
  for(const e of seen.values())out.push(e.map(i=>screen(v.getX(i),top,-v.getY(i))))}
  return out};
// join the edges into closed paths so the corners are clean
const outlinePath=()=>{const k=p=>p[0].toFixed(1)+' '+p[1].toFixed(1),next=new Map;
  for(const[a,b]of capEdges('NO')){(next.get(k(a))??next.set(k(a),[]).get(k(a))).push(k(b));(next.get(k(b))??next.set(k(b),[]).get(k(b))).push(k(a))}
  let d='';for(const[start,to]of next){let at=start;if(!to.length)continue;d+='M'+at;
    while(next.get(at).length){const b=next.get(at).pop();next.get(b).splice(next.get(b).indexOf(at),1);d+='L'+b;at=b}}
  return d};

window.silhouettes=code=>slabs[code].meshes.flatMap(m=>{const v=m.geometry.attributes.position,t=[];for(let i=0;i<v.count;i+=3)t.push([0,1,2].map(j=>screen(v.getX(i+j),v.getZ(i+j),-v.getY(i+j))));return t});
window.codes=()=>Object.keys(slabs);
window.flatShapes=()=>noData.map(r=>r.map(c=>screen(c[0],.2,c[1])));
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const between=(f,a,b,n=4)=>f<a||f>=b?0:ease(Math.min(f-a+1,b-f)/n);        // on for frames a..b, n frames to arrive and leave
// the knife runs past 12 and comes back, at the 17:00 and 22:00 stops; then nothing moves
const overshoot=f=>[375,750].reduce((s,a)=>{const k=f-a;return s+(k<0?0:k<7?4*Math.sin(Math.PI*k/7):k<13?-1.2*Math.sin(Math.PI*(k-7)/6):0)},0)*Math.PI/180;
const THIRD={FR:[[120,165],[561,605]],NL:[[505,555]],IT:[[605,637]]};   // Italy leaves while it still says 31%
const MEAL=[[240,300,'Lunch'],[660,705,'Dinner']];
// the knife: its angle at any moment, and a slight blur (half a frame of travel) while it moves. Only the knife.
const knifeAngle=f=>-(clockAt(f)%60)*Math.PI/30-overshoot(f);
const travel=f=>{let d=knifeAngle(f+.5)-knifeAngle(f-.5);return Math.atan2(Math.sin(d),Math.cos(d))};
const BLUR={x:14,y:140,w:392,h:345,n:9};                       // the plate's box on screen
const blurred=document.createElement('canvas');blurred.width=BLUR.w;blurred.height=BLUR.h;blurred.style.cssText=`left:${BLUR.x}px;top:${BLUR.y}px`;
R.domElement.after(blurred);
function drawScene(f){
  const span=travel(f)*.5,moving=Math.abs(travel(f))>.002,bg=blurred.getContext('2d',{willReadFrequently:true});
  const shot=angle=>{knife.rotation.y=angle;R.clear();R.render(scene,cam)};
  blurred.style.display=moving?'':'none';
  if(moving){const sum=new Float32Array(BLUR.w*BLUR.h*4);
    for(let i=0;i<BLUR.n;i++){shot(knifeAngle(f)+span*(i/(BLUR.n-1)-.5));bg.drawImage(R.domElement,BLUR.x,BLUR.y,BLUR.w,BLUR.h,0,0,BLUR.w,BLUR.h);
      const d=bg.getImageData(0,0,BLUR.w,BLUR.h).data;for(let j=0;j<d.length;j++)sum[j]+=d[j]}
    const im=bg.createImageData(BLUR.w,BLUR.h);for(let j=0;j<sum.length;j++)im.data[j]=Math.round(sum[j]/BLUR.n);bg.putImageData(im,0,0)}
  shot(knifeAngle(f));R.clearDepth();R.render(legend,ortho);
}
let outlineD;
window.frames=FRAMES;
window.frame=(f,{hideLabels=false}={})=>{
  const m=clockAt(f),step=Math.floor(m/10+1e-9)*10,frac=clamp((m-step)/10),time=hhmm(Math.floor(m/10+.5+1e-9)*10);
  const v0=table[hhmm(step)],v1=table[hhmm(step+10)]??v0,shown=table[time];
  const vals=Object.fromEntries(Object.keys(slabs).map(c=>[c,v0[c]+(frac<1e-9?0:(v1[c]-v0[c])*frac)]));
  for(const code in slabs)for(const mat of slabs[code].mats){mat.userData.u.uLight.value=light(vals[code]);mat.userData.u.uShare.value=vals[code]}
  paintSpill(vals);
  fork.rotation.y=-((m/60)%12)*Math.PI/6;
  drawScene(f);
  clock.querySelector('span').innerHTML=cells(time);
  const out={clock:clock.querySelector('span').textContent,title:null,head:null,labels:{},meal:null,light:vals,minute:m,knife:-knifeAngle(f)*180/Math.PI};
  // the title leaves at 0:02; "Share of people eating" moves from above the source to the top
  const gone=ease((f-60)/16),arrived=ease((f-76)/12);
  title.style.opacity=1-gone;title.style.transform=`translateY(${-140*gone}px)`;title.style.display=gone<1?'':'none';
  const low=document.querySelector('#src b');low.style.opacity=1-ease((f-60)/18);
  head.style.opacity=arrived;head.style.display=arrived>0?'':'none';
  if(gone<1)out.title=title.textContent;
  out.head=arrived>0?head.textContent:low.textContent;
  let svg='';
  const draw=ease((f-390)/15),fade=1-ease((f-480)/15);
  if(f>390&&fade>0)svg+=`<path d="${outlineD??=outlinePath()}" pathLength=1000 stroke-dasharray="${1000*draw} 1000" opacity=${fade} stroke=#f3ead9 stroke-width=3 stroke-linejoin=round stroke-linecap=round />`;
  const meal=MEAL.find(([a,b])=>f>=a&&f<b);
  const mealOn=meal&&!hideLabels;
  meal_.style.display=mealOn?'':'none';if(mealOn){meal_.textContent=meal[2];meal_.style.opacity=between(f,meal[0],meal[1]);out.meal=meal_.textContent}
  for(const k in LABELS){
    const el=document.getElementById('L'+k),L=LABELS[k];
    const on=hideLabels?0:THIRD[k]?Math.max(...THIRD[k].map(([a,b])=>between(f,a,b))):1;
    el.style.display=on?'':'none';if(!on)continue;
    // strength: the country whose moment it is not sits back
    const back=k=='ES'?Math.max(1-ease((f-165)/8),between(f,375,488,8)):k=='NO'?Math.max(between(f,240,308,8),ease((f-750)/8)):0;
    el.style.opacity=THIRD[k]?on:1-.2*back;
    // Norway grows from a fixed corner for its dinner
    const g=k=='NO'?ease((f-405)/8)*(1-ease((f-480)/8)):0;      // Dinner and the growth, in over 405–413, out over 480–488
    // the number slides down as room opens; "Dinner" shows whole and comes up late, so it never crosses the number
    const em=el.querySelector('em'),dinner=k=='NO'&&f>=405&&f<488;em.style.display=dinner?'':'none';em.textContent=dinner?'Dinner':'';
    if(dinner){const size=72/1.25;em.style.fontSize=size+'px';em.style.height=size*1.05*g+'px';em.style.marginBottom=4*g+'px';em.style.opacity=(ease((f-407)/8)*(1-ease((f-478)/8)))**3}
    el.querySelector('b').innerHTML=cells(Math.round(shown[k])+'%');el.querySelector('b').style.fontSize=(L.size||84)+'px';
    el.style.transform=L.on?'translate(-50%,-50%)':`scale(${1+.25*g})`;
    out.labels[k]=[el.querySelector('i').textContent,em.textContent,el.querySelector('b').textContent].filter(Boolean).join(' ');
    if(L.on){const c=anchor(...L.on);el.style.left=c[0]+'px';el.style.top=c[1]+'px';continue}
    const a=anchor(...L.to),o=THIRD[k]?on:1;
    svg+=`<g opacity=${o}><path d="M${L.from}L${a}" stroke=#f3ead9 stroke-width=2.5 /><circle cx=${a[0]} cy=${a[1]} r=5.5 fill=#f3ead9 stroke=#1c0e05 stroke-width=1.5 /></g>`;
  }
  document.getElementById('ink').innerHTML=svg;
  return out;
};
const meal_=document.getElementById('meal');
await document.fonts.load('700 48px SG');await document.fonts.ready;frame(+(q.get('f')||0));window.ready=true;
