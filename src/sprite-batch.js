// Fixed-size pages grow only at a new high water mark. Render one instanced
// draw per texture page without clipping a teammate's fire or a large drop.
import {InstancedMesh,Matrix4,Color,DynamicDrawUsage} from 'three';
export function spriteBatch(parent,quad,material,order,capacity=128){
 const pages=[],matrix=new Matrix4(),tint=new Color();
 let used=0;
 function allocate(){
  const page=new InstancedMesh(quad,material,capacity);
  page.frustumCulled=false;page.renderOrder=order;page.count=0;page.visible=false;
  page.instanceMatrix.setUsage(DynamicDrawUsage);
  page.setColorAt(0,tint);page.instanceColor.setUsage(DynamicDrawUsage);
  pages.push(page);parent.add(page);
  return page;
 }
 function begin(){used=0;for(const page of pages){page.count=0;page.visible=false;}}
 function add(x,y,z,w,h,color=0xffffff,angle=0){
  const page=pages[Math.floor(used/capacity)]||allocate();
  const c=Math.cos(angle),s=Math.sin(angle);
  matrix.set(w*c,-h*s,0,x, w*s,h*c,0,y, 0,0,1,z, 0,0,0,1);
  page.setMatrixAt(page.count,matrix);
  page.setColorAt(page.count,tint.setHex(color));
  page.count++;used++;
 }
 function finish(){
  for(const page of pages){
   if(!page.count)break;
   page.visible=true;
   for(const field of [page.instanceMatrix,page.instanceColor]){
    field.clearUpdateRanges();field.addUpdateRange(0,page.count*field.itemSize);field.needsUpdate=true;
   }
  }
 }
 // reserve(n): build n pages ahead of play. size(): pages built so far (a rise in play is a new buffer).
 return {begin,add,finish,reserve(n=1){while(pages.length<n)allocate();},size:()=>pages.length,pages};
}
