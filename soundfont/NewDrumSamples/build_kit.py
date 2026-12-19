#!/usr/bin/env python3
"""Build a GrooveScribe drum kit from a folder of recordings (needs ffmpeg).

    python3 soundfont/NewDrumSamples/build_kit.py jazz "soundfont/NewDrumSamples/Jazz WAV"
    python3 soundfont/NewDrumSamples/build_kit.py pad "soundfont/NewDrumSamples/Pad WAV"

Each recording named below (e.g. "Snare Normal.wav") is trimmed to start 1 ms before its hit, folded to
mono at the same loudness, turned up or down (GAIN_DB, plus EXTRA_DB for single sounds), faded out at the
end (longer when it was cut off while still ringing), encoded to OGG and MP3 at 44.1 kHz, and put into
its note of soundfont/kits/<kit>-ogg.js and <kit>-mp3.js. Notes without a recording keep what they have,
so a kit can be filled in a few sounds at a time. See soundfont/kits/README.md.

The Pad kit (Mike's practice pad in place of the snare) starts as a copy of the
Standard kit and only have their snare notes replaced, from Pad recordings (PAD_NOTES); a kit file that does not exist yet is made from
the Standard kit's.
"""
import array, base64, math, os, re, subprocess, sys, tempfile

GAIN_DB = {'jazz': -8.0, 'rock': -4.0, 'pad': -6.3}  # each kit: about the Standard kit's loudness, no peak over full scale (pad: Mike's normal stroke where it was; his latest takes were recorded about 16 dB hotter)
EXTRA_DB = {'jazz': {
    'Snare Accent': 5.0,  # the jazz accent was recorded at the normal stroke's level
    'Kick': 6.0,  # Mike: just under the snare accent (2 dB below its peak level)
    'Snare Flam': 5.5,  # Mike: as loud as the accent (the same loudness)
    'Snare Cross Stick': 8.4,  # Mike: as loud as the Pop (Standard) kit's cross stick (the same loudness)
}, 'rock': {
    'Snare Accent': 2.9,  # Mike: his fourth take, as loud as the accent it replaced (the same loudness)
    'Kick': 1.6,  # Mike: his second kick take, peaking at -2.5 dBFS (2 dB over his third accent take's peak)
    'Hi Hat Accent': 2.0,  # Mike: 2 dB up
}, 'pad': {
    'Pad Cross Stick': -3.0,  # Mike: 3 dB down (it was recorded about as loud as the accent)
}}
SKIP = {  # recordings left out (their notes keep what they have)
    'rock': {'Snare Cross Stick': "Mike: the Rock kit uses the Pop (Standard) kit's cross stick"},
}
NOTES = {  # recording -> soundfont note (the notes GrooveScribe plays; the metronome is never replaced)
    'Kick': 'B1', 'Snare Normal': 'D2', 'Snare Accent': 'Bb0', 'Snare Ghost': 'A0',
    'Snare Cross Stick': 'Db2', 'Snare Buzz': 'Ab7', 'Snare Flam': 'B7',
    'Hi Hat Normal': 'Gb2', 'Hi Hat Accent': 'C8', 'Hi Hat Open': 'Bb2', 'Hi Hat Foot': 'Ab2',
    'Rack Tom': 'C3', 'Floor Tom': 'G2', 'Crash': 'Db3', 'Ride': 'Eb3', 'Ride Bell': 'F3',
    'Stacker': 'E3', 'Cowbell': 'A7',
}
# the Pad kit: practice pad recordings in place of every snare sound (the cross stick too: a stick laid
# across the pad). Everything else stays the Standard kit's.
PAD_NOTES = {
    'Pad Normal': ['D2'], 'Pad Cross Stick': ['Db2'], 'Pad Accent': ['Bb0'], 'Pad Ghost': ['A0'],
    'Pad Flam': ['B7'], 'Pad Buzz': ['Ab7'],
}
RATE = 48000


