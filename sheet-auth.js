import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
const compress=promisify(gzip);
// Forward the trusted internal snapshot directly. Avoid parsing and serializing
// it again on the proxy. Compress only flight data, never tokens or sign-in.
export async function flightResponse(req,res,response){
 const bytes=Buffer.from(await response.arrayBuffer());
 const headers={'Content-Type':'application/json','Cache-Control':'no-store',Vary:'Accept-Encoding'};
 const encoded=bytes.length>1024 && response.status===200 &&
  (req.headers['accept-encoding']||'').split(',').some(v=>/^gzip$/i.test(v.trim()));
 const body=encoded?await compress(bytes,{level:1}):bytes;
 if(encoded)headers['Content-Encoding']='gzip';
 res.writeHead(response.status,headers);res.end(body);
}
import {createHash,randomBytes} from 'node:crypto';
const random=()=>randomBytes(32).toString('base64url');
const hash=value=>createHash('sha256').update(value).digest('base64url');
const valid=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
const guestName='__Host-abyss-guest';
const flowName='__Host-abyss-flow',sessionName='__Host-abyss-session',selectName='__Host-abyss-select-account';
const cookie=(name,value,age)=>name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const read=(req,name)=>(req.headers.cookie??'').split(/;\s*/).find(item=>item.startsWith(name+'='))?.slice(name.length+1);
const reply=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const redirect=(res,to,cookies=[])=>{res.writeHead(303,{Location:to,'Set-Cookie':cookies,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end();};
async function readJson(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return null;
  const parts=[];let size=0;
  for await(const part of req){size+=part.length;if(size>1024)return null;parts.push(part);}
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return null;}
}
export function managedIdentity(env=process.env){
  if(env.PORT==='4323')return {origin:'https://abyss.sheethole.net',broker:'https://onda.sheethole.net',internal:'http://127.0.0.1:4321',earning:env.ABYSS_SP_EARNING==='1'};
  if(env.PORT==='4313')return {origin:'https://abyss-staging.sheethole.net',broker:'https://onda-staging.sheethole.net',internal:'http://127.0.0.1:4311'};
  return null;
}
export function abyssIdentity(config=managedIdentity(),request=fetch){
  return async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),path=url.pathname;
    if(!config)return reply(res,503,{error:'Account service unavailable; guest play is available'});
    const exchange=async(endpoint,method,body,session)=>{
      const headers={Accept:'application/json'};
      if(session)headers.Authorization='Bearer '+session;
      if(body)headers['Content-Type']='application/json';
      return request(config.internal+'/api/auth/sheet/'+endpoint,{method,headers,body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(6000)});
    };
    try{
      if(path==='/api/sheet/login'&&req.method==='GET'){
        const state=random(),verifier=random(),challenge=hash(verifier);
        const selectAccount=url.searchParams.get('select_account')==='1'||read(req,selectName)==='1';
        const params=new URLSearchParams({app:'abyss',state,challenge});
        if(selectAccount)params.set('select_account','1');
        return redirect(res,config.broker+'/api/auth/sheet/authorize?'+params,[cookie(flowName,state+'.'+verifier,600),cookie(selectName,'',0)]);
      }
      if(path==='/api/sheet/callback'&&req.method==='GET'){
        const [state,verifier]=(read(req,flowName)||'').split('.');
        const code=url.searchParams.get('code'),expired=cookie(flowName,'',0);
        if(!valid(state)||!valid(verifier)||!valid(code)||state!==url.searchParams.get('state'))return redirect(res,'/?signin=failed',[expired]);
        const response=await exchange('exchange','POST',{app:'abyss',code,verifier});
        if(!response.ok)return redirect(res,'/?signin=failed',[expired]);
        const data=await response.json();
        if(!valid(data.session))return redirect(res,'/?signin=failed',[expired]);
        const old=read(req,sessionName);
        if(valid(old))await exchange('abyss-profile','DELETE',null,old).catch(()=>{});
        return redirect(res,'/',[expired,cookie(sessionName,data.session,28800)]);
      }
      const session=read(req,sessionName),guest=read(req,guestName);
      const profile=path==='/api/sheet/profile';
      if(config.earning&&!valid(session)&&((profile&&req.method==='GET')||((profile||path==='/api/sheet/authority')&&req.method==='POST'))){
        if(req.method==='POST'&&(req.headers.origin!==config.origin||!valid(guest)))return reply(res,403,{error:'Refresh the hangar.'});
        const input=req.method==='GET'?{action:'profile'}:await readJson(req);
        if(!input||profile&&req.method==='POST'&&input.action!=='roll')return reply(res,400,{error:'Invalid guest request'});
        const token=valid(guest)?guest:random();
        if(!valid(guest)||profile&&req.method==='POST')res.setHeader('Set-Cookie',cookie(guestName,token,2592000));
        const response=await exchange('abyss-guest','POST',input,token);
        if(response.arrayBuffer)return await flightResponse(req,res,response);
        return reply(res,response.status,await response.json());
      }
      if(path==='/api/sheet/profile'&&['GET','POST'].includes(req.method)){
        if(!valid(session))return reply(res,req.method==='GET'?200:401,{signedIn:false,ship:null});
        if(req.method==='POST'&&(req.headers.origin!==config.origin||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return reply(res,403,{error:'Same-origin request required'});
        const body=req.method==='POST'?await readJson(req):undefined;
        if(req.method==='POST'&&!body)return reply(res,400,{error:'Invalid ship'});
        let imported=false;
        if(config.earning&&valid(guest)&&req.method==='GET'){
          const transfer=await exchange('abyss-profile','POST',{action:'linkGuest',guest},session);
          if(transfer.ok){imported=!!(await transfer.json()).imported;res.setHeader('Set-Cookie',cookie(guestName,'',0));}
          else if(transfer.status!==401)return reply(res,503,{error:'Retry guest sync'});
        }
        const response=await exchange('abyss-profile',req.method,body,session);
        if(imported&&response.ok)return reply(res,200,{...await response.json(),imported:true});
        if(response.status===401&&req.method==='GET'){
          res.setHeader('Set-Cookie',cookie(sessionName,'',0));
          if(config.earning){
            const token=valid(guest)?guest:random();
            res.setHeader('Set-Cookie',[cookie(sessionName,'',0),cookie(guestName,token,2592000)]);
            const result=await exchange('abyss-guest','POST',{action:'profile'},token);
            return reply(res,result.status,await result.json());
          }
          return reply(res,200,{signedIn:false,ship:null});
        }
        return reply(res,response.status,await response.json());
      }
      if(path==='/api/sheet/authority'&&req.method==='POST'){
        if(config.origin!=='https://abyss-staging.sheethole.net'&&!config.earning)return reply(res,404,{error:'Unavailable'});
        if(!valid(session))return reply(res,401,{error:'Sign in first'});
        if(req.headers.origin!==config.origin||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return reply(res,403,{error:'Same-origin request required'});
        const body=await readJson(req);
        if(!body)return reply(res,400,{error:'Invalid input'});
        const response=await exchange('abyss-authority','POST',body,session);
        if(['input','wing','watch','planet','sortie'].includes(body.action)&&response.arrayBuffer)return await flightResponse(req,res,response);
        return reply(res,response.status,await response.json());
      }
      if(path==='/api/sheet/practice')return reply(res,410,{error:'Score submission retired'});
      if(path==='/api/sheet/logout'&&req.method==='POST'){
        if(req.headers.origin!==config.origin||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')return reply(res,403,{error:'Same-origin request required'});
        if(valid(session)){
          const upstream=await exchange('abyss-profile','DELETE',null,session);
          if(!upstream.ok)return reply(res,503,{error:'Could not sign out; retry'});
        }
        return redirect(res,'/',[cookie(sessionName,'',0),cookie(flowName,'',0),cookie(selectName,'1',28800)]);
      }
      return reply(res,404,{error:'Unavailable'});
    }catch{return path==='/api/sheet/callback'?redirect(res,'/?signin=failed',[cookie(flowName,'',0)]):reply(res,503,{error:'Account service unavailable; guest play is available'});}
  };
}
