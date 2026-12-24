import test from 'node:test';
import assert from 'node:assert/strict';
import {guardTouch} from '../src/touch-guard.js';

// A tiny page: a play surface, a held control, a click button, a text field and a link.
function page(){
 const handlers=new Map(),clicks=[];
 const node=(kinds,extra={})=>({kinds,disabled:false,hidden:false,isConnected:true,...extra,
  closest(selector){return selector.split(',').some(s=>kinds.includes(s.trim()))?this:null;},
  dispatchEvent(event){clicks.push({target:this,detail:event.detail});return true;}});
 const els={canvas:node(['canvas']),fire:node(['button','[role=button]','#dock']),pause:node(['button','[role=button]']),
  field:node(['input']),link:node(['a[href]']),text:node([])};
 const root={addEventListener(type,fn){handlers.set(type,fn);},removeEventListener(type){handlers.delete(type);}};
 let under=null;
 globalThis.document={elementFromPoint:()=>under};
 globalThis.window={};
 globalThis.MouseEvent=class{constructor(type,init){Object.assign(this,{type},init);}};
 const touch=(type,target,{x=100,y=100,t=0,id=1,fingers=1,cancelable=true}={})=>{
  const event={type,target,timeStamp:t,cancelable,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},
   changedTouches:[{identifier:id,clientX:x,clientY:y}],touches:type==='touchstart'?Array.from({length:fingers},(_,i)=>({identifier:id+i})):[]};
  handlers.get(type)?.(event);return event;
 };
 return {els,root,handlers,clicks,touch,setUnder:el=>{under=el;}};
}

test('the play surface and held controls never hand a touch to the browser',()=>{
 const {els,root,touch,clicks}=page();
 guardTouch({root,held:'canvas,#dock'});
 assert.equal(touch('touchstart',els.canvas).defaultPrevented,true,'no loupe or zoom can start on the canvas');
 assert.equal(touch('touchstart',els.fire).defaultPrevented,true,'holding Fire or Gas is never a text press');
 touch('touchend',els.fire,{t:50});
 assert.equal(clicks.length,0,'held controls act on pointer events: no click is synthesized');
});

test('a double tap on a button is cancelled and still counts as one tap',()=>{
 const {els,root,touch,clicks,setUnder}=page();
 guardTouch({root,held:'canvas,#dock'});
 setUnder(els.pause);
 assert.equal(touch('touchstart',els.pause,{t:1000}).defaultPrevented,false,'a first tap stays native');
 touch('touchend',els.pause,{t:1080});
 assert.equal(clicks.length,0,'the browser delivers the first click itself');
 const second=touch('touchstart',els.pause,{t:1250});
 assert.equal(second.defaultPrevented,true,'the second tap is what opens the magnifier');
 touch('touchend',els.pause,{t:1320});
 assert.deepEqual(clicks.map(c=>[c.target===els.pause,c.detail]),[[true,1]],'exactly one click replaces the one iOS drops');
 // A slow second tap is an ordinary tap again.
 assert.equal(touch('touchstart',els.pause,{t:3000}).defaultPrevented,false);
});

test('a cancelled tap that slides away, lifts elsewhere or lands on a disabled button does nothing',()=>{
 const {els,root,touch,clicks,setUnder}=page();
 guardTouch({root,held:'canvas'});
 let clock=0;
 const twice=(type,end={},prepare=()=>{})=>{
  clock+=5000;
  touch('touchstart',els.pause,{t:clock});touch('touchend',els.pause,{t:clock+40});
  assert.equal(touch('touchstart',els.pause,{t:clock+200}).defaultPrevented,true);prepare();touch(type,els.pause,{t:clock+260,...end});
 };
 setUnder(els.pause);
 twice('touchend',{x:160});assert.equal(clicks.length,0,'moved too far');
 setUnder(els.text);
 twice('touchend');assert.equal(clicks.length,0,'another element is under the finger');
 setUnder(els.pause);
 twice('touchcancel');assert.equal(clicks.length,0,'the system took the touch');
 twice('touchend',{},()=>{els.pause.disabled=true;});assert.equal(clicks.length,0,'disabled while pressed');
 els.pause.disabled=false;
 twice('touchend');assert.equal(clicks.length,1,'and the plain case still taps');
});

test('fields, links and a second finger keep their native behaviour where it is safe',()=>{
 const {els,root,touch}=page();
 guardTouch({root,held:'canvas'});
 touch('touchstart',els.field,{t:0});touch('touchend',els.field,{t:40});
 assert.equal(touch('touchstart',els.field,{t:150}).defaultPrevented,false,'a text field can still be double tapped to edit');
 assert.equal(touch('touchstart',els.link,{t:160}).defaultPrevented,false);
 assert.equal(touch('touchstart',els.text,{t:5000,fingers:2}).defaultPrevented,true,'two fingers never pinch-zoom the game');
 assert.equal(touch('touchstart',els.text,{t:9000,cancelable:false}).defaultPrevented,false,'a scroll already under way is left alone');
 // Two quick flicks in different places are scrolling, not a double tap.
 touch('touchstart',els.text,{t:10000,x:200,y:600});touch('touchend',els.text,{t:10100,x:200,y:300});
 assert.equal(touch('touchstart',els.text,{t:10250,x:200,y:600}).defaultPrevented,false);
});

test('gestures, double clicks, selection and the callout are refused; the guard can be removed and paused',()=>{
 const {els,root,handlers,touch}=page();
 let live=true;
 const off=guardTouch({root,held:'canvas',live:()=>live});
 for(const type of ['gesturestart','gesturechange','gestureend','dblclick','selectstart','contextmenu']){
  const event={type,target:els.text,cancelable:true,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};
  handlers.get(type)(event);assert.equal(event.defaultPrevented,true,type);
  const field={...event,target:els.field,defaultPrevented:false};
  handlers.get(type)(field);assert.equal(field.defaultPrevented,false,type+' inside a field');
 }
 live=false;
 assert.equal(touch('touchstart',els.canvas).defaultPrevented,false,'switched off outside play when asked');
 off();
 assert.equal(handlers.size,0);
});
