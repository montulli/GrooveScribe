#!/usr/bin/env python3
"""Build Mike's spoken count (the "Mike's count" click sound) from his recordings (needs ffmpeg).

    python3 soundfont/NewDrumSamples/build_count.py

Reads "Mikes Count WAV/1.wav" ... "15.wav" (each number already cut from Mike's recording, trimmed to start on
the word and levelled to the click's loudness) and writes soundfont/count/mike-mp3.js, for every browser: a light MP3
(64 kbps, 44.1 kHz mono, about 50 KB; starts on the same sample as the WAV, which matters for the timing). It sets
MIDI.MikesCount: the numbers 1 to 15 on MIDI notes 78 to 92 (constant_OUR_MIDI_VOICE_1 and on), in MIDI.js's note
names. js/mikesCount.js loads the file only when Mike's count is chosen and adds it to the drum kit playing.
"""
import base64, os, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, 'Mikes Count WAV')
OUT = os.path.join(HERE, '..', 'count')
FIRST_NOTE = 78  # constant_OUR_MIDI_VOICE_1 in js/constants.js
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']


def note_name(midi):
    return NAMES[midi % 12] + str(midi // 12 - 1)


def main():
    for ext, codec in (('mp3', ['-c:a', 'libmp3lame', '-b:a', '64k']),):
        lines = []
        for n in range(1, 16):
            with tempfile.NamedTemporaryFile(suffix='.' + ext) as tmp:
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(SOURCE, f'{n}.wav'), '-ac', '1',
                                '-ar', '44100', *codec, tmp.name], check=True)
                data = base64.b64encode(open(tmp.name, 'rb').read()).decode()
            mime = 'audio/ogg' if ext == 'ogg' else 'audio/mp3'
            lines.append(f'  "{note_name(FIRST_NOTE + n - 1)}": "data:{mime};base64,{data}", // {n}')
        js = ("// Mike's count: the numbers 1 to 15 in Mike's voice (MikesLessons.com), on MIDI notes "
              f'{FIRST_NOTE} to {FIRST_NOTE + 14}.\n'
              '// Built by soundfont/NewDrumSamples/build_count.py; loaded by js/mikesCount.js when chosen.\n'
              "if (typeof MIDI === 'undefined') var MIDI = {};\n"
              'MIDI.MikesCount = {\n' + '\n'.join(lines) + '\n};\n')
        with open(os.path.join(OUT, f'mike-{ext}.js'), 'w') as f:
            f.write(js)
        print('wrote', f'mike-{ext}.js', len(js) // 1024, 'KB')


if __name__ == '__main__':
    main()
