# The Section Cut: daily content pipeline

Instagram page: @the_section_cut. One construction detail a day, shown as a cut-open ("section cut") drawing. English. The owner approves every piece before it is published.

## What a day's set contains (folder `dayNN/`)

| File | Spec |
| --- | --- |
| `post-slide-1.jpg` ... | Carousel, 5 to 7 slides, 1080x1350 JPG. Slide 1 is the hook plus a "Hint:" line. One idea per slide. Last slide is a recap with "Save + follow". |
| `story.jpg` | 1080x1920 JPG. A quiz or teaser that points to the post. Keep content between y=250 and y=1670. |
| `reel.mp4` | 1080x1920, 30 fps, H.264 + AAC, 25 to 30 s, narrated. The hook lands in the first second. The opening title card is the cover. On-screen cards repeat the narration for sound-off viewing. Ends with "Follow for one detail a day / @the_section_cut". |
| `captions.txt` | Captions for the post and the reel, 6 to 8 hashtags each. |

`day01/` is the reference for look and quality. Match it.

## Look

- Sky-blue gradient background, flat vector cut-away illustration.
- Navy cards `#141B34`, white text, orange accent `#F7941D`, hint text `#FFC56B`.
- Font: Poppins (Bold for titles, Medium for body).
- Numbered orange badges on the parts being explained.
- Footer pill with the logo (`pipeline/assets/logo.png`) and `@the_section_cut`.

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
