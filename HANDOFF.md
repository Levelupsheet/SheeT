# Abyss V1.2

## 24 December 2026 · Directive V2.0 milestone M0
Game-side half of M0: roll without percentages or flashes, Landing suit and touch Ultra removed, PWR and the bolt level chip removed, merged toasts, report with Return to Universe and a true boss count, wormhole names on the tunnel, and the flight view held until the planet reports `k9-loaded`. Contracts, checks and what was not verified are in Ondapulse- `docs/web-polish/HANDOFF.md` under the same heading.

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

## Abyss v6: shared rules, ten stages, loot and extraction (2026-12-11)
- One deterministic rules file, `src/abyss-simulation.js` (rules `abyss-fixed-step-v6`), runs guest flights in the browser at a fixed 60 Hz (`src/local-session.js`) and verified flights on the server. Keep it byte-identical with `Ondapulse-/server/abyss-simulation.js`. World is 720x1280 portrait.
- Campaign: ten stages. Ordinary stages clear on a score quota (+15 s); bosses guard stages 4 (The Warden), 7 (Hive Carrier) and 10 (The Dreadnought). Bosses have three phases; a fallen boss drops shards, two caches and +30 s. Gravity cores on 3/8/10, burning edge on 5/9.
- Enemy roles: rock, scout, shooter, diver, interceptor, gunship, carrier drone, rogue. Brief invulnerability after a hit.
- Weapons (timed, stack to level 3): spread, laser beam (piercing), plasma (piercing orbs); colour per weapon and level. Buffs: seeker missiles, overdrive, shield (3 hits), magnet. Instant: nova, chrono core (time), ammo, repair. Drops lean toward what the pilot needs.
- Loot and extraction: kills drop shards worth the stage number. Hold Extract (or E / gamepad Y) after 5 s, survive a 3 s warp: status `extracted`. Extraction, timeout and the final victory keep shards; death and abandoning lose them. Verified reward = score + shards when kept, score alone on death (`rewardPoints`).
- UI: new HUD (`src/hud.js`), dock with hold-to-fire and hold-to-extract (`src/controls.js`, touch steering flies the ship just above the finger), pause menu (guest flights freeze), settings and flight manual (`src/menus.js`, device-only `src/settings.js`), report overlay without page reload (`src/practice-run.js`), synthesized sound cues and vibration, battery-saver graphics, 2D fallback (`src/render2d.js`), web app manifest and icons.
- Flight controller: `src/flight.js`. Removed the legacy engine modules (state, meteors, Bullets, powerups, UI, boss, gravity, playerimg, campaign, aiShip, game, googleAuth).
- Verified: 40 node tests (11 rules tests), headless Chromium playthroughs at 390x844 and 1440x900 of all three bosses, every weapon, extraction, death, pause, fly-again and the 2D fallback. Real iPhone/Android frame rate still to check.
- Boss art generated with Higgsfield (Warden, Hive Carrier, Dreadnought) sits in the owner's Higgsfield library; this workspace could not download it. Add the PNGs to `public/Sprites/` and point `BOSSES[*].art` at them.

