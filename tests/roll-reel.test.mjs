import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The roll is presentation only. These checks pin the promises it makes to the pilot (owner's
// decisions, DECISIONS.md "Q-2 drop rates"; directive V2.0 B-5).
const reveal=readFileSync(new URL('../src/ship-reveal.js',import.meta.url),'utf8');
const styles=readFileSync(new URL('../src/ship-reveal.css',import.meta.url),'utf8');
const selector=readFileSync(new URL('../src/shipSelector.js',import.meta.url),'utf8');
globalThis.matchMedia??=()=>({matches:true});
globalThis.document??={getElementById:()=>null,createElement:()=>({})};
const {tierChances,buildReel,drawHull,stopOffset,REEL}=await import('../src/ship-reveal.js');

const FREE={red:10,green:6,blue:3,orange:1,purple:1},BOOSTED={red:4,green:4,blue:6,orange:4,purple:3};
const ORDER=['red','green','blue','orange','purple'];
// The server's rule: the rarity first, then one hull of that rarity the pilot does not own.
const pool=(weights,taken=[])=>Object.entries(weights).flatMap(([color,weight])=>{
 const open=[1,2,3].filter(n=>!taken.some(t=>t.shipNum===n&&t.color===color));
 return open.map(shipNum=>({ship:{shipNum,color,image:shipNum+color},weight:weight/open.length}));
});
function seeded(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// Pearson's statistic of observed counts against expected shares.
const chi=(seen,shares,n)=>Object.keys(shares).reduce((sum,k)=>sum+((seen[k]||0)-shares[k]*n)**2/(shares[k]*n),0);

test('the reel odds are the server weights: rarity first, then an unowned hull of that rarity',()=>{
 const all=tierChances(pool(FREE));
 assert.equal(Math.round(all.red*1000),476);assert.equal(Math.round(all.green*1000),286);
 assert.equal(Math.round(all.blue*1000),143);assert.equal(Math.round(all.orange*1000),48);assert.equal(Math.round(all.purple*1000),48);
 // Owning two of three hulls in a tier does not lower that tier's chance; owning all three removes it.
 const some=tierChances(pool(FREE,[{shipNum:1,color:'red'},{shipNum:2,color:'red'}]));
 assert.equal(Math.round(some.red*1000),476);
 const none=tierChances(pool(FREE,[1,2,3].map(shipNum=>({shipNum,color:'red'}))));
 assert.equal(none.red,undefined);assert.equal(Math.round(none.green*1000),545);
 assert.match(selector,/FREE_ROLL=\{red:10,green:6,blue:3,orange:1,purple:1\},BOOSTED_ROLL=\{red:4,green:4,blue:6,orange:4,purple:3\}/);
});

test('over 5,000 reels the reel lands on the result it was given, every time',()=>{
 for(const weights of [FREE,BOOSTED]){
  const p=pool(weights),random=seeded(20261225);
  for(let i=0;i<5000;i++){
   // Every hull in turn is the result, whatever the reel would have liked.
   const result=p[i%p.length].ship,cells=buildReel(p,result,random);
   assert.equal(cells.length,REEL.COUNT);
   assert.equal(cells[REEL.WIN],result);
  }
 }
});

test('fairness: the cells beside the stop follow the same distribution as any other cell (no near miss)',()=>{
 for(const [label,weights] of [['free',FREE],['boosted',BOOSTED]]){
  const p=pool(weights),shares=tierChances(p),random=seeded(7),resultRandom=seeded(99);
  const hullShare=Object.fromEntries(p.map(x=>[x.ship.image,x.weight/p.reduce((n,y)=>n+y.weight,0)]));
  const N=5000,beside={},besideHull={},elsewhere={},rarerBeside={n:0,hit:0},rarerElsewhere={n:0,hit:0};
  let others=0;
  for(let i=0;i<N;i++){
   const result=drawHull(p,resultRandom),cells=buildReel(p,result,random),rank=ORDER.indexOf(result.color);
   cells.forEach((cell,at)=>{
    if(at===REEL.WIN)return;
    const near=Math.abs(at-REEL.WIN)===1,rarer=ORDER.indexOf(cell.color)>rank;
    if(near){beside[cell.color]=(beside[cell.color]||0)+1;besideHull[cell.image]=(besideHull[cell.image]||0)+1;rarerBeside.n++;rarerBeside.hit+=rarer;}
    else{elsewhere[cell.color]=(elsewhere[cell.color]||0)+1;others++;rarerElsewhere.n++;rarerElsewhere.hit+=rarer;}
   });
  }
  // Against the weights themselves. Critical values at p = 0.001: 18.47 (4 degrees of freedom), 36.12 (14).
  assert.ok(chi(beside,shares,2*N)<18.47,label+' rarity beside the stop: '+chi(beside,shares,2*N).toFixed(2));
  assert.ok(chi(besideHull,hullShare,2*N)<36.12,label+' hull beside the stop: '+chi(besideHull,hullShare,2*N).toFixed(2));
  assert.ok(chi(elsewhere,shares,others)<18.47,label+' rarity elsewhere: '+chi(elsewhere,shares,others).toFixed(2));
  // And against each other: how often a neighbour is rarer than the result, beside the stop and
  // anywhere else on the strip, within one and a half points.
  const a=rarerBeside.hit/rarerBeside.n,b=rarerElsewhere.hit/rarerElsewhere.n;
  assert.ok(Math.abs(a-b)<.015,label+' rarer beside '+a.toFixed(4)+' elsewhere '+b.toFixed(4));
  for(const color of ORDER)assert.ok(Math.abs((beside[color]||0)/(2*N)-(elsewhere[color]||0)/others)<.02,label+' '+color);
 }
});

test('a cell is one draw from the pool and nothing else: no rule looks at the result, a neighbour or the place',()=>{
 const body=reveal.slice(reveal.indexOf('export function buildReel'),reveal.indexOf('export const stopOffset'));
 assert.match(body,/cells\.push\(i===REEL\.WIN\?ship:drawHull\(pool,random\)\)/);
 assert.doesNotMatch(body,/tries|last|WIN[-+]1|rarer|rank/);
 assert.doesNotMatch(reveal,/near.?miss/i);
 // The mark rests inside the winning card, never near its edge, and by a uniform draw.
 const random=seeded(3);let sum=0;
 for(let i=0;i<5000;i++){const v=stopOffset(random);assert.ok(Math.abs(v)<=.2);sum+=v;}
 assert.ok(Math.abs(sum/5000)<.01);
 // The reel turns for the same time whatever it lands on.
 assert.match(reveal,/duration:SPIN,/);
});

test('the roll never draws the prize and never writes to the profile',()=>{
 assert.doesNotMatch(reveal,/fetch\(|shipAction|localStorage/);
 assert.doesNotMatch(reveal,/Math\.random\(\)/);
});

test('no percentage or odds on the roll; one Drop rates card in the field guide',()=>{
 assert.doesNotMatch(reveal,/reveal-odds|percent\(|chance'|%'|toFixed\(1\)\+'%/);
 assert.doesNotMatch(styles,/reveal-odds/);
 const guide=readFileSync(new URL('../src/field-guide.js',import.meta.url),'utf8');
 assert.equal(guide.match(/'Drop rates'/g).length,1);
 assert.match(selector,/const odds=\(\)=>'Drop rates are in the field guide\.'/);
});

test('a hull is never shown before its picture: the reel needs every picture, the nameplate waits for its hull',()=>{
 assert.match(reveal,/spin=pictured\(ship\)&&pool\.every\(p=>pictured\(p\.ship\)\)/);
 assert.match(reveal,/await hullReady\(control\.skipped\?2500:8000\)/);
 // The hangar asks for the whole catalogue when it opens, and each picture is tried three times.
 assert.match(selector,/prepareReveal\(catalogue\(\)\)/);
 assert.match(reveal,/for\(let turn=0;turn<3&&!entry\.ok;turn\+\+\)/);
});

test('every roll path hands the reel its own odds and its next actions; reduced motion has no reel',()=>{
 assert.match(selector,/revealHull\(findShip\(guestData\.ship\),'Guest roll',rollPool\(FREE_ROLL\),\{/);
 assert.match(selector,/revealHull\(rolled,'First ship',rollPool\(FREE_ROLL\),\{/);
 assert.match(selector,/const reelPool=rollPool\(BOOSTED_ROLL,ownedShips\);\s*try\{\s*const data=await shipAction\('respin'/);
 assert.match(selector,/revealHull\(saved,'Boosted roll',reelPool,\{/);
 assert.match(selector,/revealHull\(findShip\(receipt\.ship\),'Free replacement',reelPool,\{/);
 assert.match(reveal,/let spin=!still&&pool\?\.length>1/);
 // Rolling again from the nameplate goes through the same question as the hangar's button.
 assert.match(selector,/if\(next==='again'&&guest&&!signedIn\)void rollGuest\(\)/);
 assert.match(selector,/askPilot\('Replace '\+hullName\(guestShip\)\+'\?'/);
});
