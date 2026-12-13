import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
test('game process serves the live sign-in screen and retires legacy account operations', async t => {
  const child = spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const [line] = await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const url = 'http://127.0.0.1:' + JSON.parse(line).port;
  const home = await fetch(url);
  assert.equal(home.status,200);
  const html=await home.text();
  assert.match(html, /id="play-mode">Live flights</);
  assert.match(html, /Sign in to fly and earn SP/);
  assert.doesNotMatch(html, /Guest play|practice flight/i);
  assert.match(home.headers.get('content-security-policy'), /script-src-attr 'none'/);
  for (const path of ['/api/google-login','/api/save-user-wallet','/api/claim-ship','/api/user-claims/example']) {
    for (const method of ['GET','POST']) assert.equal((await fetch(url+path,{method})).status,410);
  }
  for (const path of ['/Sheet.html','/index.html','/server.js','/Sounds/updated_game_external_audio.html']) {
    assert.equal((await fetch(url + path)).status,404);
  }
  assert.equal((await fetch(url+'/healthz')).status,200);
});


test('guest package preserves purchased game artwork, levels and audio', async t => {
  const child = spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const [line]=await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const url='http://127.0.0.1:'+JSON.parse(line).port;
  for(const name of ['Background.gif','Background1.gif','Background2.gif','background3.gif','background4.gif','background5.gif']){
    const response=await fetch(url+'/Levels/'+name,{method:'HEAD'});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),'image/gif');
  }
  for(let i=1;i<=3;i++) for(const color of ['red','green','blue','orange','purple']){
    const extension=i===1&&color==='green'?'jpg':'png';
    assert.equal((await fetch(url+'/Sprites/playerShip'+i+'_'+color+'.'+extension,{method:'HEAD'})).status,200);
  }
  for(const name of ['enemyGreen5.png','enemyBlue5.png','enemyRed5.png','enemyBlack5.png','METEORITE-ELEMENTONLY-s.gif']){
    assert.equal((await fetch(url+'/Sprites/'+name,{method:'HEAD'})).status,200);
  }
  assert.equal((await fetch(url+'/Sounds/Sonic.mp4',{method:'HEAD'})).status,404);
  for(const name of ['sfx_laser1.ogg','sfx_lose.ogg','sfx_shieldDown.ogg','sfx_shieldUp.ogg']){
    assert.equal((await fetch(url+'/Sounds/'+name,{method:'HEAD'})).headers.get('content-type'),'audio/ogg');
  }
  for(const path of ['/Sounds/updated_game_external_audio.html','/assets/Science.mp4','/black-hole-dark-space-1-moewalls-com.mp4']){
    assert.equal((await fetch(url+path)).status,404);
  }
});

test('optimized stage videos and posters are served, including Safari byte ranges', async t => {
  const child = spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const [line]=await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const url='http://127.0.0.1:'+JSON.parse(line).port;
  for(let level=1;level<=5;level++){
    const video=url+'/Levels/stage'+level+'.mp4';
    const response=await fetch(video,{headers:{Range:'bytes=0-15'}});
    assert.equal(response.status,206);
    assert.equal(response.headers.get('content-type'),'video/mp4');
    assert.equal(response.headers.get('accept-ranges'),'bytes');
    assert.match(response.headers.get('content-range'),/^bytes 0-15\/[0-9]+$/);
    assert.equal((await response.arrayBuffer()).byteLength,16);
    assert.equal((await fetch(video,{headers:{Range:'bytes=999999999-'}})).status,416);
    assert.equal((await fetch(url+'/Levels/stage'+level+'.jpg',{method:'HEAD'})).status,200);
    const suffix=await fetch(video,{headers:{Range:'bytes=-8'}});
    assert.equal(suffix.status,206);
    assert.equal((await suffix.arrayBuffer()).byteLength,8);
  }
  assert.equal((await fetch(url+'/Sprites/rogue-optimized.gif',{method:'HEAD'})).status,200);
  assert.equal((await fetch(url+'/Sounds/Sonic-audio.mp4',{method:'HEAD'})).status,404);
});

test('predecoded weapon effects are available as same-origin AAC media',async t=>{
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
 t.after(()=>child.kill());const [line]=await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
 const url='http://127.0.0.1:'+JSON.parse(line).port;
 const home=await fetch(url);assert.match(home.headers.get('content-security-policy'),/connect-src 'self'/);
 for(const name of ['laser1','lose','shieldDown','shieldUp']){
  const response=await fetch(url+'/Sounds/sfx_'+name+'.mp4');
  assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'audio/mp4');
  assert((await response.arrayBuffer()).byteLength>100);
 }
});
