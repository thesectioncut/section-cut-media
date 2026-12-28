# "Parts of ..." reels and the other photoreal formats

Since December 27, 2026 every video on the page is made with the scripts in this folder: the owner asked for the graphics of the retaining wall and steel beam videos on every post (see "The look" in `../README.md`). A "Parts of ..." topic is made as described first; a "why" topic like the balcony or the columns; a "how is it built" topic like the French drain.

A second video format for @the_section_cut, started on December 17, 2026. The owner sent a benchmark reel ("Component of stair": a photoreal stair with one part at a time outlined in light and labelled) and asked for posts like it.

What it is: one everyday construction object as a photoreal 3D model in a white room. The camera settles on one part at a time. A white glow traces the part, an orange label points at it, and the navy card at the top gives its name and what it does. It ends on a recap of every part, then the save or send prompt.

Why: the benchmark had almost as many saves as likes. People keep a "name the parts" reel as a reference and send it on.

`parts01-stair/reel.mp4` is the reference for look and quality. Match it.

## What stays the same as the section-cut reels

- 1080x1920, 30 fps, H.264 + AAC, 25 to 30 seconds.
- The same narrator: `kokoro-onnx`, voice `af_heart`, speed 1.0 (`../tts.py`).
- The hook lands in the first second as on-screen text and voice together. The opening card is the cover.
- Navy cards `#141B34`, orange `#F7941D`, hint text `#FFC56B`, Poppins, numbered orange badges, the logo and `@the_section_cut`.
- Every name and number is checked against a building code or another reputable source before it goes on screen. The caption says "typical" and where the numbers come from.
- Original work only: our own model, script and voice. Learn the format from a benchmark; never copy its footage, wording or music.
- Posting, captions and the Buffer steps are the same as for any other video.

## What is different

