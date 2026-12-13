// Both renderers share a single baked gemstone, with a dark edge against bright skies.
let gem;
export function shardArt(){
 if(gem)return gem;
 gem=document.createElement('canvas');
 gem.width=gem.height=128;
 const ctx=gem.getContext('2d');
 ctx.translate(64,64);
 const tip=[0,-46],left=[-31,-9],right=[31,-9],bottom=[0,46],mid=[-6,1];
 function face(color,...points){
  ctx.beginPath();
  for(const point of points)ctx.lineTo(...point);
  ctx.closePath();ctx.fillStyle=color;ctx.fill();
 }
 face('#0bcfee',tip,right,bottom,left);
 ctx.lineJoin='round';ctx.lineWidth=8;ctx.strokeStyle='#042033';
 ctx.shadowColor='#00efff';ctx.shadowBlur=16;ctx.stroke();ctx.shadowBlur=0;
 face('#ecffff',tip,left,mid);
 face('#54fff9',tip,mid,right);
 face('#05bceb',left,mid,bottom);
 face('#1463c9',right,bottom,mid);
 face('#b3ffff',mid,[3,-2],bottom);
 face('#fff',[-17,-26],[-14,-16],[-4,-14],[-14,-11],[-17,-1],[-20,-11],[-30,-14],[-20,-16]);
 return gem;
}
