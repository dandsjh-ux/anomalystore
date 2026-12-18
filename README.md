# Anomaly Store

A spooky-but-friendly phonics game for Year 1 children who are just starting to read.
You run a shop at night. Each customer holds up a note with a word on it. Tap the letters to hear
their sounds, blend them, tap the matching picture and then tap **Give**.

But some customers are **anomalies**: monsters in disguise who look exactly like normal customers.
Tap the TV button to turn to the **CCTV monitor** (off to your left) and see their true form, then press
the **alarm** instead of serving them. If you serve a monster, it eats you!

Play: https://dandsjh-ux.github.io/anomalystore/

## How it teaches

- **Sound buttons:** dots under single-letter sounds and dashes under digraphs (`sh`, `ch`, `oa`, `igh` …), as in UK phonics teaching.
  Tap one letter to hear it, or the green speaker to hear the whole word sounded out and blended.
- **Picture choices:** no reading is needed to answer. The child matches the blended word to a picture
  (tapping a picture says its name), then confirms with the big Give button.
- **Monster words:** from Night 3, some monsters hold up nonsense words (`zof`, `chom`, `blom` …), like the alien words in the
  Year 1 Phonics Screening Check. A word with no matching picture means "monster": press the alarm.
- **Getting harder:** Nights 1–3 use simple CVC words and say the word aloud after blending. From Night 4 the child blends
  on their own, and the words move on to digraphs and consonant clusters. Night 8 onwards is an endless "nightmare" mode.
- **Gentle mistakes:** a wrong picture makes the customer shake their head. The game then models the sounding out and,
  after two tries, points at the right picture.

## Scary bits (all adjustable)

- Jump scares when a monster is served (Settings: big or small scares).
- Blackouts: the lights go out and glowing eyes creep up the aisle. Tap the light switch quickly (or buy the bright lamp).
  With the torch upgrade, shine the light at the eyes to push them back.
- Something may swap places with a customer in the dark, so check the camera again.
- The camera can lose its signal: tap the screen to fix it.

## Upgrades (bought with coins)

Torch, extra heart, better camera, bright lamp, parrot (says the word once), shop cat (hisses at monsters),
plus decorations: radio, flowers, fairy lights and balloons.

## Testing

Serve the folder (ES modules need http):

```
python tools/serve.py 8796
```

URL flags: `?night=5` starts that night at once, `?speed=3` runs faster, `?debug` shows a state panel, `?mute`.
In the console, `__G` is the game and `await __step(seconds)` advances it by hand.

## Replacing sounds

All narration, words and phonemes are mp3 files in `audio/`:

- `audio/ph_<sound>.mp3` for single sounds, e.g. `ph_a.mp3`, `ph_sh.mp3`, `ph_igh.mp3`, `ph_oo_s.mp3` (short "oo" as in book)
- `audio/w_<word>.mp3` for whole words
- other files for spoken lines (see `LINES` in `js/data.js`)

The phoneme clips are cut from text-to-speech and are close approximations. For the cleanest pure sounds, record your own
and drop them in with the same file names. `tools/gen-audio.mjs` regenerates any missing clip (it needs an `OPENROUTER_API_KEY`).

## Credits

- Item and icon pictures: [Twemoji](https://github.com/jdecked/twemoji), CC-BY 4.0.
- Character art: supplied turnaround sheets (`art/source/turn*.webp`), cut and upscaled with `tools/cut_turnarounds.py`.
- 3D: [three.js](https://threejs.org/). Fonts: Andika, Fredoka and Creepster from Google Fonts.
