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
| Unconditional | `uncond_crowd.mp4` | 16:9 | MimicBench `uncond_generation`, `render.py crowd` |
| Push recovery | `uncond_push_matrix.mp4` | 1278:720 | MimicBench `uncond_push3p0`, `render.py matrix` (rows: Ours, ARDY+SONIC open, latent diffusion) |
| Sparse comparison | `sparse{5,3,1}pt_{ours,ardy_open,ardy_closed,maskedmimic}.mp4` | 3:4 | MimicBench keypoint results, `render.py clip` (episode 594 of mini10; played in sync) |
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
