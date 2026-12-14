// One cached, original cutout per archetype. Both flight renderers use the same
// silhouette. Phase, shield nodes, warning fields and armor flash stay dynamic.
const plates=new Map();
const skins={
 graviton:['#338be0','#58f7ff'], rift:['#5c42bb','#ed73ff'],
 solar:['#c65419','#ffdc78'],void:['#452b86','#bc97ff'],
 lancer:['#1d7095','#61f1ff'], foundry:['#8c392f','#ff9550'],
 mantle:['#736153','#c9fa82'], veil:['#4d50ae','#76ffe0']
};
export function sentinelArt(kind){
 if(!skins[kind])return null;
 if(plates.has(kind))return plates.get(kind);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=384;
 const d=canvas.getContext('2d'),[paint,light]=skins[kind];
 d.setTransform(1.8,0,0,1.8,192,192);d.lineJoin='round';
 const grad=(colors,start,end)=>{
  const g=d.createLinearGradient(0,start,0,end);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
 };
 const ink='#060c21',dark='#15213c',metal=grad(['#d6f5ff','#637c9e','#28395d','#8aa8c4','#1e2b4b'],-76,95);
 const armor=grad([light,paint,dark,paint,ink],-97,90);
 const panel=(fill,points,stroke=ink,w=2)=>{
  d.beginPath();points.forEach(([x,y],i)=>i?d.lineTo(x,y):d.moveTo(x,y));
  d.closePath();d.fillStyle=fill;d.fill();d.lineWidth=w;d.strokeStyle=stroke;d.stroke();
 };
 function circle(x,y,r,fill,border=ink,width=1.6){
  d.beginPath();d.arc(x,y,r,0,Math.PI*2);d.fillStyle=fill;d.fill();d.strokeStyle=border;d.lineWidth=width;d.stroke();
 }
 function radial(n,fn,offset=0){
  for(let i=0;i<n;i++){d.save();d.rotate(i*2*Math.PI/n+offset);fn(i);d.restore();}
 }
 function twins(fn){d.save();fn();d.scale(-1,1);fn();d.restore();}
 function vent(x,y,n,w){
  for(let j=0;j<n;j++){
   d.fillStyle=ink;d.fillRect(x,y+j*5,w,3);
   d.fillStyle=j%3===0?light:'#a1b8cb';d.fillRect(x+2,y+j*5,w-4,1.3);
  }
 }
 function core(x,y,r){
  circle(x,y,r*1.4,ink,metal,3);circle(x,y,r*1.16,paint,light,1.2);
  const g=d.createRadialGradient(x,y,1,x,y,r);
  for(const [a,c] of [[0,'#fff'],[.4,light],[.68,paint],[1,ink]])g.addColorStop(a,c);
  circle(x,y,r,g,ink);circle(x,y,r*.55,'#ffffff24',light,2);
 }
 if(kind==='graviton'){
  circle(0,0,78,armor,light);circle(0,0,57,ink,metal,7);
  radial(8,i=>{
   panel(metal,[[-29,-71],[-19,-89],[13,-94],[31,-67],[16,-52],[-8,-55]]);
   panel(armor,[[-19,-78],[-9,-85],[12,-85],[24,-69],[14,-62],[-10,-64]]);
   vent(-7,-80,3,20);circle(0,-48,4,light);
  },.18);
  radial(24,()=>panel(light,[[-1,-41],[2,-41],[5,-31],[2,-31]],light,.4));
  core(0,0,21);
 }else if(kind==='rift'){
  twins(()=>{
   panel(metal,[[0,-76],[42,-94],[75,-42],[89,-5],[76,60],[46,96],[53,30],[7,10]]);
   panel(armor,[[12,-76],[40,-79],[68,-34],[74,11],[54,31],[42,-18],[11,-24]]);
   panel(paint,[[23,-47],[88,-79],[94,-42],[78,-12],[69,-35]]);
   panel(light,[[65,14],[77,2],[73,55],[53,82]],'#e47fff',1);
   vent(34,-61,6,15);
   for(let j=0;j<4;j++)panel(metal,[[9,j*14],[47,4+j*14],[30,22+j*14],[6,24+j*14]]);
  });
  panel(armor,[[0,-103],[28,-62],[24,54],[0,98],[-24,54],[-28,-62]]);
  core(0,-19,20);core(0,39,10);
 }else if(kind==='solar'){
  circle(0,0,76,dark,light,2);
  radial(6,()=>{
   panel(metal,[[-27,-50],[-24,-79],[0,-101],[31,-78],[32,-49],[12,-29]]);
   panel(armor,[[-19,-53],[-14,-80],[0,-92],[25,-72],[21,-50],[4,-41]]);
   vent(-8,-75,5,20);circle(0,-40,6,light);
   panel(light,[[28,-54],[41,-74],[42,-57],[30,-42]],ink,1);
  });
  core(0,0,22);
 }else if(kind==='void'){
  // Split crescent frame with an eclipsed core.
  twins(()=>{
   panel(metal,[[0,-86],[57,-80],[91,-28],[99,3],[75,72],[33,101],[58,34],[16,-14]]);
   panel(armor,[[2,-82],[48,-74],[84,-22],[72,19],[42,-16],[20,-34]]);
   panel(paint,[[43,-34],[93,-60],[98,-10],[66,57],[52,37]],metal);
   panel(light,[[89,-38],[88,-13],[69,28],[73,6]],light,1);
   vent(35,-59,6,17);core(68,-21,9);
   panel(armor,[[28,34],[59,45],[11,95],[13,63]]);
  });
  circle(0,7,48,ink,paint,9);circle(0,7,44,dark,light,2);
  radial(14,()=>panel(light,[[-7,-34],[2,-34],[9,-30],[0,-31]],paint,1));
  circle(0,7,26,ink,light,3);
 }else if(kind==='mantle'){
  radial(9,i=>{
   const h=78+(i*13)%23;
   panel(i%2?metal:armor,[[-32,-42],[-28,-73],[6,-h],[29,-68],[36,-38],[4,-6]]);
   panel(paint,[[-24,-65],[2,-h+7],[18,-65],[7,-31]]);
   panel(light,[[0,-54],[12,-66],[5,-46],[9,-29]],ink,1);
  });
  core(0,0,25);
 }else{
  const bulky=kind==='foundry',wide=kind==='veil';
  twins(()=>{
   if(bulky){
    panel(metal,[[11,-71],[79,-72],[96,-28],[82,59],[39,79],[16,37]]);
    panel(armor,[[37,-62],[74,-58],[83,-21],[70,54],[40,62]]);
    for(let k=-1;k<2;k++)core(59,30*k,9);
   }else{
    const h=wide?92:-43;
    panel(metal,[[4,-26],[91,h-34],[99,h],[42,53],[22,37]]);
    panel(armor,[[10,-12],[91,h-24],[85,h],[38,43],[20,36]]);
    panel(light,[[40,23],[79,h-13],[76,h-1],[51,29]],ink,1);
    panel(armor,[[20,-49],[48,-94],[44,26],[21,67]]);
    vent(25,-38,6,14);
   }
  });
  panel(metal,[[0,-86],[23,-62],[32,34],[0,96],[-32,34],[-23,-62]]);
  panel(armor,[[0,-75],[15,-56],[21,31],[0,79],[-21,31],[-15,-56]]);
  core(0,0,14);vent(-7,25,4,14);
 }
 plates.set(kind,canvas);return canvas;
}
