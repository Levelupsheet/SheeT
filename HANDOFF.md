# Abyss V1.2
Run npm ci --ignore-scripts, npm run build, npm test and npm start. Open the loopback guest server on port 4173. The default build emits dist-guest. Historical full site pages, their token/payment marketing and the old API remain available for inspection in history. Never serve the source checkout or the tracked historical dist. The legacy implementation baseline is 023c53b.

The guest server handles only its game page, allowed media, bundled assets and /healthz. All /api/ paths return 410. There are no account sessions, reward balance writes or financial connections in this release. Guest scores remain local.

Tested Chromium guest start, countdown and one shot on desktop and touch emulation. Unit tests cover five score thresholds and the final level cap. Next run actual six-level playthroughs including final boss defeat, burn damage, powerups, timeout, restart, audio playback and real Safari. The threshold test is separate from campaign acceptance. Inspect hearing, frame pacing and mobile memory use of the large original GIF.

For isolated staging use a dedicated unprivileged service, port and release directory, copy only the server, package metadata and dist-guest. Set PORT to an available loopback port and update the dedicated Nginx upstream. The example requires explicit private network and TLS configuration. Verify capacity, backup the previous release and configuration, switch the staging service to the tested release, check /healthz and retired routes over HTTPS, then rehearse switching back. Host verification remains outstanding.

Next shared integration: verify fresh host-specific sessions and linking in two isolated product accounts before introducing an authenticated game session. Issue verified results exclusively from authoritative simulation. Make issuance idempotent against a unique completion event in a separate rewards database. No competitive scores, entitlements or points are issued by guest play. Finance budgets and goals and education content administration remain independent tasks.

## Abyss deployment correction

Owner confirmed original game and legally purchased assets. The guest release restores all original game sprites, animated backgrounds, soundtrack and effects. Only game media folders and the bundled guest page are packaged. Stage at abyss-staging.sheethole.net and deploy at abyss.sheethole.net. Keep legacy APIs disabled and shared rewards pending server verification.

## Mobile flight controls (2026-12-03)
- Touch the playfield to set a ship destination, or drag to continuously steer. Movement retains the existing speed and gravity mechanics; arrow buttons and Fire remain available.
- Mobile control dock fits the viewport, reserves its own space, and suppresses iOS text selection/context menus. Ship and its status bars stay within the playfield. Selection screen scrolls and hides the live HUD.
- Verified TypeScript compilation, Vite guest production build, 3/3 guest tests, and Chromium desktop plus 390×844 touch viewport: ship selection, tap-to-position (100,240), edge clamping, five visible controls, Fire/ammo, timer, and no page errors. Actual iPhone Safari and EC2 redeployment remain to be checked.
- No changes to original media, campaign, rewards, or legacy endpoint release gates.

## Mobile single-button controls and zoom guard (2026-12-03)
- Removed mobile directional buttons; touch steering remains and a centered Fire button uses the same ammo logic as Space. Connected standard-mapped gamepads can fire via A/Cross, right shoulder or right trigger; one shot per new press.
- During live gameplay only, suppress double-tap and gesture zoom defaults across the viewport; leave zoom and scrolling available on the menu. No global maximum-scale restriction.
- TypeScript and Vite build passed; 4/4 automated tests passed. Chromium desktop and mobile 390×844 tests passed: ship selection, one visible Fire control, unchanged viewport scale after double tap, canceled gesture events during gameplay only, Fire/Space ammo and simulated gamepad button edge detection. Real iPhone Safari and physical controller remain unverified.
- Built-in phone side/volume buttons are not mapped; the normal browser does not provide a reliable game-control API for those buttons. Google authentication remains disabled for the guest build, with all legacy /api/ routes returning 410.

## Mobile performance update (2026-12-03 Eastern)
- Replaced duplicate CSS GIF background rendering with a single muted inline 360p/20fps MP4 video and same-artwork poster. Five unique stage clips are 2.10 MB combined versus 157.43 MB for the source GIFs; level six reuses stage three as before. Originals are preserved. Video pauses when hidden or gameplay ends; reduced motion/data-saver retains the poster.
- The animated rogue meteor is resized from 400×400/30fps to 128×128/12fps and shared image instances avoid repeat decoders. Sound effects use bounded reusable audio voices; background music is the original AAC soundtrack without its unused video stream.
- HUD updates only when displayed values change; avoid resetting unchanged canvas dimensions and remove redundant collision pass. Existing touch and controller inputs preserved.
- Build and 5/5 automated tests passed, including media byte ranges required for Safari. Local Chromium 390×844 touch simulation rendered active stage-one video, no background GIF requests, Fire and reduced-motion fallback; a four-second rAF sample was about 60.2 FPS on the test environment, not a physical iPhone benchmark. Physical Safari performance remains to verify.
- Release packaging regression and actual build artifact archive/checksum verification passed; no changes to shared account or reward security.

## Weapon-fire latency (2026-12-03 Eastern)
Short effects are converted from their original OGG files to AAC MP4, predecoded once via Web Audio on the Start gesture, and played as bounded buffer voices without seeking HTML audio on each shot. Identical effect playback is throttled at 90 ms; projectile logic and ammo rules remain unchanged. Reverse projectile traversal removes expired bullets before drawing, and image readiness is checked. Original audio remains preserved. Same-origin CSP permits only local audio fetch. Mocked rapid-fire regression and JS syntax checks passed; real Safari/EC2 performance and full build remain to be verified in deployment.

## SheeT ID and saved ship (2026-12-04)
When launched under the managed production/staging service port, Abyss may redirect through the OndaSheeT Google identity broker. The browser holds an opaque secure host-only session cookie, not Google tokens. Short-lived code redemption uses a state cookie and PKCE verifier, with the ship profile saved server-side by the verified identity subject. Only the fixed 15 cosmetic ship selections can be saved; no reward, claim, or score API is restored. Guest gameplay remains available if the identity service is unavailable. Sign-out revokes the scoped Abyss session only. Handler fixture test passed; real Google login and database-backed restoration on another device await EC2 deployment.

## 2.5D stage (2026-12-11)
- Gameplay is drawn by `src/render3d.js` (three.js) on a WebGL canvas placed under the existing input canvas. Rules, hit tests, scoring, timers, audio and inputs are unchanged: local play (`engine.js`) and verified flights (`authority-client.js`) both hand their finished frame to `stage3d.frame()`.
- Everything that matters to play sits on one flat plane seen through a tilted perspective camera, and touches are mapped back on to that plane through the same camera (`stage3d.toGame`), so the ship still goes where the finger is.
- Ships and pickups are the original sprites extruded into banking slabs; meteors are low-poly 3D rocks; rogue meteors are molten; shots are glowing bolts; hits, kills, pickups, stage changes and the boss have particle, ring and debris effects; a parallax starfield, dust clouds and edge rails give depth. Stage backdrops are dimmed where they are bright.
- The menu ship turns in 3D inside its frame (`src/hangar3d.js`).
- Fallback: without WebGL, after a lost context, or with `?render=2d`, the original 2D canvas drawing runs unchanged.
- Verified here in headless Chromium at 390x844 and desktop sizes for guest play (stages 1-6, boss, death) and for verified flights against the Onda simulation. Real iPhone Safari frame rate is not yet checked.
