"""Loopback only. Route a synthetic profile, never a real balance."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
out=Path(os.getenv('CAPTURE_DIR','/tmp/hangar'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 p=b.new_page(viewport={'width':393,'height':762},is_mobile=True,has_touch=True,reduced_motion='reduce')
 actions=[];errors=[];dialogs=[]
 p.on('pageerror',lambda e:errors.append(str(e)[:160]))
 p.on('dialog',lambda e:(dialogs.append(e.message),e.dismiss()))
 p.set_default_timeout(30000)
 def capture(key):
  p.wait_for_timeout(240)
  print(key,p.evaluate("()=>[innerWidth,document.documentElement.scrollWidth]"))
  p.screenshot(path=out/(key+'.jpg'),quality=94)
 h=dict(level=12,cost=24,damage=2,xp=16900,next=19500,stage=3,gear=2,saved=True,chrono=True)
 pilot=dict(shipNum=1,color='blue',progress=h)
 profile=dict(signedIn=True,rewardsEnabled=True,encounters=True,rerollPrice=50,rerollsEnabled=True,rulesVersion='abyss-fixed-step-v12',shards=9343,warps=1,displayName='Test pilot',ship=pilot,ownedShips=[pilot],pointsBalance=89)
 def serve(route):
  result=profile
  if route.request.method=='POST':
   op=route.request.post_data_json['action'];actions.append(op)
   assert op=='salvageHull'
   fresh=dict(shipNum=2,color='green',progress=dict(level=1,cost=0,damage=0,xp=0,next=250,stage=1,gear=0))
   profile.update(ship=fresh,ownedShips=[fresh])
   result=dict(ship=fresh)
  route.fulfill(json=result)
 p.route('**/api/sheet/profile',serve)
 p.goto('http://127.0.0.1:8049/SheeTyGame.html?render=2d')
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
 h.update(destroyed=True,disabled=True,chrono=False)
 p.reload();p.locator('#salvage-hull').wait_for()
 assert not p.locator('#startButton').is_visible()
 capture('destroyed');tap('#salvage-hull');tap('#fleet .wreck');capture('salvage')
 tap('.pilot-dialog .primary')
 p.locator('#startButton').wait_for()
 capture('replaced')
 print('actions',actions,'native dialogs',dialogs,'errors',errors)
 assert actions==['salvageHull'] and not dialogs and not errors
 b.close()