## Dead buttons fix, solid hulls and signed-in hardening (2026-12-11, later)
- Cause of "no button works": `#abyss-intro` carried `hidden` but its own `display:grid` kept it laid out, invisible, over the whole page at z-index 60. Fixed with a global `[hidden]{display:none!important}`. Earlier checks used programmatic `.click()`, which skips hit-testing; `tools/e2e-touch.mjs` now drives every flow with real, hit-tested touches (guest, verified, and verified against an out-of-date server).
- Signed-in production play is verified (server) play whenever SP earning is on. The game and the Onda server must be on the same `RULES_VERSION`: deploy both. If they differ the game now abandons the server run and flies an unrewarded practice flight with a notice, instead of crashing.
- After a verified flight the hangar SP balance updates from the receipt and the account is re-read; "My ships" stays available; a pending reward no longer traps the pilot on the report (the server outbox credits it on the next sync).
- Ships are sculpted solids (`src/hull.js`): the sprite outline is inflated into a rounded hull with a keel, painted highlights add relief, stray marks in the image are ignored, the model is centred on its painted area and engines mount on the real tail. Outlines are antialiased (alpha to coverage). The pilot's ship keeps its proportions and is drawn 1.4x its hit area.
- Graphics quality "Auto" starts sharp and steps resolution down only when the device cannot hold ~42 fps (`watchPace` in `render3d.js`); "Battery saver" is 1x with half the particles.
- Also: ship explodes at the moment of death, mouse hover steers on desktop, pinch/double-tap zoom guards while flying, portrait prompt for phones held sideways, fallbacks for older Safari (`AbortSignal.timeout`, `crypto.randomUUID`, `dvh`).
- Art notes for the owner: `playerShip2_purple.png` and `playerShip3_orange.png` are the same picture; `playerShip3_red.png` is only 121x102; `playerShip1_green.jpg` is a JPEG on a white card (keyed out at load); `playerShip3_blue.png` has a stray icon in its top-left corner (ignored by the hull builder).
- Still unverified: frame rate and touch feel on physical iPhone/Android hardware.

## Owner recordings: touch guard, factions in the hangar, honest flight report (2026-12-23)
The owner recorded one full loop on an iPhone (hangar, flight, Kestrel IX, wormhole race, extraction). The Onda side is in `Ondapulse-/docs/web-polish/HANDOFF.md`, same date; deploy both.
- **Magnifier on double tap.** `src/touch-guard.js` (loaded by `src/deck.js`; the same file is kept in Ondapulse- `orbit/src` and `quantum/src`) cancels the touchstart on held controls (play surface, dock, landing prompt) and on the second tap of a double tap anywhere else, then gives a click-driven button its tap back. A cancelled touchstart is the only thing Safari's loupe respects; the old `dblclick`/gesture guards ran too late. Inputs, links, labels and anything marked `data-native-touch` are left alone. `src/deck-kit.css` also turns off selection and the callout everywhere except form fields.
- **Factions.** `src/faction.js`: hangar strip (side, level, your contribution), a sheet with both sides, the front line and top contributors, pledge with a confirm, and "Deposit N boss crystals · +X FXP". It draws only when the profile carries `factions`; an older server or `ABYSS_FACTIONS_V1=0` hides it. Actions: `joinFaction`, `depositLoot`.
- **Repairs.** A hull bar and a "Repair hull · N ◆" button sit in the hangar itself; the station button no longer changes its label to a repair price.
- **Stuck boosted roll.** "Recover respin" is now "Finish boosted roll" with a plain message when the server cannot settle it, and a destroyed hull's free replacement no longer waits for it (server change). The cause of the refusal is not known: Ondapulse- ISSUES W-26.
- **Flight report.** Bosses defeated counts guardians (it showed 0 after a kill); mission time is the whole sortie including planet and race (it showed 1:09 for a four-minute sortie); planet salvage, race places, stowed boss loot and hull wear are listed; the run id is an eight-character flight reference. The second button after an extraction says "Fly again", not "Restart game".
- **Words.** Flight checkpoints are "Stage" everywhere ("New game — Level 1" on a level 13 hull read as a reset). The race return screen says "Finished 6th of 6 · 15% of the Stage 2 wave skipped" instead of "Position 6 / 6".
- **Wormhole label** moves below the co-op chip while that chip is showing.
- `tools/mock-api.mjs` gained faction, vault, repair and deposit stand-ins (`/mock/config?factions=1&faction=dominion&vault=2&damage=3`).
- Verified: 102 node tests (5 new in `tests/touch-guard.test.mjs`), guest build, and real touch events in Chromium at 390x844 against the mock API: steer by drag, double tap on the play surface, double tap and hold Fire, Pause, hold Extract, report, hangar, deposit. `tools/e2e-touch.mjs` is out of date (it reads `__abyss`, which the game no longer exposes) and was not repaired.
- Still unverified: Safari on the owner's iPhone, which is the only place the loupe exists.

