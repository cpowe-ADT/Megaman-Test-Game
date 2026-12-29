# Sprite Image Generation Runbook
- Status: canonical
- Owner scope: tools, content
- Last reviewed: 2026-09-10

This project uses a hybrid sprite strategy:
- Runtime: local assets only.
- Authoring: optional API/image generation and import tooling.

## 1) Generate Prompt Pack from Boss Metadata
```bash
npm run sprites:prompts
```

Outputs:
- `output/imagegen/prompts/index.json`
- `output/imagegen/prompts/<boss-id>.md`

> v1.2 boss attack sheets (2026-12-29) were drawn by ChatGPT's image tool through the Codex command line, then cut with `scripts/sprites/hf_sheet_to_atlas.py` like any other sheet (command in the bosses section below).

## 2) Generate Images with Higgsfield (primary path, 2026-09-10)
Original character art is generated as a whole sprite sheet and cut by script, so a sheet can be regenerated and re-cut in one pass.

1. **Generate** with Higgsfield `gpt_image_2` (4:3, 1k, quality medium) through the Higgsfield MCP or `higgsfield generate create gpt_image_2 --prompt "..." --aspect_ratio 4:3 --resolution 1k --quality medium --wait`. The prompt asks for an exact grid of equal square cells on flat `#FF00FF`, one character facing right, same size in every cell, one animation per row. The warden prompts and job ids are in `assets/sprites/source/bosses/boss_sheets_hf_v1_20260910.prompts.md`.
2. **Save** the sheet as `assets/sprites/source/<family>/<name>_sheet_hf_v<n>_<date>.png` and add an `original-generated` entry to `assets/sprites/source/free-source-attribution.v1.json`, then `npm run credits:build`.
3. **Cut** with `scripts/sprites/hf_sheet_to_atlas.py`: it splits the grid, keys the magenta (with a fringe pass), box-downsamples each cell to the runtime cell size, hardens alpha, quantizes to 32 colors so the result stays pixel-crisp, sits every frame on a shared baseline, writes `<typeKey>.png` + `<typeKey>.json` with frames named `<typeKey>/<anim>/<index>`, and upserts the manifest entry.

```bash
.venv/bin/python scripts/sprites/hf_sheet_to_atlas.py \
  --in assets/sprites/source/bosses/boss_tide_reaver_sheet_hf_v1_20260910_b.png \
  --type-key tide_reaver --category bosses --grid 4x3 --cell 64 \
  --anims "idle=0-3,move=4-7,shoot=8-11" --baseline 60
```

4. **Check** with `npm run sprites:validate`, then `npm run test:visual-sweep` for boss-room screenshots under `output/mission-visual-sweep/`.

Conventions:
- Boss atlases: 4x3 grid, 64px cells, rows `idle`, `move`, `shoot` (four frames each). The roster's `spritePlan.frame` still sets the physics body; the visual cell can be larger.
- Baseline 60 puts feet or jets 4px above the cell bottom; the roster origin (about 0.86) lands the contact point on the floor.
- Regenerate a whole sheet rather than patching frames, so style stays consistent.
- Generated art is original IP. Every ripped skin is retired (bosses 2026-09-10, the hero in 05c on 2026-09-24); the hero cut is `--category player` with `--body-height`, `--flash-cells`, `--body-only-cells` and `--append` (`docs/art/hero-sheets.md`, `scripts/sprites/cut_hero_v1.sh` for the exact commands).

## 2b) Generate Images with the imagegen skill (legacy)
This uses the existing imagegen skill CLI:
- Script path: `/Users/thristannewman/.codex/skills/imagegen/scripts/image_gen.py`

Example:
```bash
python /Users/thristannewman/.codex/skills/imagegen/scripts/image_gen.py generate \
  --prompt-file output/imagegen/prompts/sentinel_rook.md \
  --out output/imagegen/renders/sentinel_rook.png
```

## 3) API Key Behavior
- If `OPENAI_API_KEY` is not set, prompt generation still works.
- Missing key does **not** block game runtime.
- Runtime continues using generated placeholder textures or manually imported atlases.

## 3b) Convert Concept Sheet -> Runtime Atlas
Use the built-in slicer to turn a sheet into a Phaser atlas and register it in manifest:

```bash
npm run sprites:slice -- \
  --in assets/sprites/source/enemies/enemy_gunner_bot_sheet_v1_20260207_202115.png \
  --out assets/sprites/enemies/enemy_gunner_bot \
  --typeKey enemy_gunner_bot \
  --grid 8x6 \
  --anims "idle=0-5,run=6-13,attack=14-19"
```

Outputs:
- `assets/sprites/enemies/enemy_gunner_bot/enemy_gunner_bot.png`
- `assets/sprites/enemies/enemy_gunner_bot/enemy_gunner_bot.atlas.json`
- manifest update in `assets/sprites/manifest.v1.json` (and compatibility copy `assets/sprites/manifest.json`)

