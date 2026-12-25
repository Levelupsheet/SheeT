// Interface sound for the hub and the flight page (directive V2.0, K-3): which control makes which
// cue is decided in music.js (uiCue, shared with the planet and the race); this file binds that
// to the page once and keeps the voice count down. audio.js supplies the mixer.
import {ABYSS_MUSIC as M} from './music.js';

/** @param {{now:()=>number|null,voice:(layers:readonly any[])=>void}} mixer `now` is null while nothing may sound */
export function createUiSound(mixer){
 const gate=M.createUiGate();
 let unbind=null;
 /** Play a cue by name. A cue inside the gap of the last, or past the voice limit, is dropped.
  *  @param {string} name @returns {boolean} whether it was played */
 function cue(name){
  const layers=M.UI_CUES[name],now=mixer.now();
  if(!layers||now===null||!gate.allow(now,M.cueLength(layers)))return false;
  mixer.voice(layers);
  return true;
 }
 /** Delegated listeners on the document, once. */
 function bind(doc=globalThis.document){
  if(unbind||!doc?.addEventListener)return;
  unbind=M.bindUi(doc,cue);
 }
 return {cue,bind,unbind(){unbind?.();unbind=null;},get voices(){return gate.voices;}};
}
