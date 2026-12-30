// Video frame (30 fps) to clock time. Between two holds the clock makes one move:
// it eases in once, runs at a steady speed and eases out once, R frames at each end.
export const FRAMES=855, R=12;
export const HOLDS=[[0,60,'11:30'],[120,165,'12:30'],[240,300,'14:30'],[375,480,'17:00'],[660,705,'21:20'],[750,855,'22:00']];
export const MOVES=[[60,120,'11:30','12:30'],[165,240,'12:30','14:30'],[300,375,'14:30','17:00'],[480,660,'17:00','21:20'],[705,750,'21:20','22:00']];
export const mins=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
export const hhmm=m=>String(m/60|0).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const P=x=>(x-R/Math.PI*Math.sin(Math.PI*x/R))/2;
export function progress(x,n){
  if(x<=0)return 0;if(x>=n)return 1;
  if(x<R)return P(x)/(n-R);
  if(x<=n-R)return(x-R/2)/(n-R);
  return((n-R)-P(n-x))/(n-R);
}
// minutes since midnight at frame f (f may fall between frames, for the knife's blur)
export function clockAt(f){
  const move=MOVES.find(([a,b])=>f>a&&f<b);
  if(move){const[a,b,from,to]=move;return mins(from)+(mins(to)-mins(from))*progress(f-a,b-a)}
  const done=MOVES.filter(([,b])=>f>=b);return mins(done.length?done.at(-1)[3]:MOVES[0][2]);
}
