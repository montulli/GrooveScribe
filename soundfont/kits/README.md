# Drum kits

GrooveScribe plays one of three drum kits, chosen with the DRUM KIT buttons in the top bar
(or Display → kit in the menu) and saved in shared links as `&Kit=jazz` / `&Kit=rock`:

| Kit      | Files                                   | Sounds                                         |
| -------- | --------------------------------------- | ---------------------------------------------- |
| Standard | `../gunshot-ogg.js`, `../gunshot-mp3.js` | Mike's Gretsch USA Custom (the original kit)   |
| Jazz     | `jazz-ogg.js`, `jazz-mp3.js`            | **Placeholder:** Standard pitched up 3 semitones |
| Rock     | `rock-ogg.js`, `rock-mp3.js`            | **Placeholder:** Standard pitched down 3 semitones |

The player loads the OGG file where the browser supports it and the MP3 file otherwise (Safari),
so each kit needs both.

## Replacing a placeholder with real recordings

Each file has the same layout as `../gunshot-ogg.js`: a `MIDI.Soundfont.gunshot = { ... }` object
mapping a note name to a base64 `data:` URL. Only these notes are used (keep the metronome ones
identical to the Standard kit so the click sounds the same in every kit):

| Note | Sound          | Note | Sound        | Note | Sound              |
| ---- | -------------- | ---- | ------------ | ---- | ------------------ |
| A0   | snare ghost    | Gb2  | Hi-Hat normal | Eb3  | ride              |
| Bb0  | snare accent   | G2   | low tom 1    | E3   | stacker            |
| B1   | kick           | Ab2  | Hi-Hat foot  | F3   | ride bell          |
| Db2  | snare cross    | Bb2  | Hi-Hat open  | E5   | metronome "1"      |
| D2   | snare normal   | C3   | high tom 2   | F5   | metronome click    |
|      |                | Db3  | crash        | Ab7  | buzz roll          |
|      |                |      |              | A7   | cow bell           |
|      |                |      |              | Bb7  | rim click          |
|      |                |      |              | B7   | flam               |
|      |                |      |              | C8   | Hi-Hat accent      |

To build a kit from new recordings: record each sound (the originals for the Standard kit are in
`../NewDrumSamples/WAV (Orig)/`), encode them to OGG and MP3, and put each file's base64 into the
matching note of a copy of `../gunshot-ogg.js` / `../gunshot-mp3.js` (`../NewDrumSamples/ConvertToB64.html`
converts a file to base64). Save the copies here as `<kit>-ogg.js` and `<kit>-mp3.js`.
