import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {randomBytes,createHash} from 'node:crypto';
import {abyssIdentity,managedIdentity} from '../sheet-auth.js';
const random=()=>randomBytes(32).toString('base64url');
test('Abyss handoff requires state and verifier, sets host-only session and permits only same-origin saves',async()=>{
 const config=managedIdentity({PORT:'4323'});
 let calls=[];const session=random();
 const auth=abyssIdentity(config,async(url,options)=>{
  calls.push({url,options});
  if(url.endsWith('/exchange'))return Response.json({session});
  if(options.method==='POST')return Response.json({ship:JSON.parse(options.body)});
  return Response.json({signedIn:true,ship:{shipNum:2,color:'red'}});
 });
 const invoke=async(path,method='GET',headers={},data)=>{
  const req=Readable.from(data?[Buffer.from(JSON.stringify(data))]:[]);req.url=path;req.method=method;
  req.headers={...headers,...(data?{'content-type':'application/json'}:{})};
  const response={writeHead(status,headers){this.status=status;this.headers=headers},end(body){this.body=body?JSON.parse(body):undefined}};
  await auth(req,response);return response;
 };
 const login=await invoke('/api/sheet/login');
 const flow=login.headers['Set-Cookie'][0].split(';')[0];
 assert.match(login.headers['Set-Cookie'][0],/Secure; HttpOnly; SameSite=Lax/);
 const authorize=new URL(login.headers.Location), [state,verifier]=flow.split('=')[1].split('.');
 assert.equal(authorize.searchParams.get('challenge'),createHash('sha256').update(verifier).digest('base64url'));
 const code=random();
 assert.equal((await invoke('/api/sheet/callback?code='+code+'&state='+random(),'GET',{cookie:flow})).headers.Location,'/?signin=failed');
 assert.equal(calls.length,0);
 const callback=await invoke('/api/sheet/callback?code='+code+'&state='+state,'GET',{cookie:flow});
 const cookie=callback.headers['Set-Cookie'][1].split(';')[0];
 assert.equal(cookie,'__Host-abyss-session='+session);
 assert.deepEqual(JSON.parse(calls[0].options.body),{app:'abyss',code,verifier});
 assert.equal((await invoke('/api/sheet/profile','POST',{cookie,origin:'https://evil.example'},{shipNum:2,color:'red'})).status,403);
 assert.equal((await invoke('/api/sheet/profile','POST',{cookie,origin:config.origin},{shipNum:2,color:'red'})).status,200);
 assert.equal((await invoke('/api/sheet/profile','GET',{cookie})).body.signedIn,true);
 assert.equal((await invoke('/api/sheet/logout','POST',{cookie,origin:config.origin})).status,303);
 assert.equal((await invoke('/api/sheet/profile','GET')).body.signedIn,false);
});
