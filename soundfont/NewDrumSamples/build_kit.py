#!/usr/bin/env python3
"""Build a GrooveScribe drum kit from a folder of recordings (needs ffmpeg).

    python3 soundfont/NewDrumSamples/build_kit.py jazz "soundfont/NewDrumSamples/Jazz WAV"

Each recording named below (e.g. "Snare Normal.wav") is trimmed to start 1 ms before its hit, folded to
mono at the same loudness, turned up or down (GAIN_DB, plus EXTRA_DB for single sounds), held under
LIMIT_DB if one is set for it, faded out at the end (longer when it was cut off while still ringing), encoded to OGG and MP3 at 44.1 kHz, and put into
its note of soundfont/kits/<kit>-ogg.js and <kit>-mp3.js. Notes without a recording keep what they have,
so a kit can be filled in a few sounds at a time. See soundfont/kits/README.md.
"""
import array, base64, math, os, re, subprocess, sys, tempfile

GAIN_DB = {'jazz': -8.0, 'rock': -4.0}  # each kit: about the Standard kit's loudness, no peak over full scale
EXTRA_DB = {'jazz': {
    'Snare Accent': 5.0,  # the jazz accent was recorded at the normal stroke's level
    'Kick': 6.0,  # Mike: just under the snare accent (2 dB below its peak level)
}, 'rock': {
    'Snare Accent': 10.0,  # a sharp crack with less body than the normal stroke: louder than it only when boosted
}}
LIMIT_DB = {  # a fast peak limiter for single sounds, so a boost does not push the hit's crack over full scale
    'rock': {'Snare Accent': -1.0},
}
SKIP = {}  # e.g. {'rock': {'Crash': 'why'}}: recordings left out for now (their notes keep what they have)
NOTES = {  # recording -> soundfont note (the notes GrooveScribe plays; the metronome is never replaced)
    'Kick': 'B1', 'Snare Normal': 'D2', 'Snare Accent': 'Bb0', 'Snare Ghost': 'A0',
    'Snare Cross Stick': 'Db2', 'Snare Buzz': 'Ab7', 'Snare Flam': 'B7',
    'Hi Hat Normal': 'Gb2', 'Hi Hat Accent': 'C8', 'Hi Hat Open': 'Bb2', 'Hi Hat Foot': 'Ab2',
    'Rack Tom': 'C3', 'Floor Tom': 'G2', 'Crash': 'Db3', 'Ride': 'Eb3', 'Ride Bell': 'F3',
    'Stacker': 'E3', 'Cowbell': 'A7',
}
RATE = 48000


def pcm(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'],
                         capture_output=True, check=True).stdout
    a = array.array('f')
    a.frombytes(raw)
    return a[0::2], a[1::2]


def convert(path, gain_db, workdir, note, limit_db=None):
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
    limiter = '' if limit_db is None else \
        f'alimiter=limit={10 ** (limit_db / 20):.4f}:attack=0.5:release=5:level=false:latency=true,'
    af = (f'pan=mono|c0=0.5*c0+0.5*c1,volume={gain:.2f}dB,{limiter}'
          f'afade=t=out:st={dur - fade:.4f}:d={fade:.4f},aresample=44100')
    files = {}
    for ext, codec in (('ogg', ['-c:a', 'libvorbis', '-q:a', '3']), ('mp3', ['-c:a', 'libmp3lame', '-q:a', '5'])):
        files[ext] = os.path.join(workdir, note + '.' + ext)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.5f}', '-i', path, '-af', af,
                        '-ac', '1', '-ar', '44100'] + codec + ['-fflags', '+bitexact', files[ext]], check=True)
    limited = '' if limit_db is None else f', peaks held under {limit_db:.0f} dBFS'
    return files, f'trimmed {start * 1000:.1f} ms, gain {gain:+.1f} dB{limited}, fade {fade * 1000:.0f} ms'


def main(kit, wav_dir):
    kit_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kits')
    texts = {ext: open(os.path.join(kit_dir, f'{kit}-{ext}.js')).read() for ext in ('ogg', 'mp3')}
    mime = {'ogg': 'audio/ogg', 'mp3': 'audio/mp3'}
    with tempfile.TemporaryDirectory() as workdir:
        for name, note in NOTES.items():
            path = os.path.join(wav_dir, name + '.wav')
            if not os.path.exists(path):
                print(f'{name:18s} -> {note:3s}  (no recording: kept as it was)')
                continue
            if name in SKIP.get(kit, {}):
                print(f'{name:18s} -> {note:3s}  (skipped, {SKIP[kit][name]}: kept as it was)')
                continue
            gain = GAIN_DB.get(kit, 0.0) + EXTRA_DB.get(kit, {}).get(name, 0.0)
            files, info = convert(path, gain, workdir, note, LIMIT_DB.get(kit, {}).get(name))
            for ext, text in texts.items():
                pattern = re.compile('("' + note + r'"\s*:\s*)"data:' + mime[ext] + ';base64,[^"]*"')
                if len(pattern.findall(text)) != 1:
                    sys.exit(f'{note} is not in {kit}-{ext}.js exactly once')
                b64 = base64.b64encode(open(files[ext], 'rb').read()).decode()
                texts[ext] = pattern.sub(lambda m: m.group(1) + '"data:' + mime[ext] + ';base64,' + b64 + '"', text)
            print(f'{name:18s} -> {note:3s}  {info}')
    for ext, text in texts.items():
        open(os.path.join(kit_dir, f'{kit}-{ext}.js'), 'w').write(text)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
