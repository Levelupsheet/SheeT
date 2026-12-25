"""Loopback only: photographs the end-of-flight debrief and the hub sheets of a TEST build
(`vite build --mode test`), served statically. No account is contacted: /api/sheet/profile is
routed to a signed-out answer or to a synthetic member.
  ABYSS_URL    the build (default http://127.0.0.1:8063)
  CAPTURE_DIR  where the pictures go
  ONLY         comma list of parts to run: played,states,sheets,toast (default all)
Played flights end through the game itself (hold to extract, the clock, the hull); the other
states are drawn by the test build's own report hook (globalThis.__debrief)."""
from pathlib import Path
import os,re,json
from playwright.sync_api import sync_playwright
out=Path(os.getenv('CAPTURE_DIR','/tmp/debrief'));out.mkdir(exist_ok=True,parents=True)
base=os.getenv('ABYSS_URL','http://127.0.0.1:8063').rstrip('/')
only=set(filter(None,os.getenv('ONLY','played,states,sheets,toast').split(',')))
rules=re.search(r"RULES_VERSION='([^']+)'",(Path(__file__).parent.parent/'src'/'abyss-simulation.js').read_text(encoding='utf-8')).group(1)
flags=os.getenv('CHROMIUM_ARGS','--enable-unsafe-swiftshader --use-angle=swiftshader').split()
SIZES={'phone':dict(viewport={'width':390,'height':844},is_mobile=True,has_touch=True),
       'wide':dict(viewport={'width':1600,'height':900}),
       'land':dict(viewport={'width':844,'height':390},is_mobile=True,has_touch=True)}
problems=[]
BOARD=dict(factions=[dict(id='concord',name='The Concord',creed='Order through unity. The Concord charts the Abyss and holds what it maps.'),
  dict(id='dominion',name='The Dominion',creed='Strength takes the dark. The Dominion claims every sector it can hold.')],
 standings=[dict(id='concord',name='The Concord',total=48200,level=7,levelInto=1200,levelNeed=4000,nextTypeLevel=10),
  dict(id='dominion',name='The Dominion',total=39650,level=6,levelInto=2650,levelNeed=3500,nextTypeLevel=10)],
 pilots=[dict(rank=1,pilot='Vex Arlen',faction='concord',value=9200),dict(rank=2,pilot='A pilot with a very long call sign indeed',faction='dominion',value=8100),dict(rank=3,pilot='Test pilot',faction='concord',value=640)])
def member_profile(xp=16900,level=12,damage=2,pledged=True):
 h=dict(level=level,cost=24,damage=damage,xp=xp,next=125*(level+1)*level,stage=3,gear=2,saved=True,chrono=False)
 pilot=dict(shipNum=1,color='green',progress=h)
 second=dict(shipNum=2,color='blue',progress=dict(h,level=5,stage=2,xp=2800,next=3750,damage=0))
 return dict(signedIn=True,rewardsEnabled=True,encounters=True,rerollPrice=50,rerollsEnabled=True,rulesVersion=rules,shards=9343,warps=1,
  displayName='Test pilot',ship=pilot,ownedShips=[pilot,second],pointsBalance=89,factions=BOARD,
  faction=dict(id='concord',name='The Concord',contributed=640) if pledged else None,vault=dict(crystals=3,fxp=160) if pledged else dict(crystals=0,fxp=0))

def open_page(browser,size,member=None,motion='no-preference',query='render=3d'):
 ctx=browser.new_context(reduced_motion=motion,**SIZES[size])
 # Nothing leaves the loopback: any other address (the Universe link) is answered here.
 ctx.route(re.compile(r'^https?://(?!127\.0\.0\.1[:/])'),lambda r:r.fulfill(status=200,content_type='text/html',body='<title>outside the test</title>'))
 p=ctx.new_page();p.set_default_timeout(30000)
 errors=[]
 p.on('pageerror',lambda e:errors.append('pageerror '+str(e)[:300]))
 p.on('console',lambda m:errors.append('console '+m.text[:300]) if m.type=='error' and 'api/' not in m.text and 'Failed to load resource' not in m.text else None)
 state=dict(profile=member)
 def serve(route):
  if state['profile'] is None:return route.fulfill(json=dict(signedIn=False))
  if route.request.method=='POST':return route.fulfill(status=503,json=dict(error='Synthetic profile: no writes'))
  route.fulfill(json=state['profile'])
 p.route('**/api/sheet/profile',serve)
 p.route('**/api/**',lambda r:r.fallback() if r.request.url.endswith('/api/sheet/profile') else r.fulfill(status=503,json=dict(error='offline')))
 p.goto(base+'/SheeTyGame.html?'+query)
 return ctx,p,errors,state

