# The Section Cut: daily content pipeline

Instagram page: @the_section_cut. Construction details shown as cut-open ("section cut") drawings, explained in short narrated videos. English. The owner has approved automatic posting.

## Current format (from December 2, 2026): video only, two a day

The owner asked for videos only. Do not make carousels, still images or quiz stories any more.

Each day has two different videos on two different topics: one for the morning and one for the night. Each video goes out twice: as a reel that is also shared to the feed (on Instagram a video in the feed is a reel), and as a story using the same file.

Folder `dayNN/`:

| File | Spec |
| --- | --- |
| `am-reel.mp4` | Morning video. 1080x1920, 30 fps, H.264 + AAC, 25 to 30 s, narrated. The hook lands in the first second. The opening title card is the cover. On-screen cards repeat the narration for sound-off viewing. Closes with a real-life payoff line, then a save or send prompt with "Follow @the_section_cut" and the three pages under it (see "The three pages on every video"). |
| `pm-reel.mp4` | Night video. Same spec, a different topic. |
| `captions.txt` | One caption per video, 6 to 8 hashtags each. |

Each video is its own key for the scripts: `dayNNam` and `dayNNpm` (for example `src/scene-day04am.js`, `days/day04am.json`, `DAY=day04am node render.mjs reel`). The scene file needs only the reel; skip slides and story drawings.

In `TOPICS.md`, record them as "Day N AM: ..." and "Day N PM: ...".

## Second format (from December 17, 2026): "Parts of ..." reels

The owner sent a benchmark reel (a photoreal stair, one part at a time lit up and labelled) and asked for posts like it. A topic in `TOPICS.md` that starts with "Parts of" is made this way: a photoreal 3D model in a white room instead of a flat cut-away drawing, with the same size, length, narrator, brand colours, captions and posting steps. Everything about it is in `parts/README.md`; `parts01-stair/reel.mp4` is the reference. Any other topic is a section-cut video as described here.

A "Parts of" video made by the daily routine is still filed as `dayNN/am-reel.mp4` or `dayNN/pm-reel.mp4`, with its scene file at `parts/scene_<object>.py` and its words at `parts/specs/dayNNam.json` or `parts/specs/dayNNpm.json`.

## Photoreal "why" videos (first one December 23, 2026)

The owner sent a second kind of benchmark (a photoreal concrete cantilever cut open to show its rebar, with the stressed part lit red) and asked for a video like it. `bonus-balcony/reel.mp4` is the first: a "why" explainer told in steps like a section-cut video, but drawn like a "Parts of ..." video, as a photoreal 3D model, cut on one plane so the steel shows. It adds a red light on concrete that is stretched and a blue one on concrete that is squeezed, a close shot of the bars, and a second version of the model (the same balcony with no steel, cracked) on the same camera. Same size, length, narrator, cards and posting steps as every other video. The scene is `parts/scene_balcony.py` and the video is put together by `parts/compose_balcony.py`; see `parts/README.md`. Use this look when the owner asks for it or when a structure topic is about what goes on inside the concrete.

The second is `bonus-columns/reel.mp4` (made December 23, 2026, for December 25): "Square or round: which is stronger?", two columns under the same weight, after the owner sent a benchmark reel of a square and a round column. It adds a second and a third version of the model on the same cameras (the columns with a window cut in each, and the columns overloaded), a dissolve from one to the next, and a fixed meaning for the two colours: red is what fails or pushes, blue is what holds. Scene `parts/scene_columns.py`, video `parts/compose_columns.py`.

