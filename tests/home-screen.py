"""Test only a disposable build with VITE_ABYSS_PWA=1. Do not run on a live host."""
from pathlib import Path
import os,subprocess,tempfile,shutil,time,re
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

source=Path(__file__).resolve().parents[1]
origin='http://127.0.0.1:4289'
output=Path(os.getenv('QA_OUT','/tmp/abyss-offline'))
output.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    root=Path(tmp)
    for file in ['server.js','sheet-auth.js','package.json']:
        shutil.copy2(source/file,root)
    (root/'node_modules').symlink_to(source/'node_modules',target_is_directory=True)
    dist=root/'dist-guest'
    dist.mkdir()
    for child in (source/'dist-guest').iterdir():
        if child.name!='abyss-worker.js':(dist/child.name).symlink_to(child)
    worker=dist/'abyss-worker.js'
    raw=(source/'dist-guest'/'abyss-worker.js').read_text()
    assert re.search("const version='[a-f0-9]{20}'",raw),'Enable the PWA flag'
    worker.write_text(raw)
    host=subprocess.Popen(['node','server.js'],cwd=root,env=dict(os.environ,PORT='4289'))
    try:
        for _ in range(75):
            try:
                with urlopen(origin+'/healthz',timeout=.6):break
            except OSError:time.sleep(.1)
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),args=['--disable-gpu'])
        context=browser.new_context(viewport={'width':390,'height':750},is_mobile=True,has_touch=True)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_default_timeout(25000)
        def until(code):
            end=time.monotonic()+25
            while time.monotonic()<end:
                if page.evaluate(code):return
                page.wait_for_timeout(100)
            raise AssertionError((code,errors))
        page.goto(origin)
        until("!!navigator.serviceWorker.controller")
        launch=page.request.get(origin+'/manifest.webmanifest').json()
        assert launch['display']=='standalone' and launch['orientation']=='any'
        for item in launch['icons']:
            assert page.request.get(origin+item['src']).ok
        paths="""async()=>{const keys=await caches.keys();return (await Promise.all(keys.map(async k=>
          (await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname)))).flat().sort()}"""
        page.evaluate("async()=>{await fetch('/api/sheet/profile');await fetch('/healthz');await caches.open('test-other')}")
        assert page.evaluate(paths)==['/abyss-offline','/icons/abyss-192.png']
        context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        page.get_by_role('heading',name='Connection lost').wait_for()
        page.screenshot(path=output/'offline.jpg')
        assert page.evaluate("async()=>{try{await fetch('/api/sheet/profile');return false}catch{return true}}")
        context.set_offline(False)
        page.get_by_text('Try again').click()
        page.locator('#open-settings').wait_for()
        page.locator('#spin-button').click()
        page.locator('#startButton').click()
        page.wait_for_selector('body.playing')
        worker.write_text(re.sub("const version='[a-f0-9]+'","const version='next'",raw))
        page.evaluate("async()=>{await (await navigator.serviceWorker.ready).update()}")
        until('async()=>!!(await navigator.serviceWorker.ready).waiting')
        page.locator('#hud-pause').click()
        page.locator('[data-pause=settings]').click()
        page.locator('#settingsSheet').wait_for()
        assert page.locator('#update-app').is_hidden()
        page.locator('#settingsSheet [data-close]').click()
        page.locator('[data-pause=abandon]').click()
        page.wait_for_selector('body.playing',state='detached')
        page.reload()
        page.locator('#open-settings').click()
        page.locator('#update-app').wait_for()
        page.screenshot(path=output/'update.jpg')
        with page.expect_navigation():
            page.locator('#update-app').click()
        until("async()=>JSON.stringify((await caches.keys()).sort())===JSON.stringify(['abyss-offline-next','test-other'])")
        worker.write_text(re.sub("const version='[a-f0-9]+'","const version='disabled'",raw))
        page.evaluate("async()=>{await (await navigator.serviceWorker.ready).update()}")
        until("async()=>!(await navigator.serviceWorker.getRegistration())")
        assert page.evaluate('caches.keys()')==['test-other']
        assert not errors,errors
        print('Offline recovery, private-route bypass, update deferral, activation and rollback passed')
        browser.close()
    finally:
        host.terminate()
        host.wait(timeout=10)
