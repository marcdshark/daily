// Runs in the page: WCAG contrast of one country's slab against the bare wood beside it, on the 390 px encoded frame.
export async function contrast(page,url,code){
  return page.evaluate(async([url,code])=>{
    const img=new Image;img.src=url+'?'+performance.now();await img.decode();const w=img.width,h=img.height,k=w/1080;
    const canvas=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})};
    const draw=(polys,grow)=>{const g=canvas();g.fillStyle=g.strokeStyle='#fff';g.lineWidth=grow*2;g.lineJoin='round';for(const p of polys){g.beginPath();p.forEach((q,i)=>g[i?'lineTo':'moveTo'](q[0]*k,q[1]*k));g.closePath();g.fill();if(grow)g.stroke()}return g.getImageData(0,0,w,h).data};
    const me=silhouettes(code),tight=draw(me,0),near=draw(me,9),taken=draw([...codes().flatMap(silhouettes),...flatShapes()],2);
    const g=canvas();g.drawImage(img,0,0);const d=g.getImageData(0,0,w,h).data;
    const lum=i=>[0,1,2].reduce((s,j)=>{const c=d[i+j]/255;return s+[.2126,.7152,.0722][j]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)},0);
    const inside=(x,y)=>[[0,0],[3,0],[-3,0],[0,3],[0,-3]].every(([a,b])=>tight[((y+b)*w+x+a)*4]>200);
    const slab=[],wood=[];
    for(let y=4;y<h-4;y++)for(let x=4;x<w-4;x++){const i=(y*w+x)*4;if(inside(x,y))slab.push(lum(i));else if(near[i]>200&&taken[i]<20)wood.push(lum(i))}
    const at=(a,q)=>a.sort((x,y)=>x-y)[Math.floor(q*(a.length-1))],ratio=(a,b)=>+((a+.05)/(b+.05)).toFixed(2);
    return{code,median:ratio(at(slab,.5),at(wood,.5)),againstLightestTenthOfWood:ratio(at(slab,.5),at(wood,.9)),slabPx:slab.length,woodPx:wood.length};
  },[url,code]);
}
