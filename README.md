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

| Section | File(s) | Aspect | Notes |
|---|---|---|---|
| Teaser | `teaser.mp4` | 16:9 | 15–20 s montage |
| Flow time | `flowtime_t000.mp4`, `_t025`, `_t050`, `_t075`, `_t100` | 16:9 | **Same reference, same camera, same length**; only t₀ differs. Played in sync. |
| Control modes | `interface_full.mp4`, `interface_vr6`, `interface_kp5`, `interface_kp3`, `interface_kp1`, `interface_none` | 4:3 | One clip per mode; show the target keypoints in the render if possible |
| Tracking | `tracking_bones_01`–`06`, `tracking_lafan_01`–`04` | 1:1 | Robot + reference ghost |
| Unconditional | `uncond_seed_01`–`06` | 1:1 | Same start pose, different seeds |
| Push recovery | `uncond_push_01`–`03` | 1:1 | 3 m/s push at 4 s |
| Sparse comparison | `sparse{5,3,1}pt_{ours,ardy_open,ardy_closed,maskedmimic}.mp4` | 3:4 | 12 clips; the 4 clips of one level play in sync, so use the same target and length |
| Real world | `real_teleop.mp4` (16:9), `real_walk`, `real_squat`, `real_lunge`, `real_wave` (9:16) | | |
| Terrain | `terrain_01`–`03` | 4:3 | |

Aspect ratios are set per slot with `style="--ar: 16/9"` in `index.html`; videos are center-cropped to fill.
Add `data-poster="static/images/xxx.jpg"` to a slot to show a still frame while it loads.

## Before going public

- [x] Author list and affiliations (`index.html`, header)
- [ ] Paper / arXiv / Video / Code links: set `href`, remove `disabled` and `data-tooltip`
- [ ] BibTeX with the arXiv id
- [ ] Add the paper to the personal site's `_data/publications.yml` with `project_page: https://kdyun0118.github.io/dynaflow-plus/`
