# Abyss release asset review

The owner confirmed SheeTy Abyss is their original ChatGPT-created game and authorized ecosystem distribution on December 2, 2026. The absence of a repository license does not establish a lack of owner rights. This statement applies to the game source and does not grant rights to unrelated third-party media.

| Material | Disposition |
| --- | --- |
| Original campaign, combat, UI, score logic | Retained. Owner's game-source authorization recorded. |
| Historical ship/meteor/laser/powerup PNG and JPEG sprites | Names resemble Kenney space-shooter packs, some of which are CC0. Exact file provenance has not been established, including recolors and the embedded bullet PNG. Replaced in the public guest build by original vector artwork retaining ship variants and colors. |
| Historical meteor GIF and level animations | Provenance unverified. Original procedural star fields, animated drift and rotating rogue meteor replace them in public guest output. |
| Sonic.mp4, effects and other music | Recording and composition rights unverified. Original synthesized soundtrack and four effects generated during the build. |
| Orbitron remote fonts | Guest styling uses existing system fallback. Removed external imports. |
| Historical marketing images, black-hole videos, music, Godot assets, HTML demos and files under public/assets | Retained in source history but excluded from guest output. No blanket approval for use by the parent portal. |
| Node toolchain | Lockfile declares MIT, ISC, Apache-2.0, BSD-3-Clause and 0BSD. Build dependencies remain outside the deployed game. Vite notice is included with its generated output. |

The generator in tools/release-media.mjs is the source for shipped gameplay media. Vite copies none of the legacy public directory. The original files remain available for future asset-specific restoration with documented source and rights. The game server serves only the built guest page, its generated assets and health endpoint.

Reference for the apparent historical sprite family: https://kenney.nl/assets/space-shooter-remastered (CC0). Exact matching of the historical files is unverified.