def shot(p,name,errors=None):
 p.wait_for_timeout(1300 if name.startswith(('rest-','reduced-')) else 260)
 facts=p.evaluate("""()=>{const t=document.body.innerText;const r=document.querySelector('#flightReport:not([hidden])');
  const clipped=[];if(r)for(const e of r.querySelectorAll('button,.ak-stat__value,.debrief__title,.debrief-step b,.ak-item__name')){
   if(e.offsetParent&&(e.scrollWidth>e.clientWidth+1))clipped.push(e.textContent.slice(0,30));}
  return {w:innerWidth,sw:document.documentElement.scrollWidth,bad:/undefined|NaN/.test(r?r.innerText:t),clipped}}""")
 p.screenshot(path=str(out/(name+'.jpg')),quality=88,type='jpeg')
 note=''
 if facts['sw']>facts['w']:note+=' OVERFLOW-X'
 if facts['bad']:note+=' UNDEFINED/NAN'
 if facts['clipped']:note+=' CLIPPED '+json.dumps(facts['clipped'])
 if note:problems.append(name+note)
 print(name,note or 'ok',flush=True)

def to_hangar(p):
 """A new guest: pilot, first roll, then the hangar with Launch."""
 p.locator('#step-confirm:enabled').wait_for();p.locator('#step-confirm').click()
 p.locator('#step-title:has-text("Roll your first ship")').wait_for();p.locator('#step-confirm').click()
 # The roll ends on its nameplate and waits for the pilot to keep the ship.
 p.locator('dialog.hull-reel .reveal-actions .ak-btn--primary').click(timeout=45000)
 p.locator('#startButton:visible').wait_for(timeout=45000)

def launch(p):
 p.locator('#startButton').click()
 try:
  p.locator('#briefing[open]').wait_for(timeout=4000);p.locator('#briefing-skip').click()
 except Exception:pass
 p.wait_for_selector('body.playing',state='attached');p.wait_for_function('()=>!!globalThis.__sim&&__sim.tick>30')

