# Abyss release asset review

On December 2, 2026, the owner confirmed that SheeTy Abyss was an original ChatGPT-created game for them and that its assets were legally purchased and should be included. The repository does not need a public root license to establish that authorization. This record relies on the owner's confirmation for game asset usage and does not assert independent inspection of purchase receipts or individual license contracts.

| Material | Release disposition |
| --- | --- |
| Game source, campaign, combat and UI | Owner-authorized original project. |
| Ship, boss, meteor, bullet, powerup sprites and animated level backgrounds | Owner-confirmed purchased game assets restored in the guest build. |
| In-game soundtrack Sonic.mp4 and sound effects | Included with the owner's confirmation of game assets. |
| Historical remote fonts | Existing system fallback retained. External font imports removed. |
| Separate historical website videos, marketing art and legacy pages | Excluded from the guest package. Any parent portal use requires its own reviewed asset selection. |
| Node build toolchain | Lockfile declares MIT, ISC, Apache-2.0, BSD-3-Clause and 0BSD. Build dependencies stay outside the deployed game. Generated output includes the Vite license notice. |

The guest build copies media files only from the game's public/Sprites, public/Levels and public/Sounds directories, preserving the approved visuals and original animation. HTML, scripts, editor metadata and unrelated legacy website content are excluded. Keep purchase records privately for later individual license verification if needed. Historical generated replacements remain in Git history.