The third is `bonus-frenchdrain/reel.mp4` (made December 25, 2026; posted December 26 in the evening on Instagram and TikTok at the owner's request): "What's under this strip of river rock?", a French drain built in five stages (trench, filter fabric, pipe on a gravel bed, gravel fill, river rock), then the water followed down with blue arrows. The owner sent a benchmark reel of a photoreal trench cut open beside a house and asked for that type of graphics; he was told plainly that the benchmark is AI-generated video and ours is a path-traced 3D model, was sent a test still, and said that was fine. It is a build told in steps: every stage is the same scene on the same camera with one more layer in it, and each step dissolves to the next (the stone fills from the bottom up). Scene `parts/scene_frenchdrain.py` with `parts/fd_geom.py`, video `parts/compose_frenchdrain.py`; see `parts/README.md`.

### Realistic outdoor render (asked for by the owner on December 24, 2026)

After seeing the two December 25 videos in the studio room, the owner asked why they did not have the look of the reference reels, and then said: keep the labels and the voice, but make the rendered model look realistic. Both were remade that morning and this is now the look for the photoreal videos (`scene_columns.py`, `scene_retwall.py`); the cards, labels, pill, narrator and cameras did not change.

What makes the difference, in the order it matters:
- **A real place instead of the room.** The columns stand on a damp floor slab on a building site (a concrete frame going up, a tower crane, the site fence, stacks of material). The retaining wall is cut out of a landscape: the wall runs far back, with lawn in front and behind, and the cut shows the layers under it (subsoil, a stony clay, rock) down past the bottom of the frame, so no floor is ever seen.
- **Daylight.** A sky texture lights the scene (`sky_world`: no sun disc; strength about 0.11 with the AgX view) and a sun lamp with a small angle (1.2 degrees) gives crisp shadows. Thin cloud is painted in for the camera only.
- **Distance.** Every shot has depth of field (`fstop` on the shot: 1.4 to 2.8 for wide shots, 4 to 5.6 for close ones), and far things fade toward the sky colour (`hazed(material, distance)`). Background models are simple; out of focus and hazed, they read as real. Keep trees far away (a tree line 100 m or more off): close up, simple trees look like toys.
- **Weathered concrete.** `weathered()` adds rain streaks and uneven patches; `grid_lines()` adds form seams and saw-cut joints; tie holes are small dark plugs; the round column has the spiral seam of a tube form; the slab has damp, shiny patches.
- Lettering on an object is real geometry (`stencil()`), so it sits in the light like everything else.

Costs: a still takes 3 to 6 minutes instead of 2 to 4 (18 samples is enough with the denoiser), and the retaining wall scene has about 2 million blades of grass. Building many spheres one at a time with `bmesh.ops.create_icosphere` gets slower with every one; `broadleaf()` makes one and copies it.

## Earlier format (Days 1 to 3, no longer made)

Days 1 to 3 also had a carousel (`post-slide-N.jpg`, 1080x1350) and a still quiz story (`story.jpg`). Their files stay in place.

`day01/reel.mp4`, `day02/reel.mp4` and `day03/reel.mp4` are the reference for look and quality. Match them.

## Look

- Sky-blue gradient background, flat vector cut-away illustration.
- Navy cards `#141B34`, white text, orange accent `#F7941D`, hint text `#FFC56B`.
- Font: Poppins (Bold for titles, Medium for body).
- Numbered orange badges on the parts being explained.
- Footer pill with the logo (`pipeline/assets/logo.png`), `@the_section_cut` and, under it, `Instagram · TikTok · YouTube` (see the next section).

## The three pages on every video (from December 24, 2026)

On December 23, 2026 the owner asked that, from now on, every video names his three pages, so that a viewer on one can follow the other two. The handle is the same on all three: `@the_section_cut` on Instagram, on TikTok and on YouTube (YouTube shows it as `@The_section_cut`; handles there ignore capitals). Every video, in every format, carries it twice:

1. The pill, bottom left, on every frame before the closing card: the logo, `@the_section_cut` in white, and under it `Instagram · TikTok · YouTube` in the hint colour. It is 484 x 92 px at x 48, y 1378 to 1470. Most viewers leave before the end, so this is the one most of them see.
2. The closing card, three lines: the save or send line in orange, `Follow @the_section_cut` in white, `on Instagram · TikTok · YouTube` in the hint colour.

Names in words only: no platform logos (see Rules). Do not shorten it to one or two of the three, and do not move it.

Where it is drawn:

- "Parts of ..." and photoreal videos: `draw_handle` and `draw_cta` in `parts/compose.py` and `parts/compose_balcony.py`. Nothing to do for a new video; it comes out with the label.
- Section-cut videos: `pagesPill()` and the three-line closing card in `src/scene-day21am.js` and `src/scene-day21pm.js`. Copy one of these two for a new scene, not an older one: scene files before Day 21 have no pill and a two-line card. Lay the drawing out so that no label, badge or moving part sits under the pill (x 48 to 532, y 1378 to 1470) while it is on screen. The two Day 21 scenes were drawn before the pill existed, so a badge or two of theirs sits under it; do not copy that. `src/scene-day22am.js` (December 24, 2026) was laid out with the pill in place, with its floor at y 1366, just above the pill; it also has a round window that shows a small part several times larger (`lens`).
- A finished video made before this date that is going out again (an Instagram hit posted to YouTube or TikTok, for example): `parts/relabel.py` covers the old pill and the old closing card with the new ones and leaves the rest of the picture and the sound as they were. It works on videos made with `parts/compose.py` or `parts/compose_balcony.py` (December 17, 2026 onward). An old video was laid out around the old, smaller pill, so the script looks at every frame and picks the pill that covers no label: the standard one, `narrow` (the same two lines with a small logo, 404 px wide) or `wide` (one line, no taller than the old pill, about 730 px wide; "Parts of" videos usually need this one, because their labels come down to 4 px above the old pill). `pill=` forces one. Look at a few frames before posting. `bonus-balcony/reel.mp4` was relabelled (narrow) on the night of December 23, 2026, before it was posted. On December 26 the owner said again that every video must show all the channels, and the three most-viewed Instagram videos (Day 16 PM wall frame, Day 20 PM steel beam, Day 19 AM roof truss) were relabelled for him to post on YouTube and TikTok; the files in their day folders were left as they were. For an older section-cut video, change its scene file as above and render it again.

Before handing a video over, look at one frame from the middle and one from the end and check that both show all three names, spelled as above.

## How Day 1 was made

- `src/scene.js` draws everything as SVG in the browser: shared helpers (`card`, `badge`, `footer`, `pill`, `stage`) plus the Day 1 illustration (`section`, `drawSlide`, `drawStory`, `drawReel`). For a new topic, copy it and redraw the illustration; keep the helpers and layout.
- `render.mjs` renders with Playwright and Chrome: `node render.mjs stills`, `node render.mjs frames 2,6.5,11`, `node render.mjs reel` (writes a silent video). Paths assume `src/`, `assets/`, `out/dayNN/` and `tmp/` next to it; change `OUT` for the day.
- `tts.py` makes the narration with `kokoro-onnx` (voice `af_heart`, speed `1.0`). Model files `kokoro-v1.0.onnx` and `voices-v1.0.bin` come from the kokoro-onnx GitHub release `model-files-v1.0`. Always use this voice.
- `timeline.py` sets the animation timing from the narration lengths and mixes the voice track.
- Final mux: `ffmpeg -i reel.video.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100" -c:a aac -b:a 160k -ac 2 -shortest -movflags +faststart reel.mp4`

## Later days (Day 2 onward)

Day 1's files stay as the reference. Each new day adds two files and reuses the same scripts:

- `src/scene-dayNN.js`: a copy of the helpers and UI pieces with that day's illustration, slides, story and reel. It sets `window.SLIDES` (5 to 7).
- `days/dayNN.json`: the narration segments (`hook`, `s1`, `s2`, ..., `out1`, `out2`) and, if needed, shorter pauses under `gaps` to keep the reel at 25 to 30 s.

Commands, run from `pipeline/` (`OUT_DIR` and `TMP_DIR` are optional and keep render output out of the repo):

```
DAY=day02 node render.mjs stills
python3 -I tts.py <kokoro-v1.0.onnx> <voices-v1.0.bin> <vo_dir> af_heart 1.0 days/day02.json
python3 -I timeline.py <vo_dir> tmp/timeline.json tmp/mix.wav days/day02.json
DAY=day02 node render.mjs frames 0,1.8,9,15     # check frames before the full render
DAY=day02 node render.mjs reel                  # then the ffmpeg mux above
```

From Day 2 the reel closes with a real-life payoff line, then a save or send prompt with "Follow @the_section_cut" under it (see `BENCHMARKS.md`).

## Rules

- Check every technical claim against a building code or another reputable source before drawing it.
- Say "typical" and add: "Specifics vary with soil, climate and local code."
- Look at every image, and at several frames of the reel, before handing anything over.
- No real people, no brand logos, no copyrighted characters or music.
- Do not rename or delete files in past `dayNN/` folders: scheduled posts load their media from here.
- Topics: see `TOPICS.md`. Move a topic to Done when its set is pushed.
- Benchmarks: read `BENCHMARKS.md` before writing each day's hook and script, and apply its lessons. Refresh it on Mondays. Learn the format only; never copy another account's content.
