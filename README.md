# DynaFlow+ project page

Static page, no build step. Served by GitHub Pages at `https://kdyun0118.github.io/dynaflow-plus/`
once this folder is pushed to a repo named `dynaflow-plus` with Pages enabled (branch `main`, folder `/`).

```
index.html              page content
static/css/style.css    styles (colors match the paper figures)
static/js/main.js       video loading, flow-time slider, mode selector, sync, lightbox
static/images/          figures converted from the paper + og-image.png for link previews
static/videos/          drop mp4 files here
tools/encode.sh         ffmpeg helper for web-ready clips
```

## Preview locally

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

## Adding videos

Every video slot shows its expected filename while the file is missing.
Encode the clip and save it under that name; nothing in the HTML needs to change.

```bash
tools/encode.sh raw/clip.mp4 static/videos/tracking_bones_01.mp4        # 960 px wide, crf 26
tools/encode.sh raw/teaser.mp4 static/videos/teaser.mp4 1600 24         # wider, higher quality
```

Aim for under ~5 MB per clip (GitHub's hard limit is 100 MB per file, 1 GB per repo).
Clips loop, so trim them to a clean loop of roughly 5–15 s.

### Slots

| Section | File(s) | Aspect | Source |
|---|---|---|---|
| Teaser | `teaser.mp4` | 16:9 | to do: 15–20 s montage |
| Flow time | `flowtime_<ep>_t000.mp4`, `_t025`, `_t050`, `_t075`, `_t100` for ep 924, 864, 923, 71 (dropdown) | 16:9 | MimicBench `page/simulate.py` + `render.py` (same reference, only t₀ differs; played in sync) |
| Flow time, 6 samples (default) | `flowsamples_<ep>_t000.mp4` … `_t100` for the same 4 clips | 16:9 | `render.py samples`: seeds 0–5 overlaid, translucent; reference beside |
| Control modes | `interface_full.mp4`, `interface_vr6`, `interface_kp5`, `interface_kp3`, `interface_kp1`, `interface_none` | 4:3 | MimicBench `page/simulate.py` + `render.py` (one clip, every mode) |
| Tracking (highly dynamic) | `tracking_hard_{flip090,flip180,flip360,hero_landing,high_jump_turn,getup_prone,dance,one_leg_hop}.mp4` (BONES-SEED-quarter ep 20869, 20870, 26743, 20874, 28546, 28517, 22383, 25242) | 4:5 | MimicBench `track-vrkp`, `render.py clip --style clean --size 768x960 --elevation -8 --lookat-z 0.8 --ghost-offset 0.7 --distance 2.5`; camera azimuth 135 except flip090 (`--azimuth 15 --ghost-offset 1.0 --distance 3.4 --pan 0.12`: looking along the flip's rotation axis), flip360 (`--azimuth -45`, it starts facing +y), and high_jump_turn / dance / one_leg_hop (front view: `--azimuth 95` / `92` / `92`) |
| Tracking (unseen) | `tracking_lafan_{sprint,getup,dance,fight,hop}.mp4` (LAFAN1 ep:start[s] 27:103 (7 s), 8:84, 3:90, 17:19 (8 s), 19:155 (9 s)) | 4:5 | same as above; azimuth 135 (sprint, the MimicBench viser default view: `--ghost-offset 1.1 --distance 3.0 --follow-smooth 0.3`), 170 (get-up, front), 135 (dance, spins throughout), -157 (fight: front three-quarter on the window's mean heading), 135 (hop, `--follow-smooth 0.5`) |
| Unconditional | `uncond_overlay.mp4` | 16:9 | rollouts from one pose, one color per seed (`rollouts_step50000_fs4_n2048_seed0__k25_overlay_seed0_mix.mp4`, re-encoded: H.264, 30 fps, crf 28) |
| Push recovery | `uncond_push_matrix.mp4` | 1278:720 | MimicBench `uncond_push3p0`, `render.py matrix` (rows: Ours, ARDY+SONIC open, latent diffusion) |
| Sparse reel | `sparse_reel_{flip360_1pt,boxing_3pt,dance_5pt,getup_3pt,jogspin_1pt,onelegjump_5pt}.mp4` (BONES-SEED-mini10 ep 10698, 10120, 8733, 11617 (10.5 s), 5042, 10101; tasks pelvis_tracking / keypoint_tracking_3pt / _5pt) | 4:5 | MimicBench Ours `gen`, `render.py clip --style clean --size 768x960 --elevation -8 --lookat-z 0.8 --pelvis-radius 0.065 --pelvis-axes 0.18` (pelvis target's orientation as x/y/z axes); azimuth / distance: flip -28 / 2.6, boxing 110 / 2.4, dance 130 / 2.4, getup 60 / 2.7 (`--lookat-z 0.65`), jog-spin -45 / 2.8 (`--follow-smooth 0.4`), one-leg jump 127 / 2.4 |
| Sparse comparison | `sparse_{burpee,jump,reach,cheer,wave,knees,jazz,jog}_{5,3,1}pt_{ours,ardy_open,ardy_closed,maskedmimic,scalebfm,scalebfm_local}.mp4` (BONES-SEED-mini10 ep 10038 burpee: baselines fall; 4671 reaching down: nobody falls, baselines miss the hand/foot targets; 594 sideways jog: baselines drift; 10037 broad jump: baselines fall; nobody falls, baselines miss hand/foot targets: 6766 cheering, 12888 two-hand wave, 10085 high-knee jog, 8826 jazz cross step) | 3:4 | MimicBench keypoint results, `render.py clip --style clean --size 600x800 --elevation -8 --pelvis-radius 0.065 --pelvis-axes 0.18`; burpee `--azimuth 150 --distance 2.3 --lookat-z 0.6`, reach `--azimuth 140 --distance 2.7 --lookat-z 0.6 --pan -0.3`, jog `--azimuth 41 --distance 2.4 --lookat-z 0.8 --follow-smooth 0.5`, cheer `--azimuth 120 --distance 2.5 --lookat-z 0.9`, wave `--azimuth 110 --distance 2.4 --lookat-z 0.85`, knees `--azimuth 160 --distance 2.5 --lookat-z 0.8 --follow-smooth 0.5`, jazz `--azimuth 135 --distance 2.5 --lookat-z 0.8 --follow-smooth 0.5`, jump `--azimuth 160 --distance 2.6 --lookat-z 0.7 --follow-smooth 0.5` (script: MimicBench `page/render_cmp.sh`; ScaleBFM is `scalebfm-xl` with `vr5-kp-{global,local}` / `vr3-kp-{global,local}` / `pelvis-kp-{global,local}` per level; its two columns are commented out in `index.html`, and uncommenting them is all it takes to show them); played in sync. The per-clip falls / MPKPE / G-MPKPE under each video are that episode's row of the same results, dumped by MimicBench `page/cmp_stats.py` into the `stats` table in `main.js` |
| Real world | `real_teleop.mp4` (16:9), `real_walk`, `real_squat`, `real_lunge`, `real_wave` (9:16) | | to do: hardware footage |
| Terrain | `terrain_01`–`03` | 4:3 | to do: depth-conditioned policy |

The simulation videos are rendered by `page/render.py` in the MimicBench repo (server7, `Shared/MimicBench/page/`),
from stored rollouts or from `page/simulate.py` runs; the exact commands are in `page/README.md` there.

Aspect ratios are set per slot with `style="--ar: 16/9"` in `index.html`; videos are center-cropped to fill.
Add `data-poster="static/images/xxx.jpg"` to a slot to show a still frame while it loads.

## Before going public

- [x] Author list and affiliations (`index.html`, header)
- [ ] Paper / arXiv / Video / Code links: set `href`, remove `disabled` and `data-tooltip`
- [ ] BibTeX with the arXiv id
- [ ] Add the paper to the personal site's `_data/publications.yml` with `project_page: https://kdyun0118.github.io/dynaflow-plus/`