## Second look at the 24 December recordings: pauses, report, hangar, race finish (2026-12-24)
The owner sent six more recordings and asked for what the overnight batch left open. The Onda side, the contracts and the issue rows (W-34 to W-41) are in `Ondapulse-/docs/web-polish/HANDOFF.md` and `ISSUES.md`, same date; deploy both. No rules change: `src/abyss-simulation.js` is untouched.
- **Pauses.** A solo flight is no longer thrown away when the page is hidden or the connection stalls. `src/flight.js` holds the flight from the pause menu or when the page hides (`hold`, `freeze`, `resume`, `reconnect`); `src/authority-client.js` gained `session.hold()` (a beacon, so it survives the page going away) and `session.leave()`. It only works when the start answer carries `holds`; an older server, or `ABYSS_HOLDS_V1=0`, gives the old behaviour. Three pauses of 90 seconds, 20 seconds to reconnect. The report says why an unsaved flight ended (`stats.reason`).
- **Flight report.** Fits a phone; hull wear and boss loot are offered as buttons ("Repair hull · 19/22", "Deposit 3 crystals · +24 FXP") only when the server settled the flight (`nextSteps` in `src/practice-run.js`).
- **Hangar.** "Launch — Stage 1" at stage 1; My ships and Mission briefing open in place; notices float in `#hangar-notice` instead of pushing Launch; the deposit button stays put; hull bar only when damaged; "Boosted roll" naming, with a saved roll shown as saved and never as charged; focus rings after keyboard input only (`html.pointer-input`, set in `src/deck.js`).
- **Flight screen.** One hull number; the queue hint once per flight; toasts yield to the landing prompt; the wormhole label says what it is worth and counts down; large shockwaves are thin rings.
- **Race.** `src/wormhole.js` calls the finish over the last race frame (`finishCard`, wording in `src/race-result.js`), fetches the race's files when the landing choice appears (`warmRace`), and the tunnel keeps moving on the compositor while the race loads.
- `tools/mock-api.mjs` gained `holds`, `holdMs`, `outage` and `/mock/tick`.
- Verified: 109 node tests (4 new), `tsc`, guest build, `tests/phone-hangar.py`, and real touch events in Chromium at 390 wide against the mock: pause, hidden page, outage, no pauses left, pause past the limit, extraction report, hangar panels. The finish card ran through the real host code with a stand-in race page.
- Still unverified: Safari on the owner's iPhone. Lock the phone mid-flight for ten seconds and come back: the flight should be waiting.

## AAA directive V2.0 (2026-12-24)

No code changed here. The owner played two full loops on the phone after the push above, listed 32 requests, and asked for a maximum-effort pass to AAA quality plus a better, more 3D desktop edition under the same rules. The brief for that work is in the Ondapulse- repository: `SHEETY_ABYSS_WEB_AAA_DIRECTIVE_V2.0.md` (root), with the matching entry in `docs/web-polish/HANDOFF.md` and issue W-42.

What it means for this repository, in the order the directive takes it:

- **First removals (M0):** the guest "Stage n · m banked · Sign in here within 30 days" line (`src/shipSelector.js`), Landing suit and, on touch devices, Ultra (`SheeTyGame.html`, `src/settings.js`, `src/loadout-row.js`), the percentages on the roll (`src/ship-reveal.js`), "PWR" and the bolt-LV chip (`src/hud.js`), "QUANTUM SHEET" in the tunnel (`src/wormhole.js`); "Return to Universe" on the report (`src/practice-run.js`).
- **Flight rules:** a version bump with a shorter clock, a stored shield that fires itself at half hull with a cooldown, a longer boss entrance, bosses with armour, parts and phases, and a wormhole that opens in clear view. `src/abyss-simulation.js` stays byte-identical to the server's copy.
- **Presentation:** a 3D station hub with faction, then pilot, then ship; real hull models in place of the inflated sprite (`src/hull.js`); a rebuilt flight HUD; a dive into the planet with no loading card; a named wormhole tunnel that is the race's loader; an exit shot back into the top-down field; a debrief screen; a desktop camera with depth.
- **To confirm before building on it:** whether a guest's ship and shards survive between visits (finding H1 in the directive).

The owner's recordings and frames from them are not in Git.

