"""Frame-time gate (directive V2.0 section 5.1, package L). Loopback only, guest only, no network.

Plays one seeded loop in a test build with the scripted pilot: flight, guardian, landing, ground
fight, return, wormhole race, return. Every runtime records its frame times and transition marks
(src/frame-meter.js). The marks from the flight page and from the planet and race frames are put
on one clock and each span is judged:

  cut:*   the picture changes hands. No stall cause (a program compiled, a texture or geometry
          created, a long task). With --timed, also no gap over 50 ms.
  play:*  the player has control. No stall cause. With --timed, also no gap over 33 ms.
  load:*  hidden behind a cover. Reported, never judged.

Without --timed (software rendering, CI) only causes are judged, because frame gaps under a
software renderer say nothing about a phone. Device numbers come from captures (Appendix E).

Build first:
  (Ondapulse-/orbit)  npx vite build --mode test --outDir dist-test
  (SheeT)             VITE_ABYSS_PLANET=1 VITE_ABYSS_ENCOUNTERS=1 VITE_ABYSS_HULL_V4=1 VITE_ABYSS_RETURN_V4=1 \
                      SHEETY_ORBIT_DIST=<orbit/dist-test> npm run build:test -- <out>
Run:
  ABYSS_TEST_DIST=<out> python tests/frame-gate.py [--timed] [--gpu] [--report <file.json>] [--allow <span,span>]

Exit status 1 when a judged span fails and is not in --allow. --allow exists so the gate can be
switched on before every seam is closed: the list of allowed spans is the list of known debts
(docs/abyss/PERFORMANCE_BENCHMARKS.md), and it only ever gets shorter.
"""
import sys, os, json, mimetypes, argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--timed', action='store_true'); ap.add_argument('--gpu', action='store_true')
ap.add_argument('--report'); ap.add_argument('--allow', default=''); ap.add_argument('--query', default='?qs=1&bot=1&god=1&race=1&debug=1')
ap.add_argument('--probe', action='store_true', help='list what each judged span created on the GPU')
ap.add_argument('--seconds', type=int, default=420); ap.add_argument('--width', type=int, default=390); ap.add_argument('--height', type=int, default=844)
args = ap.parse_args()
dist = Path(os.environ.get('ABYSS_TEST_DIST', 'dist-test')).resolve()
if not (dist / 'SheeTyGame.html').exists(): sys.exit('No test build at ' + str(dist) + ' (see the header of this file)')
ORIGIN = 'http://abyss.test'
mimetypes.add_type('text/javascript', '.js'); mimetypes.add_type('model/gltf-binary', '.glb'); mimetypes.add_type('image/webp', '.webp')

def serve(route):
    path = route.request.url[len(ORIGIN):].split('?')[0].split('#')[0]
    if path.startswith('/api/'): return route.abort()
    file = (dist / ('SheeTyGame.html' if path in ('', '/') else path.lstrip('/'))).resolve()
    if dist not in file.parents or not file.is_file(): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=file.read_bytes(), content_type=mimetypes.guess_type(file.name)[0] or 'application/octet-stream')

# The ground fight is driven through the gamepad API: walk at the nearest hostile and attack, then walk home.
PAD = """navigator.getGamepads=()=>{const g=window.__k9?.state;if(!g)return [];
 const r=g.phase==='return',p=g.player,t=r?(g.shard||g.pad):g.enemies[0]||p;
 const x=t.x-p.x,z=t.z-p.z,d=Math.hypot(x,z),m=d>(r?1:3)?1/d:0;
 return [{axes:[x*m,z*m],buttons:[1,!r,1,1].map(pressed=>({pressed:!!pressed}))}]}"""
