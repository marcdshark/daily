// Read-back: its own reading of the CSV and its own timeline against every string frame(f) says it drew. Reads no pixels.
export function check(frames,csv){
  const[head,...rows]=csv.trim().split('\n').map(l=>l.split(','));
  const table=new Map(rows.map(r=>[r[0],Object.fromEntries(head.slice(1).map((h,i)=>[h.slice(0,2),Number(r[i+1])]))]));
  const holds=[[0,60,'11:30'],[120,165,'12:30'],[240,300,'14:30'],[375,480,'17:00'],[660,705,'21:20'],[750,855,'22:00']];
  const NAMES={NO:'Norway',ES:'Spain',FR:'France',NL:'Netherlands',IT:'Italy'},bad=[],min=t=>+t.slice(0,2)*60+ +t.slice(3);
  const at=m=>String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  if(frames.length!==855)bad.push(`${frames.length} frames, not 855`);
  let last=0;const seen={};
  frames.forEach((s,f)=>{
    const no=m=>bad.push(`frame ${f} (${s.clock}): ${m}`),row=table.get(s.clock);
    if(!row)return no('clock is not a ten-minute step');
    if(min(s.clock)<last)no('clock runs backwards');if(f&&min(s.clock)-last>10)no('clock skips a step');last=min(s.clock);
    if(Math.abs(s.minute-min(s.clock))>5+1e-6)no(`digits are not the nearest step to ${s.minute}`);
    // the light runs with the clock, between the two steps either side of it
    const a=Math.floor(s.minute/10+1e-9)*10,u=Math.max(0,(s.minute-a)/10);
    for(const c in s.light){const v=table.get(at(a))[c],w=table.get(at(a+10))?.[c]??v;if(Math.abs(s.light[c]-(v+(w-v)*u))>1e-6)no(`light ${c} ${s.light[c]} does not follow the clock`)}
    for(const c of ['NO','ES'])if(!(c in s.labels))no(`no ${NAMES[c]} label`);
    const third=Object.keys(s.labels).filter(c=>c!=='NO'&&c!=='ES');if(third.length>1)no(`two third labels: ${third}`);
    for(const[c,text]of Object.entries(s.labels)){
      const meal=c==='NO'&&f>=405&&f<488?' Dinner':'',want=`${NAMES[c]}${meal} ${Math.round(row[c])}%`;
      if(text!==want)no(`drew "${text}", data says "${want}"`);
      if(third.includes(c))(seen[c+(f<300?' lunch':' evening')]??=[]).push(f)}
    if(s.labels.FR&&f>=300&&row.FR<=20)no(`France's evening label at ${row.FR}%`);
    const meal=f>=240&&f<300?'Lunch':f>=660&&f<705?'Dinner':null;if(s.meal!==meal)no(`meal word ${s.meal}, expected ${meal}`);
    if(f<60&&s.title!=='Who’s eating right now?')no('title missing');if(f>=76&&s.title)no('title still up');
    if(s.head!=='Share of people eating')no(`headline "${s.head}"`);
    const hold=holds.find(([a,b])=>f>=a&&f<b);
    if(hold){if(s.clock!==hold[2])no(`held frame should say ${hold[2]}`);
      for(const c in s.light)if(s.light[c]!==table.get(hold[2])[c])no(`held light ${c} ${s.light[c]} is not ${table.get(hold[2])[c]}`)}
  });
  for(const t of table.keys())if(min(t)>=min('11:30')&&min(t)<=min('22:00')&&!frames.some(s=>s.clock===t))bad.push(`${t} never shown`);
  for(const k of ['FR lunch','FR evening','NL evening','IT evening'])if((seen[k]?.length??0)<30)bad.push(`${k} label on for ${seen[k]?.length??0} frames`);
  return bad;
}