## 4) Validate Manifest
```bash
npm run sprites:validate
```

## 5) Import from Remote Sources (Optional)
Dry-run first:
```bash
npm run sprites:import -- --dry-run
```

Actual download:
```bash
npm run sprites:import -- --overwrite
```

## 6) Runtime Loading Contract
`src/scenes/Preload.ts` validates the manifest and loads atlas entries only when:
- `status` is `ready`
- both `source.runtimeImage` and `source.runtimeData` are defined

If not, runtime keeps placeholder-generated textures.

## V12-08 second boss atlases

Use the prompts and references in `assets/sprites/source/bosses/attacks_v12.prompts.md`.
Each row runs from early wind-up to late wind-up (60%), strike and recovery or landing.
Cell 4 is the standing reference. Scale all poses from its 48px height, letting long
weapons spill 16px past the cell (`--overflow 16`) so no pose shrinks. `--palette-from` matches the base atlas palette and `--match-tone` its light and
dark spread, so a new sheet does not sink into the background. Baseline 60 is exclusive.
Run with Python and Pillow from the repository root.

```bash
.venv/bin/python scripts/sprites/hf_sheet_to_atlas.py --in assets/sprites/source/bosses/sentinel_rook_attacks.png --type-key sentinel_rook_attacks --grid 4x4 --cell 64 --baseline 60 --body-height 48 --scale-ref-cells 4 --generator "OpenAI image generation through Codex" --anims giga_hop=0-3,guard_shot=4-7,stomp_shock=8-11,rook_barrage=12-15 --palette-from assets/sprites/bosses/sentinel_rook.png --match-tone --overflow 16
.venv/bin/python scripts/sprites/hf_sheet_to_atlas.py --in assets/sprites/source/bosses/ferro_blade_attacks.png --type-key ferro_blade_attacks --grid 4x4 --cell 64 --baseline 60 --body-height 48 --scale-ref-cells 4 --generator "OpenAI image generation through Codex" --anims vector_slice=0-3,mag_disc=4-7,polar_snare=8-11,disc_storm=12-15 --palette-from assets/sprites/bosses/ferro_blade.png --match-tone --overflow 16
```

### Remaining eight bosses

Use the standing or closest equivalent reference cell listed below. Omega's idle
bounds are [20, 24, 105, 112) in a 128 px cell. Centre its sphere near (63, 68)
with offsets for the moving panels (both plus the overflow).

```bash
.venv/bin/python -B - <<'CUT'
import sys
from scripts.sprites import hf_sheet_to_atlas as cutter

# Boss, idle height, scale reference, ordered rows
sheets = [
    ('pyro_maw', 55, 0, 'serpent_stream ignition_dash blaze_lob magma_geyser signature'),
    ('tide_reaver', 37, 3, 'jet_levitate lance_volley riptide_crash maelstrom'),
    ('volt_hopper', 45, 4, 'capacitor_charge rail_shot impulse_dash storm_grid'),
    ('basalt_titan', 43, 3, 'fault_punch basalt_barrage crustquake tectonic_rift signature'),
    ('mire_wraith', 40, 8, 'toxic_slide glob_lob toxic_bloom miasma_flood signature'),
    ('gale_vixen', 46, 7, 'turbine_slice aero_volley cyclone_lift tempest'),
    ('glacier_ronin', 50, 4, 'glacier_slide frost_draw shard_rain absolute_zero'),
    ('omega_core', 88, 2, 'directive_volley lockdown_pulse core_ram override_cascade final_directive signature'),
]

for boss, height, ref, rows in sheets:
    attacks = rows.split()
    anims = ','.join(f'{name}={4*i}-{4*i+3}' for i, name in enumerate(attacks))
    cell = 128 if boss == 'omega_core' else 64
    if cell == 128:
        offsets = iter([
            (0,0), (0,0), (0,0), (0,0),
            (0,0), (0,0), (0,0), (0,0),
            (-5,0), (-20,0), (-14,0), (-5,0),
            (0,0), (0,0), (0,0), (0,0),
            (0,0), (0,0), (0,0), (0,0),
            (0,-5), (0,-9), (0,4), (0,6),
        ])
        def center(w, h, size, baseline):
            dx, dy = next(offsets)
            return 79 - w//2 + dx, 84 - h//2 + dy
        cutter.baseline_position = center
    sys.argv = ['cut', '--in', f'assets/sprites/source/bosses/{boss}_attacks.png',
                '--type-key', boss + '_attacks', '--grid', f'4x{len(attacks)}',
                '--cell', str(cell), '--baseline', '118' if cell == 128 else '60',
                '--body-height', str(height), '--scale-ref-cells', str(ref),
                '--generator', 'OpenAI image generation through Codex', '--anims', anims,
                '--palette-from', f'assets/sprites/bosses/{boss}.png', '--match-tone', '--overflow', '16']
    cutter.main()
CUT
```
