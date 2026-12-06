# Licensing and asset review

## Repository status

- The uploaded repository does not contain a root `LICENSE` file.
- The README attributes Yu-Gi-Oh! card artwork and marks to Studio Dice / SHUEISHA, TV TOKYO and KONAMI, and identifies the original Forbidden Memories soundtrack as Konami material.
- The new Free Duel logic and UI written for this branch are project code, but the absence of a repository license means no reuse or redistribution permission should be inferred for the original repository as a whole.

## Third-party datasets

The Teana, Jono and Seto deck-pool facts in `src/duel/forbidden-memories/duelist-decks.ts` were transcribed from FM Castell Mods guide pages. Those pages describe their game data as originating from the original disc. This factual reference does not automatically grant a license to redistribute any separate dataset, artwork, images, sound, or source code from other repositories.

### Forbidden Memories card and fusion data (added with Fusion/Guardian Stars)

- Source: sg4e/YGOFM-gamedata, `sqlite/fm-sqlite3.db` (commit 9100c059b2a860fe8d6c7da4c1a27f6aef761a54, SHA-256 `e016ee97c6d8f4ca7063d6ab8c1c0d1026d99f514ac18db6a97496eff38f70`). Repository license: MIT. The license text is kept at `src/duel/forbidden-memories/data/LICENSE-YGOFM-gamedata.txt` as MIT requires.
- Imported: card id, name, type, ATK/DEF, level, Guardian Stars, Star Chip price and fusion pairs (`fm-cards.json`, `fm-fusions.json`), plus the equip compatibility pairs (`fm-equips.json`). No artwork, images, audio or game binaries were imported.
- The underlying facts originate from Konami's game. The MIT license covers sg4e's compilation, not Konami's rights; treat public distribution with the same caution as the other Yu-Gi-Oh! material.
- Audited but not imported: wallasace/yugioh-fm-fusion (MIT for code/data compilation; bundles card images under a fair-use note, so none of its assets were copied; only its documentation was used as a rules reference) and krystalgamer/memories-decomp (no license file; contains no game data, so nothing was imported). The CPU AI follows the behaviour described in krystalgamer/Yu-Gi-Oh-Forbidden-Memories-Recompiled `notes/ai-hard-mode-research.md` (no license file): facts only, no code or data copied.

Before public distribution:

1. Confirm the right to redistribute the original Mathz36 repository code.
2. Review the license of every imported database or source file separately.
3. Do not package original game art, card scans, music, logos, ROM/ISO files, or proprietary game files without permission.
4. Prefer user-supplied legally obtained assets or newly created original artwork where permissions are unclear.

This document is a technical risk note, not legal advice.
