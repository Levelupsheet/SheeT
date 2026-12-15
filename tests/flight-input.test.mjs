import test from 'node:test';
import assert from 'node:assert/strict';
import {createControls} from '../src/controls.js';

class Surface extends EventTarget {
 classList={add(){},remove(){}};
 style={setProperty(){}};
 getElementById(){return null;}
 closest(){return null;}
 emit(type,fields={}) {
  const e=Object.assign(new Event(type,{cancelable:true}),fields);
  this.dispatchEvent(e);return e.defaultPrevented;
 }
}

function harness(t){
 const canvas=new Surface(),fireButton=new Surface(),extractButton=new Surface();
 const pad={axes:[0,0],buttons:Array.from({length:10},()=>({pressed:false}))};
 const state={paused:false,activations:0,disconnects:0,pads:[pad]};
 const stubs={window:new Surface(),document:new Surface(),requestAnimationFrame:()=>1,cancelAnimationFrame(){},
  navigator:{getGamepads:()=>state.pads}};
 for(const [key,value] of Object.entries(stubs)){
  const prior=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,value});
  t.after(()=>{if(prior)Object.defineProperty(globalThis,key,prior);else delete globalThis[key];});
 }
 const controls=createControls({canvas,fireButton,extractButton,blocked:()=>state.paused,
  onExtractHold:()=>state.activations++,onPause:()=>state.paused=!state.paused,onDisconnect:()=>state.disconnects++});
 t.after(()=>controls.dispose());
 return {controls,canvas,fireButton,extractButton,pad,state};
}

test('idle controller and unrelated pointer release do not interrupt keyboard extraction',async t=>{
 const {controls,extractButton,state}=harness(t);
 window.emit('keydown',{code:'KeyE'});
 controls.input();
 extractButton.emit('pointerup',{pointerId:42});
 await new Promise(done=>setTimeout(done,705));
 assert.equal(state.activations,1);
 assert.equal(controls.input(true).extract,true);
 window.emit('blur');
 assert.equal(controls.input().extract,undefined);
});
test('unplug and revoked gamepad access cancel pending holds, including between frames',async t=>{
 const {controls,state,pad}=harness(t);
 pad.buttons[3].pressed=true;controls.input();
 window.emit('gamepaddisconnected');
 assert.equal(state.disconnects,1);
 controls.input();
 navigator.getGamepads=()=>{throw new Error('denied');};
 await new Promise(done=>setTimeout(done,705));
 assert.equal(state.activations,0);
 window.emit('keydown',{code:'Space'});
 assert.equal(controls.input().fire,true);
});
test('independent fire fingers, scoped zoom, and Start rising edge during pause',t=>{
 const {controls,canvas,fireButton,pad,state}=harness(t);
 fireButton.emit('pointerdown',{pointerId:2});fireButton.emit('pointerdown',{pointerId:3});
 fireButton.emit('pointercancel',{pointerId:2});assert.ok(controls.input().fire);
 fireButton.emit('lostpointercapture',{pointerId:3});assert.ok(!controls.input().fire);
 assert.equal(document.emit('dblclick'),false);
 document.closest=()=>canvas;assert.equal(document.emit('dblclick'),true);
 pad.buttons[9].pressed=true;pad.buttons[0].pressed=true;pad.axes[0]=1;
 controls.pollMenu();controls.pollMenu();assert.ok(state.paused);
 assert.deepEqual(controls.input(),{dx:0,dy:0,fire:false});
 pad.buttons[9].pressed=false;controls.pollMenu();pad.buttons[9].pressed=true;controls.pollMenu();
 assert.deepEqual(controls.input(),{dx:1,dy:0,fire:true});
});
