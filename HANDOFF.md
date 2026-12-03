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
