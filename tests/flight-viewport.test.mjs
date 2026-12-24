import test from 'node:test';
import assert from 'node:assert/strict';
import {fitCockpit,followViewport} from '../src/flight-viewport.js';

test('a panned or resized phone keeps the dock and HUD within the visible width',()=>{
 for(const [width,height] of [[357.8,635.78],[279.4,482],[693,390]]){
  const fit=fitCockpit({width,height,offsetLeft:12,offsetTop:54});
  assert.equal(fit['--flight-y'],'54px');
  assert.equal(fit['--flight-x'],'12px');
  assert.equal(fit['--flight-height'],Math.floor(height)+'px');
  assert.ok(Math.max(320,parseFloat(fit['--flight-width']))*Number(fit['--flight-fit'])<=width);
 }
 assert.equal(fitCockpit({width:0,height:0}),null);
});
test('viewport changes are batched, refitted on return and detached after a flight',t=>{
 const view=Object.assign(new EventTarget(),{width:390,height:693,offsetLeft:0,offsetTop:0});
 const win=Object.assign(new EventTarget(),{visualViewport:view,matchMedia:()=>({matches:true})});
 const props=new Map(),body={classList:{add(){},remove(){}},style:{setProperty:(k,v)=>props.set(k,v),removeProperty:k=>props.delete(k)}};
 let pending;
 for(const [k,v] of Object.entries({document:{body},window:win,requestAnimationFrame:fn=>{pending=fn;return 1;},cancelAnimationFrame:()=>{pending=null;}})){
  const prev=globalThis[k];globalThis[k]=v;
  t.after(()=>{if(prev===undefined)delete globalThis[k];else globalThis[k]=prev;});
 }
 let fitted=0;
 const stop=followViewport(()=>fitted++);
 assert.equal(props.get('--flight-width'),'390px');
 view.offsetTop=50;view.width=358;view.dispatchEvent(new Event('scroll'));pending();
 assert.equal(props.get('--flight-y'),'50px');
 view.offsetLeft=16;view.dispatchEvent(new Event('scroll'));pending();
 assert.equal(fitted,3);assert.equal(props.get('--flight-x'),'16px');
 view.height=598;win.dispatchEvent(new Event('pageshow'));pending();
 assert.equal(props.get('--flight-height'),'598px');
 stop();view.dispatchEvent(new Event('resize'));assert.equal(pending,null);assert.equal(props.size,0);
});
