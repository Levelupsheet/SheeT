"""Exercise a synthetic standard pad on a local guest build. No account calls.
ABYSS_URL names another local guest build (default http://127.0.0.1:8049)."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
out=Path(os.getenv('CAPTURE_DIR','/tmp/controller'))
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'))
    page=b.new_page(viewport={'width':1152,'height':680},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script("""window.pad={connected:true,mapping:'standard',index:0,axes:[0,0],
      buttons:Array.from({length:16},()=>({pressed:false}))}
      navigator.getGamepads=()=>[pad]""")
    page.goto(os.getenv('ABYSS_URL','http://127.0.0.1:8049').rstrip('/')+'/SheeTyGame.html?render=2d')
    page.set_default_timeout(8000)
    def press(button):
        page.evaluate('n=>pad.buttons[n].pressed=true',button)
        page.wait_for_timeout(105)
        page.evaluate('n=>pad.buttons[n].pressed=false',button)
        page.wait_for_timeout(105)
    def focus(selector):
        for _ in range(26):
            if page.locator(selector+'.pad-focus:focus').count():return
            press(13)
        raise AssertionError((selector,page.evaluate('document.activeElement.outerHTML.slice(0,180)')))
    # A new guest starts in the first-flight steps: pilot, then the roll.
    page.locator('#step-confirm:enabled').wait_for()
    focus('#open-settings')
    press(0)
    page.locator('#settingsSheet[open]').wait_for()
    focus('[data-setting="quality"]')
    press(15)
    # One step right of Auto: Ultra on a desktop pointer (a touch device is not offered Ultra).
    assert page.locator('[data-setting="quality"]').input_value()=='ultra'
    page.screenshot(path=out/'pad-settings.jpg',quality=86)
    press(1)
    assert not page.locator('dialog[open]').count()
    focus('#step-confirm');press(0)
    page.locator('#step-title:has-text("Roll your first ship")').wait_for()
    focus('#step-confirm');press(0)
    # The roll ends on its nameplate; the pad keeps the ship from there.
    page.locator('dialog.hull-reel .reveal-actions .ak-btn--primary').wait_for(timeout=20000)
    page.locator('dialog.hull-reel.unsealed').wait_for(timeout=20000)
    page.screenshot(path=out/'pad-roll.jpg',quality=86)
    focus('dialog.hull-reel .reveal-actions .ak-btn--primary');press(0)
    page.locator('dialog.hull-reel').wait_for(state='detached')
    page.locator('#startButton:visible').wait_for()
    focus('#startButton');press(0)
    # The first launch shows the three-card briefing once; Skip goes straight to the flight.
    page.locator('#briefing[open]').wait_for()
    focus('#briefing-skip');press(0)
    page.wait_for_selector('body.playing')
    press(9)
    page.locator('#pauseMenu[open]').wait_for()
    focus('[data-pause="resume"]')
    press(0)
    page.locator('#pauseMenu[open]').wait_for(state='detached')
    page.evaluate("""()=>{pad.connected=false;dispatchEvent(new Event('gamepaddisconnected'))}""")
    page.locator('#pauseMenu[open]').wait_for()
    assert not errors,errors
    print('Pad navigation, quality, cancel, roll, launch, pause, resume and disconnect passed')
    b.close()