def played(fresh):
 # A new browser for each flight. The whole part takes about five minutes with software GL: run it without a time limit.
 for size in ('phone','wide'):
  browser=fresh()
  # Extracted: the scripted pilot flies, shards are put aboard, the Extract button is held.
  ctx,p,errors,_=open_page(browser,size,query='render=3d&qs=2&bot=1&god=1')
  to_hangar(p);launch(p)
  p.wait_for_function('()=>__sim.tick>330');p.evaluate('()=>{__sim.loot=Math.max(__sim.loot,64)}')
  p.locator('#extractButton:enabled').wait_for()
  box=p.locator('#extractButton').bounding_box();p.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2);p.mouse.down()
  p.locator('#flightReport:not([hidden]) .debrief').wait_for(timeout=40000);p.mouse.up()
  print('extracted status',p.evaluate('()=>[__sim.status,__sim.loot,__sim.stage]'))
  p.wait_for_timeout(500);shot(p,f'played-extracted-{size}-1-beat')
  p.locator('.debrief[data-rest]').wait_for(timeout=20000);shot(p,f'played-extracted-{size}-2-rest')
  # Fly again starts a flight; then the clock runs out.
  p.locator('[data-action=again]').click();p.wait_for_selector('body.playing',state='attached')
  assert p.locator('#flightReport').is_hidden()
  print('fly again: playing',flush=True)
  p.wait_for_function('()=>__sim.tick>60&&__sim.status==="active"')
  ctx.close();assert not errors,errors;browser.close();browser=fresh()
  # Out of time: no god mode, the clock is run down to its last ticks.
  ctx,p,errors,_=open_page(browser,size,query='render=3d&qs=1&bot=1')
  to_hangar(p);launch(p)
  p.wait_for_function('()=>__sim.tick>120');p.evaluate('()=>{__sim.remaining=Math.min(__sim.remaining,30)}')
  p.locator('#flightReport:not([hidden]) .debrief').wait_for(timeout=40000)
  print('timeout status',p.evaluate('()=>__sim.status'))
  p.locator('.debrief[data-rest]').wait_for(timeout=20000);shot(p,f'played-timeout-{size}-rest')
  # Hangar goes back to the hub.
  p.locator('[data-action=hangar]').click();p.locator('#startButton:visible').wait_for()
  assert p.locator('#flightReport').is_hidden()
  print('hangar: hub shown',flush=True);shot(p,f'played-after-hangar-{size}')
  ctx.close();assert not errors,errors;browser.close();browser=fresh()
  # Hull lost: the hull is set to its last point and the next hit ends the flight.
  ctx,p,errors,_=open_page(browser,size,query='render=3d&qs=3&bot=1')
  to_hangar(p);launch(p)
  p.wait_for_function('()=>__sim.tick>120')
  p.evaluate('()=>{globalThis.__manual=true;globalThis.__drain=setInterval(()=>{if(__sim.status==="active"){__sim.player.hp=Math.min(__sim.player.hp,1);__sim.invincible=0;if(__sim.buffs)for(const k in __sim.buffs)__sim.buffs[k]=0;}},50)}')
  p.locator('#flightReport:not([hidden]) .debrief').wait_for(timeout=90000)
  print('death status',p.evaluate('()=>(clearInterval(__drain),__sim.status)'))
  p.wait_for_timeout(500);shot(p,f'played-hull-lost-{size}-1-beat')
  p.locator('.debrief[data-rest]').wait_for(timeout=20000);shot(p,f'played-hull-lost-{size}-2-rest')
  href=p.evaluate("()=>document.getElementById('universe-return').href")
  with p.expect_navigation(url=lambda u:True,wait_until='commit'):p.locator('[data-action=universe]').click()
  print('universe: navigated to',p.url,'expected',href,flush=True)
  ctx.close();assert not errors,errors;browser.close()

TRAIL=[dict(kind='planet',stage=1,won=True,shards=14,items=2),dict(kind='race',stage=2,rank=2),dict(kind='planet',stage=3,won=False,shards=0,items=0),
       dict(kind='race',stage=4,rank=5),dict(kind='planet',stage=5,won=True,shards=22,items=1)]
def stats(guest=True,rich=False,**extra):
 s=dict(destroyed=False,guest=guest,onlineGuest=False,modules=[],bonus=0,score=1840,loot=37,lootLost=0,kills=41,shots=380,hits=197,bossesDown=1,seconds=214,
  visits=[],races=[],bossLoot=None,hull=None,reason=None)
 if rich:
  s.update(trail=TRAIL,loot=412,score=28450,kills=236,shots=2210,hits=1404,bossesDown=4,seconds=1127,races=[2,5],bonus=180,
   visits=[dict(shards=14,items=[3,7],loot=dict(crystals=1,fxp=40)),dict(shards=22,items=[1],loot=dict(crystals=1,fxp=40))],bossLoot=dict(crystals=2,fxp=120))
 if not guest:s.update(hull=dict(wear=3,max=8))
 s.update(extra);return s

def debrief(p,outcome,st,level=6,hold=None,receipt=None,run='7f3a9c2e-1b4d-4e8a-9a10-000000000000'):
 p.evaluate("""([o,s,l,h,r,id])=>{globalThis.__debriefHold=h||undefined;
  __debrief({level:l,outcome:o,runId:s.guest?null:id,receipt:r,stats:s,records:null});}""",[outcome,st,level,hold,receipt,run])
 p.locator('#flightReport:not([hidden]) .debrief').wait_for()

