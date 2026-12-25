"""Loopback only. Route a synthetic profile, never a real balance.
ABYSS_URL names another local guest build (default http://127.0.0.1:8049); CHROMIUM_ARGS replaces the browser flags."""
from pathlib import Path
import os
from playwright.sync_api import expect, sync_playwright
out=Path(os.getenv('CAPTURE_DIR','/tmp/hangar'))
out.mkdir(exist_ok=True,parents=True)
# The profile must name the rules this build flies, or the hangar reads it as live flights offline.
import re
rules=re.search(r"RULES_VERSION='([^']+)'",(Path(__file__).parent.parent/'src'/'abyss-simulation.js').read_text(encoding='utf-8')).group(1)
base=os.getenv('ABYSS_URL','http://127.0.0.1:8049').rstrip('/')
flags=os.getenv('CHROMIUM_ARGS','--enable-unsafe-swiftshader --use-angle=swiftshader').split()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),args=flags)
 p=b.new_page(viewport={'width':393,'height':762},is_mobile=True,has_touch=True,reduced_motion='no-preference')
 actions=[];errors=[];dialogs=[];rolls=[]
 p.on('pageerror',lambda e:errors.append(str(e)[:160]))
 p.on('dialog',lambda e:(dialogs.append(e.message),e.dismiss()))
 p.set_default_timeout(30000)
 def capture(key):
  p.wait_for_timeout(240)
  print(key,p.evaluate("()=>[innerWidth,document.documentElement.scrollWidth]"))
  p.screenshot(path=out/(key+'.jpg'),quality=94)
 h=dict(level=12,cost=24,damage=2,xp=16900,next=19500,stage=3,gear=2,saved=True,chrono=True)
 pilot=dict(shipNum=1,color='blue',progress=h)
 profile=dict(signedIn=True,rewardsEnabled=True,encounters=True,rerollPrice=50,rerollsEnabled=True,rulesVersion=rules,shards=9343,warps=1,displayName='Test pilot',ship=pilot,ownedShips=[pilot],pointsBalance=89)
 def serve(route):
  result=profile
  if route.request.method=='POST':
   op=route.request.post_data_json['action'];actions.append(op)
   if op=='respin':
    msg=route.request.post_data_json
    assert msg['removeShip']==dict(shipNum=2,color='green')
    rolls.append(msg['requestId'])
    if len(rolls)==1:
     profile.update(pointsBalance=39,pendingRespin=dict(requestId=msg['requestId'],removeShip=msg['removeShip']))
     return route.fulfill(status=503,json=dict(error='Response lost'))
    assert rolls[0]==rolls[1]
    fresh=dict(shipNum=3,color='purple',progress=dict(level=1,cost=0,damage=0,xp=0,next=250,stage=1,gear=0))
    profile.pop('pendingRespin')
    profile.update(ship=fresh,pointsBalance=39,ownedShips=[pilot,third,fresh])
    return route.fulfill(json=dict(ship=fresh,ownedShips=profile['ownedShips'],pointsBalance=39))
   assert op=='salvageHull'
   fresh=dict(shipNum=2,color='green',progress=dict(level=1,cost=0,damage=0,xp=0,next=250,stage=1,gear=0))
   profile.update(ship=fresh,ownedShips=[fresh])
   result=dict(ship=fresh)
  route.fulfill(json=result)
 p.route('**/api/sheet/profile',serve)
 p.goto(base+'/SheeTyGame.html?render='+os.getenv('ABYSS_RENDER','2d'))
 tap=lambda s:p.locator(s).tap()
 cancel=lambda:tap('.pilot-dialog button:not(.primary)')
 p.locator('#startButton').wait_for()
 p.wait_for_timeout(450)
 capture('signed-hangar')
 tap('#startButton');tap('[value=fresh]');p.locator('.pilot-dialog').wait_for()
 capture('restart');cancel()
 tap('#station');capture('inventory');tap('#sell-shards');capture('sale');cancel()
 tap('#dock-change');capture('fleet');tap('#fleet-roll');p.locator('.pilot-dialog').wait_for()
 capture('boost');cancel()
 assert not actions
 second=dict(shipNum=2,color='green',progress=dict(h,level=5,stage=2,xp=2800))
 third=dict(shipNum=3,color='orange',progress=dict(h,level=6,stage=3,xp=3900))
 profile.update(ownedShips=[pilot,second,third])
 p.reload();tap('#slot');tap('#fleet-roll')
 replace=p.locator('.ship-replace')
 assert replace.get_by_text('Remove and roll · 50 SP').is_disabled()
 replace.locator('select').select_option('1')
 assert '2,800 XP' in replace.locator('[aria-live]').text_content()
 capture('full-hangar')
 replace.get_by_text('Remove and roll · 50 SP').tap()
 expect(p.locator("#spin-button")).to_have_text("Finish boosted roll",timeout=15000)
 p.reload()
 expect(p.locator('#spin-button')).to_have_text('Finish boosted roll')
 expect(p.locator('#spin-button')).to_be_enabled()
 tap('#slot');tap('#fleet-roll')
 p.locator('.hull-reel img').first.wait_for(state='attached')
 # The nameplate names the hull, carries no odds and waits for the pilot's choice.
 card=p.locator('dialog.hull-reel .reveal-card')
 expect(card.locator('.reveal-part')).to_contain_text('Hull 03',timeout=15000)
 expect(card.locator('.reveal-actions .ak-btn').first).to_be_visible(timeout=15000)
 assert '%' not in p.locator('dialog.hull-reel').inner_text()
 capture('rolling')
 assert p.locator('dialog.hull-reel').count()==1
 tap('dialog.hull-reel .reveal-actions .ak-btn--primary')
 p.locator('dialog.hull-reel').wait_for(state='detached')
 assert not p.locator('#claim-button').is_visible()
 expect(p.locator('#startButton')).to_be_enabled()
 p.locator('body[data-tier="purple"]').wait_for()
 tap('#slot')
 assert p.locator('#fleet-roll').is_disabled()
 assert 'Earn 11 more SP' in p.locator('#roll-odds').text_content()
 capture('insufficient')
 assert actions==['respin','respin'] and len(set(rolls))==1
 profile.update(ship=pilot,ownedShips=[pilot])
 h.update(destroyed=True,disabled=True,chrono=False)
 p.reload();p.locator('#salvage-hull').wait_for()
 assert not p.locator('#startButton').is_visible()
 capture('destroyed');tap('#salvage-hull');tap('#fleet .wreck');capture('salvage')
 tap('.pilot-dialog .primary')
 expect(p.locator('dialog.hull-reel .reveal-actions .ak-btn').first).to_be_visible(timeout=15000)
 capture('replacement')
 tap('dialog.hull-reel .reveal-actions .ak-btn--primary')
 p.locator('dialog.hull-reel').wait_for(state='detached')
 p.locator('#startButton').wait_for()
 capture('replaced')
 print('actions',actions,'native dialogs',dialogs,'errors',errors)
 assert actions==['respin','respin','salvageHull'] and not dialogs and not errors
 b.close()
