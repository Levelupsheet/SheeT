import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
test('guest process serves the game and retires legacy account operations', async t => {
  const child = spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const [line] = await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const url = 'http://127.0.0.1:' + JSON.parse(line).port;
  const home = await fetch(url);
  assert.match(await home.text(), /Guest play/);
  assert.match(home.headers.get('content-security-policy'), /script-src-attr 'none'/);
  for (const path of ['/api/google-login','/api/save-user-wallet','/api/claim-ship','/api/user-claims/example']) {
    for (const method of ['GET','POST']) assert.equal((await fetch(url+path,{method})).status,410);
  }
  for (const path of ['/Sheet.html','/index.html','/server.js','/Sounds/updated_game_external_audio.html']) {
    assert.equal((await fetch(url + path)).status,404);
  }
  assert.equal((await fetch(url+'/healthz')).status,200);
});

test('public package contains only generated game media and no legacy soundtrack', async t => {
  const child = spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','inherit']});
  t.after(()=>child.kill());
  const [line] = await once(child.stdout,'data',{signal:AbortSignal.timeout(5000)});
  const url = 'http://127.0.0.1:' + JSON.parse(line).port;
  for (let i=1;i<=6;i++) {
    const response=await fetch(url+'/Levels/stage'+i+'.svg');
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),'image/svg+xml');
  }
  for(let i=1;i<=3;i++) for(const color of ['red','green','blue','orange','purple']){
    assert.equal((await fetch(url+'/Sprites/playerShip'+i+'_'+color+'.svg')).status,200);
  }
  const audio=await fetch(url+'/Sounds/abyss-theme.wav');
  assert.equal(audio.headers.get('content-type'),'audio/wav');
  assert.equal(Buffer.from(await audio.arrayBuffer()).subarray(0,4).toString(),'RIFF');
  for(const path of ['/Sounds/Sonic.mp4','/Levels/Background.gif','/Sprites/playerShip1_green.jpg','/Sprites/METEORITE-ELEMENTONLY-s.gif']){
    assert.equal((await fetch(url+path)).status,404);
  }
});