def states(browser):
 for size in ('phone','wide','land'):
  ctx,p,errors,_=open_page(browser,size)
  to_hangar(p);p.wait_for_function('()=>typeof __debrief==="function"');p.wait_for_timeout(1500)
  # Each beat of a rich, extracted guest flight, then at rest.
  if size!='land':
   for i,beat in enumerate(('head','run','haul','progress','grade')):
    debrief(p,'extracted',stats(rich=True),hold=beat);p.wait_for_timeout(dict(head=700,run=2000,haul=2700,progress=6200,grade=7400)[beat]);shot(p,f'beats-extracted-{size}-{i+1}-{beat}')
   for outcome in ('death','timeout'):
    for i,beat in enumerate(('head','haul')):
     debrief(p,outcome,stats(rich=True,lootLost=412,destroyed=False),hold=beat);p.wait_for_timeout(700 if beat=='head' else 2700);shot(p,f'beats-{outcome}-{size}-{i+1}-{beat}')
  for outcome in ('extracted','death','timeout'):
   # Several trail entries and several loot items; then no trail and no loot at all.
   debrief(p,outcome,stats(rich=True,lootLost=412));p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for()
   shot(p,f'rest-{outcome}-{size}-guest-rich')
   if size!='land':
    p.evaluate("()=>{const b=document.querySelector('.debrief__body');b.scrollTop=b.scrollHeight}");shot(p,f'rest-{outcome}-{size}-guest-rich-scrolled')
   debrief(p,outcome,stats(loot=0,score=0,kills=0,shots=0,hits=0,bossesDown=0,seconds=0),level=1);p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for()
   shot(p,f'rest-{outcome}-{size}-guest-empty')
  # The other endings (H-4): a pause that ran out, a lost connection, an abandoned flight, the campaign's end.
  for outcome,why in (('interrupted','away'),('interrupted','connection'),('abandoned',None),('completed',None)):
   debrief(p,outcome,stats(rich=True,lootLost=412,reason=why));p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for()
   shot(p,f'rest-{outcome}{"-"+why if why else ""}-{size}-guest')
  # An online guest: the fourth button, set apart.
  debrief(p,'extracted',stats(rich=True,onlineGuest=True));p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for()
  shot(p,f'rest-extracted-{size}-online-guest-signin')
  if size!='land':
   p.evaluate("()=>{const b=document.querySelector('.debrief__body');b.scrollTop=b.scrollHeight}");shot(p,f'rest-extracted-{size}-online-guest-signin-scrolled')
  ctx.close();assert not errors,errors
  # Reduced motion: everything at once, no beats.
  ctx,p,errors,_=open_page(browser,size,motion='reduce')
  to_hangar(p);p.wait_for_function('()=>typeof __debrief==="function"');p.wait_for_timeout(800)
  debrief(p,'extracted',stats(rich=True));p.wait_for_timeout(120)
  flat=p.evaluate("()=>{const d=document.querySelector('.debrief');return [d.hasAttribute('data-rest'),d.hasAttribute('data-beats'),document.querySelector('.run-loot-value').textContent,getComputedStyle(document.querySelector('.debrief-card')).animationName]}")
  print('reduced motion at 120 ms:',flat,flush=True);assert flat[0] and not flat[1] and flat[2]=='412' and flat[3]=='none',flat
  shot(p,f'reduced-motion-extracted-{size}')
  ctx.close();assert not errors,errors
  # A synthetic member: hull XP before and after, a level-up, deposit, wear and the repair cost.
  ctx,p,errors,state=open_page(browser,size,member=member_profile())
  p.locator('#startButton:visible').wait_for();p.wait_for_function('()=>typeof __debrief==="function"');p.wait_for_timeout(1500)
  saved=dict(status='saved',points=2,balance=91)
  state['profile']=member_profile(xp=18400)
  debrief(p,'extracted',stats(guest=False,rich=True),receipt=saved);p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for();p.wait_for_timeout(900)
  shot(p,f'rest-extracted-{size}-member-rich')
  p.evaluate("()=>{const b=document.querySelector('.debrief__body');b.scrollTop=b.querySelector('[data-beat=progress]').offsetTop-8}");shot(p,f'rest-extracted-{size}-member-progress')
  state['profile']=member_profile(xp=19900,level=13)
  if size!='land':
   debrief(p,'extracted',stats(guest=False,rich=True),receipt=saved,hold='progress');p.wait_for_timeout(5600)
   shot(p,f'beats-extracted-{size}-member-levelup')
  debrief(p,'death',stats(guest=False,rich=True,lootLost=412,destroyed=False));p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for();p.wait_for_timeout(700)
  shot(p,f'rest-death-{size}-member-rich')
  debrief(p,'death',stats(guest=False,destroyed=True,lootLost=37,loot=0,hull=None));p.evaluate("()=>{document.querySelector('[data-action=again]').hidden=true;document.querySelector('[data-action=hangar]').textContent='Change ship or roll again'}")
  p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for()
  shot(p,f'rest-death-{size}-member-destroyed-no-fly-again')
  debrief(p,'timeout',stats(guest=False,loot=0,score=0,kills=0,shots=0,hits=0,bossesDown=0,seconds=0,hull=None),level=1);p.locator('.debrief').click(position=dict(x=20,y=20));p.locator('.debrief[data-rest]').wait_for()
  shot(p,f'rest-timeout-{size}-member-empty')
  ctx.close();assert not errors,errors