# --probe: what was created, when. Three names a program with SHADER_NAME; a texture is named by its size.
PROBE = """(()=>{const log=window.__gl=[],at=()=>performance.timeOrigin+performance.now();
 for(const P of [window.WebGL2RenderingContext,window.WebGLRenderingContext]){if(!P)continue;const p=P.prototype;
  const wrap=(k,say)=>{const f=p[k];if(!f)return;p[k]=function(...a){const t=performance.now(),r=f.apply(this,a);let what='';try{what=say.call(this,a)}catch{}
   if(log.length<4000)log.push([Math.round(at()),k,what,Math.round(performance.now()-t)]);return r}};
  wrap('linkProgram',function(a){return (this.getAttachedShaders(a[0])||[]).map(s=>(/SHADER_NAME (\\S+)/.exec(this.getShaderSource(s))||[])[1]).filter(Boolean)[0]||(()=>{const f=(this.getAttachedShaders(a[0])||[]).map(s=>this.getShaderSource(s)).sort((x,y)=>y.length-x.length)[0]||'';return f.length+':'+[...new Set(f.match(/uniform \\w+ \\w+ (\\w+)/g)||[])].slice(0,6).map(u=>u.split(' ').pop()).join('.')+':'+[...new Set(f.match(/\\b(nodeVar\\d+|[a-z]+[A-Z]\\w{5,})\\b/g)||[])].slice(0,5).join('.')})()});
  wrap('texImage2D',a=>a.length>=9?a[3]+'x'+a[4]:(a[5]?.width||a[5]?.videoWidth||'?')+'x'+(a[5]?.height||a[5]?.videoHeight||'?'));
  wrap('texStorage2D',a=>a[3]+'x'+a[4]);wrap('texStorage3D',a=>a[3]+'x'+a[4]+'x'+a[5]);
  wrap('bufferData',a=>(a[1]?.byteLength??a[1])+'b');wrap('getProgramParameter',function(a){return a[1]===this.LINK_STATUS?'link-status':''});
  wrap('readPixels',()=>'');wrap('generateMipmap',()=>'');}})()"""
REPORT = "()=>window.__frames?JSON.parse(JSON.stringify(window.__frames.report())):null"
reports = {}; live = {}; log = []; made = {}
def note(*a):
    line = ' '.join(str(x) for x in a); print(line, flush=True); log.append(line)