def pcm(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'],
                         capture_output=True, check=True).stdout
    a = array.array('f')
    a.frombytes(raw)
    return a[0::2], a[1::2]


def convert(path, gain_db, workdir, note):
    left, right = pcm(path)
    mono = [(l + r) / 2 for l, r in zip(left, right)]
    stereo_energy = (sum(x * x for x in left) + sum(x * x for x in right)) / 2
    mono_comp = 10 * math.log10(stereo_energy / sum(x * x for x in mono))
    peak = max(abs(x) for x in mono)
    onset = next(i for i, x in enumerate(mono) if abs(x) > peak * 0.01)
    start = max(0, onset - RATE // 1000) / RATE
    dur = (len(mono) - int(start * RATE)) / RATE
    end_rms = math.sqrt(sum(x * x for x in mono[-RATE // 50:]) / (RATE // 50))
    still_ringing = 20 * math.log10(max(end_rms, 1e-9) / peak) > -55
    fade = min(0.150, dur * 0.25) if still_ringing else 0.020
    gain = gain_db + mono_comp
    af = (f'pan=mono|c0=0.5*c0+0.5*c1,volume={gain:.2f}dB,'
          f'afade=t=out:st={dur - fade:.4f}:d={fade:.4f},aresample=44100')
    files = {}
    for ext, codec in (('ogg', ['-c:a', 'libvorbis', '-q:a', '3']), ('mp3', ['-c:a', 'libmp3lame', '-q:a', '5'])):
        files[ext] = os.path.join(workdir, note + '.' + ext)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.5f}', '-i', path, '-af', af,
                        '-ac', '1', '-ar', '44100'] + codec + ['-fflags', '+bitexact', files[ext]], check=True)
    return files, f'trimmed {start * 1000:.1f} ms, gain {gain:+.1f} dB, fade {fade * 1000:.0f} ms'


def kit_text(kit_dir, kit, ext):
    path = os.path.join(kit_dir, f'{kit}-{ext}.js')
    if not os.path.exists(path):  # a new kit (the Pad kit) starts from the Standard kit
        path = os.path.join(kit_dir, '..', f'gunshot-{ext}.js')
    return open(path).read()


def main(kit, wav_dir):
    kit_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kits')
    texts = {ext: kit_text(kit_dir, kit, ext) for ext in ('ogg', 'mp3')}
    mime = {'ogg': 'audio/ogg', 'mp3': 'audio/mp3'}
    notes = PAD_NOTES if kit.startswith('pad') else {name: [note] for name, note in NOTES.items()}
    with tempfile.TemporaryDirectory() as workdir:
        for name, note_list in notes.items():
            shown = ','.join(note_list)
            path = os.path.join(wav_dir, name + '.wav')
            if not os.path.exists(path):
                print(f'{name:18s} -> {shown:9s}  (no recording: kept as it was)')
                continue
            if name in SKIP.get(kit, {}):
                print(f'{name:18s} -> {shown:9s}  (skipped, {SKIP[kit][name]}: kept as it was)')
                continue
            gain = GAIN_DB.get(kit, 0.0) + EXTRA_DB.get(kit, {}).get(name, 0.0)
            files, info = convert(path, gain, workdir, note_list[0])
            for note in note_list:
                for ext, text in texts.items():
                    pattern = re.compile('("' + note + r'"\s*:\s*)"data:' + mime[ext] + ';base64,[^"]*"')
                    if len(pattern.findall(text)) != 1:
                        sys.exit(f'{note} is not in {kit}-{ext}.js exactly once')
                    b64 = base64.b64encode(open(files[ext], 'rb').read()).decode()
                    texts[ext] = pattern.sub(lambda m: m.group(1) + '"data:' + mime[ext] + ';base64,' + b64 + '"', text)
            print(f'{name:18s} -> {shown:9s}  {info}')
    for ext, text in texts.items():
        open(os.path.join(kit_dir, f'{kit}-{ext}.js'), 'w').write(text)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
