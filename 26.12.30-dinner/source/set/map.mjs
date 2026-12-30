// The 21 data columns and the map shape (ISO 3166 numeric) each one lights. EL, UK and TR are Eurostat's codes.
export const SHAPES={BE:56,BG:100,DE:276,EE:233,EL:300,ES:724,FR:250,IT:380,LV:428,LT:440,LU:442,HU:348,NL:528,PL:616,RO:642,SI:705,FI:246,NO:578,UK:826,RS:688,TR:792};
export function readTable(text,featureIds){
  const [head,...rows]=text.trim().split('\n').map(l=>l.split(','));
  const codes=head.slice(1).map(h=>h.split('_')[0]),ids=new Set(featureIds.map(Number));
  const lost=codes.filter(c=>!SHAPES[c]||!ids.has(SHAPES[c])), unused=Object.keys(SHAPES).filter(c=>!codes.includes(c));
  if(lost.length||unused.length)throw new Error(`columns without a map shape: [${lost}] shapes without a column: [${unused}]`);
  const table={};
  for(const r of rows)table[r[0]]=Object.fromEntries(codes.map((c,i)=>[c,+r[i+1]]));
  return table;
}