def sheets(browser):
 for size in ('phone','wide'):
  ctx,p,errors,state=open_page(browser,size,member=member_profile())
  p.locator('#startButton:visible').wait_for();p.wait_for_timeout(1200)
  p.locator('#slot').click();p.locator('#fleet[open]').wait_for();shot(p,f'sheet-ship-manager-{size}')
  p.locator('#fleet-roll').click();p.locator('.pilot-dialog[open]').wait_for();shot(p,f'sheet-confirm-boosted-roll-{size}')
  p.locator('.pilot-dialog button:not(.primary)').click();p.keyboard.press('Escape')
  p.locator('#station').click();p.locator('#repairDock[open]').wait_for();shot(p,f'sheet-station-{size}')
  p.evaluate("()=>{const b=document.querySelector('#repairDock .hub-sheet__body');b.scrollTop=b.scrollHeight}");shot(p,f'sheet-station-{size}-scrolled')
  p.keyboard.press('Tab');shot(p,f'sheet-station-{size}-focus-ring')
  p.keyboard.press('Escape')
  if p.locator('#faction-open:visible').count():
   p.locator('#faction-open').click();p.locator('#factionSheet[open]').wait_for();shot(p,f'sheet-faction-{size}')
   p.evaluate("()=>{const b=document.querySelector('#factionSheet .hub-sheet__body');b.scrollTop=b.scrollHeight}");shot(p,f'sheet-faction-{size}-scrolled')
  else:print('faction-open not visible',size)
  ctx.close();assert not errors,errors
  # Not pledged yet: the two sides with their pledge buttons, and the confirm.
  ctx,p,errors,state=open_page(browser,size,member=member_profile(pledged=False))
  p.locator('#startButton:visible').wait_for();p.wait_for_timeout(1500)
  if not p.locator('#factionSheet[open]').count():p.locator('#faction-open').click()
  p.locator('#factionSheet[open]').wait_for();shot(p,f'sheet-faction-choose-{size}')
  p.locator('#factionSheet .faction-card button').first.click();p.locator('.pilot-dialog[open]').wait_for();shot(p,f'sheet-faction-pledge-confirm-{size}')
  p.locator('.pilot-dialog button:not(.primary)').click()
  ctx.close();assert not errors,errors
  # Guest: the first roll's result, then the confirm before a re-roll.
  ctx,p,errors,_=open_page(browser,size)
  p.locator('#step-confirm:enabled').wait_for();p.locator('#step-confirm').click()
  p.locator('#step-title:has-text("Roll your first ship")').wait_for();p.locator('#step-confirm').click()
  p.wait_for_selector('body.hull-landed',state='attached',timeout=45000)
  seen=p.evaluate("""()=>{const i=document.querySelector('.ship-reveal img,#ship-reveal img,.reveal-card img, [class*=reveal] img');
   return {img:i?[i.complete,i.naturalWidth]:null,mesh:!!document.querySelector('#hubCanvas')&&getComputedStyle(document.querySelector('#hubCanvas')).display}}""")
  print('roll result on landing:',seen,flush=True)
  shot(p,f'roll-result-{size}-1-landing');p.wait_for_timeout(1800);shot(p,f'roll-result-{size}-2-settled')
  p.locator('#startButton:visible').wait_for(timeout=45000);p.wait_for_timeout(700)
  roll=p.locator('#spin-button:visible')
  before=p.evaluate("()=>document.getElementById('startScreen').dataset.ship+'|'+(document.querySelector('#slot img')?.src||'')")
  roll.click();p.locator('.pilot-dialog[open]').wait_for();shot(p,f'reroll-confirm-{size}')
  p.locator('.pilot-dialog button:not(.primary)').click();p.wait_for_timeout(400)
  after=p.evaluate("()=>document.getElementById('startScreen').dataset.ship+'|'+(document.querySelector('#slot img')?.src||'')")
  assert before==after,(before,after);print('re-roll cancel kept the ship; roll button:',roll.text_content(),flush=True)
  roll.click();p.locator('.pilot-dialog .primary').click()
  p.wait_for_selector('body.hull-landed',state='attached',timeout=45000);shot(p,f'reroll-result-{size}')
  p.locator('#startButton:visible').wait_for(timeout=45000)
  ctx.close();assert not errors,errors

