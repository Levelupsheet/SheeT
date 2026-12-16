import test from 'node:test';
import assert from 'node:assert/strict';
import {readApproach} from '../src/destination.js';

const scene={id:'survey-3',version:2,title:'Survey III',brief:'Ridge · Storms',terrain:'planet-survey'};
const page=(world,asset='planet-survey-abc.webp')=>
 (world?'<meta name="abyss-world" content="'+encodeURIComponent(JSON.stringify(world))+'">':'')+
 '<meta name="abyss-terrain" content="/orbit/assets/'+asset+'">';

test('approach reads the deployed public title and local texture together',()=>{
 assert.deepEqual(readApproach(page(scene)),{scene,terrain:'/orbit/assets/planet-survey-abc.webp'});
 assert.equal(readApproach(page(null,'planet-kestrel-abc.webp')).scene.title,'Kestrel IX');
});
test('an incomplete rollout cannot show the wrong planet or an external surface',()=>{
 assert.throws(()=>readApproach(page(scene,'planet-kestrel-abc.webp')));
 assert.throws(()=>readApproach(page(null)));
 for(const overrides of [{terrain:'../planet-survey'},{id:'other/site'},{title:'<img>'},{version:-1},{brief:''}]){
  assert.throws(()=>readApproach(page({...scene,...overrides})));
 }
});
