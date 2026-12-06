import test from 'node:test';import assert from 'node:assert/strict';import {abyssIdentity} from '../sheet-auth.js';
function res(){return {writeHead(status,headers){this.status=status;this.headers=headers;},end(){}};}
test('explicit login and next login after logout request account selection, ordinary portal launch preserves SSO',async()=>{
 const config={origin:'https://abyss.sheethole.net',broker:'https://onda.sheethole.net',internal:'http://127.0.0.1:4321'};
 const handler=abyssIdentity(config,async()=>({ok:true}));
 let r=res();await handler({url:'/api/sheet/login',method:'GET',headers:{}},r);
 assert.equal(new URL(r.headers.Location).searchParams.get('select_account'),null);
 r=res();await handler({url:'/api/sheet/login?select_account=1',method:'GET',headers:{}},r);
 assert.equal(new URL(r.headers.Location).searchParams.get('select_account'),'1');
 r=res();await handler({url:'/api/sheet/logout',method:'POST',headers:{origin:config.origin,cookie:'__Host-abyss-session='+'a'.repeat(43)}},r);
 assert.equal(r.status,303);assert.ok(r.headers['Set-Cookie'].some(c=>c.startsWith('__Host-abyss-select-account=1;')));
 r=res();await handler({url:'/api/sheet/login',method:'GET',headers:{cookie:'__Host-abyss-select-account=1'}},r);
 assert.equal(new URL(r.headers.Location).searchParams.get('select_account'),'1');
 assert.ok(r.headers['Set-Cookie'].some(c=>c.startsWith('__Host-abyss-select-account=;')));
});