def toast(browser):
 for size in ('phone','land','wide'):
  ctx,p,errors,_=open_page(browser,size,member=member_profile())
  p.locator('#startButton:visible').wait_for();p.wait_for_timeout(1200)
  p.evaluate("()=>{const n=document.getElementById('hangar-notice');n.textContent='Repair failed. Your shards were not spent. Try again.';n.hidden=false}");p.wait_for_timeout(200)
  hit=p.evaluate("""()=>{const n=document.getElementById('hangar-notice');
   const a=n.getBoundingClientRect(),over=[];
   for(const e of document.querySelectorAll('#holo-chip,.hub-top>*,.hub-panel,.hub-panel *,#universe-return,.hub-step__head')){
    if(!e.getClientRects().length||e.contains(n))continue;const b=e.getBoundingClientRect();
    if(b.width&&b.height&&a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)over.push((e.id||e.className||e.tagName)+'');}
   return {box:[Math.round(a.left),Math.round(a.top),Math.round(a.right),Math.round(a.bottom)],chip:document.getElementById('holo-chip').textContent,over}}""")
  print('toast',size,hit,flush=True)
  if hit['over']:problems.append(f'toast-{size} overlaps '+json.dumps(hit['over']))
  shot(p,f'toast-hangar-{size}')
  ctx.close();assert not errors,errors
  # During the first-flight steps (a guest sees no account notice; it is placed here to check the spot).
  ctx,p,errors,_=open_page(browser,size)
  p.locator('#step-confirm:enabled').wait_for();p.wait_for_timeout(600)
  p.evaluate("()=>{const n=document.getElementById('hangar-notice');n.textContent='Repair failed. Your shards were not spent. Try again.';n.hidden=false}");p.wait_for_timeout(200)
  hit=p.evaluate("""()=>{const n=document.getElementById('hangar-notice');
   const a=n.getBoundingClientRect(),over=[];
   for(const e of document.querySelectorAll('.hub-step__head,.hub-step__head *,.hub-top>*,.hub-step__panel,#step-confirm,.hub-option,#universe-return')){
    if(!e.getClientRects().length)continue;const b=e.getBoundingClientRect();
    if(b.width&&b.height&&a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)over.push((e.id||e.className||e.tagName)+'');}
   return {box:[Math.round(a.left),Math.round(a.top),Math.round(a.right),Math.round(a.bottom)],over}}""")
  print('toast step',size,hit,flush=True)
  if hit['over']:problems.append(f'toast-step-{size} overlaps '+json.dumps(hit['over']))
  shot(p,f'toast-first-flight-{size}')
  p.evaluate("()=>{document.getElementById('hangar-notice').hidden=true}")
  p.locator('#step-confirm').click();p.locator('#step-title:has-text("Roll your first ship")').wait_for();p.wait_for_timeout(500)
  shot(p,f'first-flight-roll-step-{size}')
  ctx.close();assert not errors,errors

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),args=flags)
 if 'states' in only:states(b)
 if 'sheets' in only:sheets(b)
 if 'toast' in only:toast(b)
 if 'played' in only:played(lambda:pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),args=flags))
 b.close()
print('PROBLEMS' if problems else 'No overflow, clipped label, undefined or NaN found by the checks')
for line in problems:print(' ',line)
