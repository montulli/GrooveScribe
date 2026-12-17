# Drum kits

GrooveScribe plays one of five drum kits, chosen with the DRUM KIT buttons in the top bar
(or Drum kit in the hamburger menu) and saved in shared links as `&Kit=jazz` / `&Kit=rock` / `&Kit=pad` / `&Kit=pad2`:

| Kit      | Files                                   | Sounds                                         |
| -------- | --------------------------------------- | ---------------------------------------------- |
| Standard | `../gunshot-ogg.js`, `../gunshot-mp3.js` | Mike's Gretsch USA Custom (the original kit)   |
| Jazz     | `jazz-ogg.js`, `jazz-mp3.js`            | Mike's jazz kit (`../NewDrumSamples/Jazz WAV/`); the stacker is still a placeholder |
| Rock     | `rock-ogg.js`, `rock-mp3.js`            | Mike's rock kit (`../NewDrumSamples/Rock WAV/`); the stacker and cowbell are still placeholders |
| Pad 1    | `pad-ogg.js`, `pad-mp3.js`              | Mike's practice pad, side 1, in place of the snare (Mike's recordings, `../NewDrumSamples/Pad WAV/`), the Standard kit for everything else |
| Pad 2    | `pad2-ogg.js`, `pad2-mp3.js`            | the pad's side 2 (`../NewDrumSamples/Pad 2 WAV/`), the Standard kit for everything else |

**The Pad kits** (Pad 1 and Pad 2: the two sides of Mike's practice pad; the top bar's Pad button opens a
choice of the two) are the Standard kit with its snare notes replaced: `Pad Normal.wav` (normal, and cross
stick, which a pad doesn't have), `Pad Accent.wav`, `Pad Ghost.wav`, `Pad Flam.wav` and `Pad Buzz.wav`
(`PAD_NOTES` in the script). Put them in `../NewDrumSamples/Pad WAV/` (side 2: `Pad 2 WAV/`) and run
`python3 soundfont/NewDrumSamples/build_kit.py pad "soundfont/NewDrumSamples/Pad WAV"` (side 2: `pad2`).

The player loads the OGG file where the browser supports it and the MP3 file otherwise (Safari),
so each kit needs both.

## Replacing a placeholder with real recordings

Each file has the same layout as `../gunshot-ogg.js`: a `MIDI.Soundfont.gunshot = { ... }` object
mapping a note name to a base64 `data:` URL. Only these notes are used (keep the metronome ones
identical to the Standard kit so the click sounds the same in every kit):

| Note | Sound          | Note | Sound        | Note | Sound              |
| ---- | -------------- | ---- | ------------ | ---- | ------------------ |
| A0   | snare ghost    | Gb2  | Hi-Hat normal | Eb3  | ride              |
| Bb0  | snare accent   | G2   | floor tom    | E3   | stacker            |
| B1   | kick           | Ab2  | Hi-Hat foot  | F3   | ride bell          |
| Db2  | snare cross    | Bb2  | Hi-Hat open  | E5   | metronome "1"      |
| D2   | snare normal   | C3   | rack tom     | F5   | metronome click    |
|      |                | Db3  | crash        | Ab7  | buzz roll          |
|      |                |      |              | A7   | cow bell           |
|      |                |      |              | Bb7  | rim click          |
|      |                |      |              | B7   | flam               |
|      |                |      |              | C8   | Hi-Hat accent      |

To build a kit from new recordings, record each sound as a WAV file named for it (`Kick.wav`,
`Snare Normal.wav`, `Snare Accent.wav`, `Snare Ghost.wav`, `Snare Cross Stick.wav`, `Snare Buzz.wav`,
`Snare Flam.wav`, `Hi Hat Normal.wav`, `Hi Hat Accent.wav`, `Hi Hat Open.wav`, `Hi Hat Foot.wav`,
`Rack Tom.wav`, `Floor Tom.wav`, `Crash.wav`, `Ride.wav`, `Ride Bell.wav`, `Stacker.wav`, `Cowbell.wav`),
put them in a folder under `../NewDrumSamples/` and run (needs ffmpeg):

```
python3 soundfont/NewDrumSamples/build_kit.py <kit> "soundfont/NewDrumSamples/<Kit> WAV"
```

It trims each sound to start right at its hit, folds it to mono at the same loudness, sets the kit's
level (`GAIN_DB` in the script, so switching kits doesn't jump in volume, plus `EXTRA_DB` for a single
sound), fades out a sound that was cut off while ringing, and writes it into its note of `<kit>-ogg.js`
and `<kit>-mp3.js`. A sound without a recording keeps what it had, so a kit can be filled in a few
sounds at a time. The Standard kit's original recordings are in `../NewDrumSamples/WAV (Orig)/`.