with sync_playwright() as pw:
    flags = ['--enable-gpu', '--use-angle=d3d11'] if args.gpu else ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN') or None, args=flags)
    ctx = b.new_context(viewport={'width': args.width, 'height': args.height}, is_mobile=True, has_touch=True)
    ctx.route(ORIGIN + '/**', serve)
    p = ctx.new_page(); errors = []
    p.on('pageerror', lambda e: errors.append(str(e)[:200]))
    p.add_init_script("try{localStorage.setItem('abyss.settings.v1',JSON.stringify({quality:'balanced',sound:false}))}catch{}"); p.add_init_script(PAD)
    if args.probe: p.add_init_script(PROBE)
    p.goto(ORIGIN + '/' + args.query); p.wait_for_timeout(1500)
    # A new guest walks the first-flight steps (pilot, then the roll), then skips the briefing once.
    p.locator('#step-confirm:enabled').wait_for(timeout=30000); p.locator('#step-confirm').click()
    p.locator('#step-title:has-text("Roll your first ship")').wait_for(); p.locator('#step-confirm').click(); p.wait_for_timeout(600)
    for _ in range(40):
        if p.locator('#startButton:visible').count(): break
        if p.locator('.hull-reel button:visible').count(): p.locator('.hull-reel button:visible').first.click()
        p.wait_for_timeout(500)
    p.locator('#startButton').click()
    try: p.locator('#briefing[open]').wait_for(timeout=4000); p.locator('#briefing-skip').click()
    except Exception: pass
    p.wait_for_selector('body.playing', state='attached', timeout=30000)
    seen = {'planet': 0, 'race': 0}; inside = None; t = 0
    while t < args.seconds and not (seen['planet'] and seen['race'] and not inside and t - seen['back'] > 4):
        p.wait_for_timeout(1000); t += 1
        now = None
        for f in p.frames:
            kind = 'planet' if '/orbit/planet' in f.url else 'race' if '/orbit/quantum' in f.url else None
            if not kind: continue
            now = kind
            try:
                r = f.evaluate(REPORT)
                if r: live[kind] = r
                if args.probe: made[kind] = f.evaluate('()=>window.__gl||[]')
            except Exception: pass
            if kind == 'planet':
                for sel in ('text=Return to flight', 'text=Back on board', 'text=Resume flight'):
                    try:
                        if f.locator(sel).first.is_visible(): f.locator(sel).first.click()
                    except Exception: pass
        if now and now != inside: seen[now] = seen[now] or t; note(t, 'entered', now)
        if inside and not now: seen['back'] = t; live.pop(inside, None); note(t, 'back in flight after', inside)
        inside = now
        status = p.evaluate("()=>globalThis.__sim?.status")
        if status and status != 'active': note(t, 'flight ended', status); break
    reports['flight'] = p.evaluate(REPORT)
    if args.probe: made['flight'] = p.evaluate('()=>window.__gl||[]')
    for i, r in enumerate(p.evaluate('()=>JSON.parse(JSON.stringify(window.__frameReports||[]))')): reports['kept' + str(i)] = r
    reports.update(live)
    verdict = p.evaluate("([r,timed])=>{const m=window.__frameGate.merge(r);return {spans:m.spans.map(s=>({name:s.name,kind:s.kind,from:s.start,to:s.end,origin:m.origin,ms:Math.round(s.ms),frames:s.frames,worst:Math.round(s.worst),p99:Math.round(s.p99),budget:s.budget,causes:s.causes.map(c=>c.kind+(c.n>1?'x'+c.n:'')),stalled:s.stalled,over:s.over})),bad:window.__frameGate.gate(m,timed).map(s=>s.name)}}",
                         [[r for r in reports.values() if r], args.timed])
    b.close()

allow = {a for a in args.allow.split(',') if a}
note('span'.ljust(26), 'ms'.rjust(7), 'frames'.rjust(7), 'worst'.rjust(6), 'p99'.rjust(5), ' causes')
for s in verdict['spans']:
    broke = s['stalled'] or args.timed and s['over']
    flag = 'FAIL' if broke and s['name'] not in allow else 'debt' if broke else ''
    note(s['name'].ljust(26), str(s['ms']).rjust(7), str(s['frames']).rjust(7), str(s['worst']).rjust(6), str(s['p99']).rjust(5), ' ' + ','.join(s['causes'][:6]), flag)
missing = [n for n in ('cut:flight-planet', 'cut:planet-reveal', 'cut:film-ground', 'cut:planet-flight', 'cut:flight-race', 'cut:race-flight') if n not in {s['name'] for s in verdict['spans']}]
if args.probe:
    for s in verdict['spans']:
        if s['kind'] not in ('cut', 'play') or s.get('from') is None: continue
        a, z = s['origin'] + s['from'], s['origin'] + s['to']; rows = {}
        for where, events in made.items():
            for t, call, what, ms in events:
                if a <= t <= z and (call != 'getProgramParameter' or what) and (ms or call not in ('bufferData', 'getProgramParameter')):
                    k = (where, call, what); n, total = rows.get(k, (0, 0)); rows[k] = (n + 1, total + ms)
        for (where, call, what), (n, total) in sorted(rows.items(), key=lambda r: -r[1][1])[:8]: note('  made in', s['name'], '·', where, call, what, 'x' + str(n), str(total) + ' ms')
failed = sorted(set(verdict['bad']) - allow)
note('page errors', errors[:5]); note('missing spans', missing); note('timed', args.timed, '· failed', failed, '· known debts hit', sorted(set(verdict['bad']) & allow))
if args.report: Path(args.report).write_text(json.dumps({'verdict': verdict, 'missing': missing, 'errors': errors, 'log': log}, indent=1))
sys.exit(1 if failed or missing or errors else 0)