- The picture is a 3D render (Blender's Cycles, on the CPU), not a flat drawing. Concrete, steel, wood and so on should look real; the room is plain white so the object is all there is to look at.
- 6 to 9 parts. One short line each: the name, then what it is. Aim for about 25 seconds of speech.
- No arrows and no drawn cut-away. The only graphics over the picture are the glow, the label and its leader line.
- One label per part, spelled right, on the part it names. (The benchmark showed the same label twice; that is the kind of slip to look for.)

## Files

| File | What it does |
| --- | --- |
| `scene_stair.py` | The stair: model, materials, light, camera shots, and which surface is which part. Copy it for a new object. |
| `scene_roof.py` | The roof (Day 16 AM): a gable roof with the roofing cut back in steps. Has wood, OSB, felt and shingle materials, `prism` for extruded outlines and `slab` for anything lying on a slope. |
| `scene_wall.py` | The wall frame (Day 16 PM): a stud wall with a window opening. Every part is its own object, so it needs no proxies; its wood material gives each board its own tone and grain. |
| `scene_door.py` | The door (Day 17 AM): a front door standing open in its frame, in a short piece of wall with lap siding, seen from outside. Has paint, painted-siding, brass and aluminium materials, a slab that is built closed and then swung open on its hinge pin, and a `mask_only` shot for a second mask from one camera. |
| `scene_foundation.py` | The foundation (Day 17 PM): a block of a stem-wall foundation with a slab floor, cut out of the ground, with the floor layers cut back in steps. Has soil, crushed-stone, plastic-sheet, rebar and threaded-bolt materials; the gravel is a few thousand small stones in one mesh, each with its own grey. |
| `scene_window.py` | The window (Day 18 AM): a double-hung wood window with its lower sash raised, in a short piece of wall, seen from inside. Has a see-through glass material (one face per pane, two panes per sash), a second wood tone for the frame, and `prism_z` for a flat outline pushed upwards (the stool). |
| `scene_deck.py` | The deck (Day 18 PM): a small wood deck fixed to a piece of house wall, on a block of ground with one footing dug out, the decking and the guard left off on one side. Has grass (about 170,000 blades in one mesh, each with its own green), galvanized-steel hangers, `bolt_head` for a washer and hex head on any face, and pressure-treated and decking wood tones along x, y and z. |
| `scene_bridge.py` | A bridge (bonus, December 20): Santiago Calatrava's Alamillo Bridge in Seville, as a tabletop model on a block of river bank. Modelled at real size, with `TEX_K` sizing every texture as on a 1/50 model and the room made to match; pale blue walls because the bridge is white. Has white painted steel, water, asphalt, `hollow` for a tube with a wall thickness, cars and trees for scale, fatter `px_` stand-ins so thin cables get a usable mask, and two per-shot lists: `hide` leaves a group out of the still and the mask (the `section` shot leaves off the end of the deck to show it in section), `mask_hide` out of the mask only. |
| `scene_tower.py` | A tower (second bonus, December 20): Zaha Hadid Architects' One Thousand Museum in Miami, on a block of ground with one corner dug out to show the mat and piles. Built like `scene_bridge.py` (real size, `TEX_K`, pale blue walls). Has dark model glass, `member` for a curving exoskeleton line built from level slices (so it can be cut flat at any height), a `shift` key on a shot for a level camera with the view slid up or down so walls stay upright, and an `above` group that the `cut` and `shell` shots hide to take the tower off above one floor. |
| `scene_truss.py` | The roof truss (Day 19 AM): three Fink trusses, 24 in on centre, on two short pieces of stud wall; the front one is labelled. Its outlines are drawn in the plane of the truss and cut to fit with `clip` (a board run past its ends, then trimmed along each chord), so the webs meet the chords the way real ones do. Has a galvanized connector-plate material with rows of punched slots that follow a plate when it is turned, plates named `px_` so a mask shows them only when they are the part being labelled, and flat stand-ins for the parts that are a place and not a board (peak, heel, overhang). The camera lens is given for the frame's width: at lens 30 the view is only about 25 degrees wide, so a wide object needs the camera a long way back. |
| `scene_brick.py` | The brick wall (Day 19 PM): one wythe of brick veneer with a window, on a wood-framed wall and a concrete foundation, with the brick left off at one end and stepped down at the other to show the flashing, the lintel, a wall tie and the air space. Every brick is its own object, laid course by course by `laid`, which also makes toothed ends where the brick is cut away and flush ends at the window; the mortar is one block per course, raked back from the face. Has brick (a tone per brick, blotches and specks), mortar, cast-stone, house-wrap, flashing and corrugated-tie materials, and stand-ins for the joints, the weep holes and the air space, which are places and not objects. |
| `scene_gutter.py` | The gutter (Day 20 AM): a K-style gutter on a piece of house wall and roof edge, with hidden hangers, an end cap at each end, a drop outlet, a downspout with three elbows and two straps, and a splash block on a block of grass. Has `offset` and `thick` for turning a bent line into sheet metal with a thickness (the gutter's outline, the elbows), `gpiece` for an outline that follows the gutter's fall, `shade_smooth` for a curved sheet, a factory-painted aluminium material with the ribs of a downspout, and one `px_` stand-in (the outlet's hole and flange as one patch). The two close shots inside the gutter (`cap`, `down`) are rendered at scale 1.3, the rest at 0.9. |
| `scene_beam.py` | The steel beam (Day 20 PM): a W12x40 beam hung on a shear tab from a W8x31 column that stands on a base plate and a concrete pedestal; the beam is cut off square so its I-shaped section shows. Flanges, web and the four fillets are separate objects (`bpiece`, `cpiece`), each with a thin slice of bare sawn steel on the cut end, so any of them can be the part that is lit. Has red-oxide primer, sawn-steel and weld-bead materials, `arc_fillet` for the concave corner between web and flange, `bead` for a fillet weld's outline, and heavy hex bolt heads and nuts. A long lens (44) on the `end` shot keeps the column out of the picture. In `segments` the word is spelled "fillit": the voice reads "fillet" as the cut of meat. |
| `scene_balcony.py` | The balcony (bonus, December 23): not a "Parts of" video but a "why" explainer in the same look. An 8 in concrete balcony cantilevering 5 ft from a wall, with the floor slab running back to a second wall, a glass door and a steel guard; slab and wall are cut on one plane and the near side's concrete is left off, so the top bars show (No. 5 bars tied to No. 4 cross bars with loops of tie wire). Has a sawn-concrete material with stones in it for cut faces, air holes in the formed concrete, a bar material with ribs that follow each bar, `show` on a shot to pick the version of the model (`CUT`, or `SOLID`: the whole slab with no steel, in two pieces that meet along a crack line), `sag` to hang the solid balcony down from that crack, eye-level shots (`side`, `zone`: seen from the height of the bars the mat is a thin band at its true depth, so it sits inside the red area), flat stand-ins on the cut face for where the slab is stretched and squeezed, and `points.json`: named 3D points as pixels of each still, for placing arrows and labels. |
| `compose_balcony.py` | Puts the balcony video together: steps with numbered cards instead of parts, `tint` to light a masked area red or blue without hiding the picture, a bend drawn by warping the side view, fat arrows, the dissolve from the whole balcony to the cracked one with a short shake, and a payoff card. Run it like `compose.py`. The stills: `python3 scene_balcony.py R mask all 0.9 6`, then `python3 scene_balcony.py R beauty hero,side,zone,macro,anchor,plain,crack 0.9 24` (about 2 to 4 minutes a shot on two cores). |
| `scene_columns.py` | The two columns (bonus, December 23, for December 25 PM): a "why" explainer like the balcony. A 16 in square column and an 18 in round one with the same concrete and the same eight No. 8 bars, each on a pad footing under the same steel weight, outdoors on a building site since December 24 (see "Realistic outdoor render" in `../README.md`). Three versions on the same cameras, picked with `show` on a shot: `SOLID`, `CUT` (a window in the near side of each column: No. 3 ties 12 in apart in one, a No. 3 spiral at a 2 in pitch in the other) and `FAIL` (both overloaded: cover gone, bars buckled between the ties and the core sheared in the tied column; shell gone and the core still wrapped in the spiral column). Has `sweep` for a round bar along any line of points (a tie, a spiral, a buckled bar), `prism_z` for an outline pushed upwards with its own cap corners (a round column that shades smoothly), a broken-concrete material, `slump` on a shot to drop the top of the tied column and its weight a little, and `points.json` as in the balcony scene. |
| `compose_columns.py` | Puts the columns video together, built on `compose_balcony.py`: the solid columns dissolving to the cut ones on one camera, close shots of the ties and of the spiral, red arrows for the concrete pushing out, a blue light and arrows on the spiral holding it in, and the dissolve with a short shake to the two overloaded columns (red on the one that fails, blue on the one that holds). Run it like `compose.py`. The stills: `python3 scene_columns.py R mask hero,hero_cut,close,fail,fail_in,tie,coil 0.9 6` and `python3 scene_columns.py R mask cage 1.2 6`, then the same two lists with `beauty` and 24 samples (`fail_in` is a mask only). |
| `scene_retwall.py` | The retaining wall (bonus, December 23, for December 25 AM): a "Parts of" video. A concrete cantilever wall 10 ft tall, cut out of a landscape since December 24 (see "Realistic outdoor render" in `../README.md`): low lawn in front, high lawn behind, the wall and the ground running far back and the layers under the footing showing in the cut. The near end is cut back in steps (soil, then concrete, then the bars), so the wall's whole section stands out of the cut and one set of bent bars stands clear of the concrete. Stem, toe, heel and shear key are separate pieces of the one pour, each with a sawn end, so each can be lit. Has `prism_x` for an outline pushed along the wall, `grass` for a patch of blades, drainage gravel as stones laid on the cut face only, a perforated pipe (rows of small dark plugs for the holes) and weep pipes through the stem. `base` and `weep` are rendered at scale 1.2, the rest at 0.9. |
| `scene_cbeam.py` | The concrete beam (bonus, December 27): a "Parts of" video and the first one made under the rule that every video is photoreal. One storey of a concrete frame on the building site of `scene_columns.py` (four columns with orange-capped starter bars, beams between them, no slab); the nearest beam is cut off square and its cage runs on past the cut toward the camera. Has `stirrup_pts` for a closed stirrup with two 135-degree hooks at a top corner (the two ends pass each other one bar apart), `wheel` for a plastic wheel spacer around any bar, tie wire at the crossings (`ring`), a lap splice in a top bar, and flat stand-ins on the cut face for the cover. Its cameras are a storey up and look west, so it adds ground to the horizon, a western tree line and hills, a far `clip_end` and a paler haze (see "Realistic outdoor render" in `../README.md`). `hook` and `spacer` are rendered at scale 1.2, the rest at 0.9. Building the scene takes about 100 seconds before the first still starts. |
| `compose.py` | Turns the stills, the masks and the narration into the video. The same for every topic. Draws the pill and the closing card with the three pages (`../README.md`, "The three pages on every video"). |
| `relabel.py` | Puts the three-page pill and closing card on a video finished before December 24, 2026, without rendering it again: `python3 -I relabel.py <in.mp4> specs/<key>.json <out.mp4>` (add `frames=8,27` to look at frames first). It picks the pill that covers no label in that video: standard, `narrow` or `wide`; `pill=` forces one. |
| `specs/parts01-stair.json` | The words: hook, narration, each part's name, line, code fact and where its label goes. |

## How to make one

Install once per session: `pip install bpy kokoro-onnx soundfile cairocffi opencv-python-headless` (add `--break-system-packages` if pip asks). `bpy` is Blender as a Python module and needs no display. Download the two voice files as described in `../README.md`.

Run from `pipeline/parts/`. `R` is a folder for renders and `VO` a folder for the voice, both outside the repository.

```
python3 scene_<object>.py R mask all 0.9 8        # part masks, a few seconds per shot
python3 scene_<object>.py R beauty all 0.25 16    # small previews first: check framing and light
python3 scene_<object>.py R beauty all 0.9 20     # the real stills: about 2 to 4 minutes per shot on two cores
python3 -I ../tts.py <kokoro-v1.0.onnx> <voices-v1.0.bin> VO af_heart 1.0 specs/<key>.json
python3 -I compose.py specs/<key>.json R VO OUT frames=1,3.5,6,12   # look at frames before the full video
python3 -I compose.py specs/<key>.json R VO OUT                      # writes OUT/reel.video.mp4 and OUT/mix.wav
ffmpeg -i OUT/reel.video.mp4 -i OUT/mix.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100" -c:a aac -b:a 160k -ac 2 -shortest -movflags +faststart reel.mp4
```

Start the real stills in the background and write the script and caption while they render. Render the masks at the same scale as the stills.

### A new object

1. Check the part names and any numbers first (step 2 of the daily routine). Pick the 6 to 9 parts people are most likely to have heard of or to need, in an order the camera can follow.
2. Copy `scene_stair.py` to `scene_<object>.py`. Keep the helpers (materials, `box`, `tube`, lights, render settings, the shot loop). Replace the geometry, `PARTS` and `SHOT`.
   - Model at real size, in metres, from boxes, tubes and extruded profiles. Use real dimensions that meet the code you quote.
   - `PARTS` maps a part name to the objects that are that part. For a surface of a bigger object (a tread, a riser), add a thin proxy just off the surface with `quad` or `box`; proxies are only rendered in mask mode.
   - `SHOT` lists the camera angles. Each shot shows up to three parts (red, green and blue in its mask). Give a part its own close shot when it is small. Keep the camera where nothing stands between it and the part.
   - One shot named `hero` shows the whole object, with clear wall above it for the title card. It is used for the hook and the outro.
3. Copy the spec. For each part: `key` (`p1`, `p2`, ... matching the narration segments), `part` and `shot` (names from the scene file), `name`, `def` (one line, the same idea as the narration), optional `fact` (a checked number), and optional `label` (`above`, `below`, `left`, `right`), `zoom`, `focus`, `anchor`, `label_dx`, `label_dy` to place things.
   - Two optional keys at the top of the spec frame the `hero` still: `hook_zoom` (default 1.0) zooms in during the hook, and `outro_zoom` (default 1.06) sets the zoom the outro starts from. The recap card reaches down to about `y = 770`, so for a wide object (a roof, a wall) frame the hero with its top no higher than 44% of the way down the still and set `hook_zoom` to about 1.15 to 1.25: the object is large under the title card and still clear of the recap card at the end.
   - A tall part (a door slab, a jamb) is shown with its whole still on screen, so frame it in the still where it should sit in the video: between about 32% and 75% of the way down, clear of the top card and of Instagram's buttons.
   - When two parts overlap in one view (the head of a door frame and the stop fixed to it), give the second one a shot of its own with the same camera and `mask_only=True` in the scene file, and point to it from the spec with `"mask": "<that shot>"` beside `"shot"`. Only the mask is rendered for it.
   - A small part that is shown zoomed in (a hinge, a strike plate) looks soft at scale 0.9. Render that one shot, still and mask, at scale 1.5 and set the part's `zoom` to about 1.0; the stills do not have to be the same size.
   - Check how the voice says an unusual word before the full render (`kokoro_onnx.tokenizer.Tokenizer().phonemize(text, "en-us")` prints the sounds). It stresses "rebar" on the second syllable; spelling it "reebar" in `segments` fixes that. `segments` is only read aloud, never shown.
   - A part seen through something in front of it (decking behind the balusters of a guard) breaks into many slivers, and each one gets its own glow. `"min_area"` on the part (in pixels of the still, default 120) leaves out the pieces smaller than that; `"thin": false` keeps the full-strength outline when a part is in more than four pieces.
   - `"recap"` on a part is the name shown for it in the closing list, when the full name is too long for its column (about 14 letters fit): "Drainage gravel" is listed as "Gravel".
   - `"glow"` on a part (default 1.0) turns its glow down. A white part, or many lines close together (the stay cables of the bridge), wash out to a white patch at full strength; 0.3 to 0.6 keeps the outline and lets the part show.
   - `gaps` in the spec shortens the pauses (`part`, `hook`, `out`, `tail`, in seconds) to keep the video inside 25 to 30 seconds.
   - To try camera angles without editing the scene file, pass them in the `SHOTS_JSON` environment variable (see `scene_roof.py`).
4. Look at a frame for every part before the full video: the glow is on the right surface, the label does not cover the part, nothing sits under the top card or below `y = 1470` (Instagram's own buttons cover the bottom of a reel), and nothing that matters sits under the pill, bottom left (x 48 to 532, y 1378 to 1470).

## A build in stages (the French drain, December 25, 2026)

`scene_frenchdrain.py` builds one outdoor scene (a trench beside a house, cut open at the near end) in five stages and renders a still of each on one camera: 1 the empty trench, 2 filter fabric, 3 gravel bed and pipe, 4 gravel fill, 5 river rock. `fd_geom.py` holds the sizes, the camera and the world-to-pixel maths that the scene and the video script share. Everything random (stones, grass, planting) has its own seed, so the stages line up pixel for pixel.

```
python3 scene_frenchdrain.py --out R --stage 5 --scale 1.0 --samples 40                                # the full still, 1296 x 2304, about 7 minutes
python3 scene_frenchdrain.py --out R --stage 1 --scale 1.0 --samples 40 --border 470 1150 720 1830     # stages 1 to 4: only the trench changes, so render that region (about 2 minutes each)
python3 scene_frenchdrain.py --out R --masks                                                           # the part masks, worked out from the geometry, no render
python3 -I ../tts.py <model> <voices> VO af_heart 1.0 specs/bonus-frenchdrain.json
python3 -I compose_frenchdrain.py specs/bonus-frenchdrain.json R VO OUT frames=1.0,3.9,7.2           # look at frames first
python3 -I compose_frenchdrain.py specs/bonus-frenchdrain.json R VO OUT                              # one file per beat, then joined; only=3,4 renders those beats again
```

Then add the sound as for every other video. `compose_frenchdrain.py` lays the region renders over the full still, grades them (a mild S curve, a little warmer), and uses the same cards, labels, pill and closing card as `compose_balcony.py`. The camera has a shifted lens, so the cut face is square to the picture and a point on it maps to a pixel by plain arithmetic; that is how the labels, the arrows and the masks are placed without a mask render. `bpy` (the Blender module from pip) and Poppins SemiBold (from the `google/fonts` repository on GitHub) may need installing first.

## Topics

"Parts of ..." topics are written that way in `../TOPICS.md` (for example "Parts of a roof"). Since December 27, 2026 a topic that does not start with "Parts of" is a photoreal "why" or a build in stages, made with the scripts in this folder too; the flat scripts one folder up are no longer used.
