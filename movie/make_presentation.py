#!/usr/bin/env python3
"""Builds the HTML presentation (stadiae_explainer.html) from what `record.js --present` stored in build/present/:
the screenshots of the window (img/) and the log of the session (events.json: when the cursor moved, clicked, which
ring or key cap was shown, where the view zoomed). The page is explainer_template.html, the same player as the
PulseWave explainers, with the narration, the length of each voice clip and the session log put in.

  python3 movie/make_presentation.py

writes   stadiae_explainer.html          the page (the clips are read from the folders below)
         stadiae_explainer_voice/        the clips of voice/ (cCC_SS.mp3), copied
         stadiae_explainer_img/          the screenshots that are used
"""
import json, os, shutil, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'build', 'present')
OUT = os.path.join(HERE, 'stadiae_explainer.html')
IMG = os.path.join(HERE, 'stadiae_explainer_img')
VOICE = os.path.join(HERE, 'stadiae_explainer_voice')     # the clips, as in the PulseWave explainers: only the ones the page plays


def dur(path):
    return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).decode())


narr = json.load(open(os.path.join(HERE, 'narration.json')))
log = json.load(open(os.path.join(SRC, 'events.json')))
steps = [s for s in log['steps'] if 'id' in s]
end = [s for s in log['steps'] if 'end' in s][0]['end']

# narration and the lengths of the clips, per chapter
N, D, k = [], [], 0
for c in narr['chapters']:
    ids = ['c%02d_%02d' % (c['id'], i) for i in range(len(c['steps']))]
    for i, id_ in enumerate(ids):
        assert steps[k + i]['id'] == id_, (steps[k + i]['id'], id_)
    k += len(ids)
    N.append({'title': c['title'], 'steps': c['steps']})
    D.append([round(dur(os.path.join(HERE, 'voice', i + '.mp3')), 2) for i in ids])
assert k == len(steps)

if os.path.isdir(VOICE): shutil.rmtree(VOICE)
os.makedirs(VOICE)
for c in narr['chapters']:
    for i in range(len(c['steps'])): shutil.copy(os.path.join(HERE, 'voice', 'c%02d_%02d.mp3' % (c['id'], i)), VOICE)

# the log: round the numbers, drop what the page does not use
ev = []
for e in log['events']:
    o = dict(e)
    o['t'] = round(e['t'], 3)
    for key in ('x', 'y'):
        if key in o: o[key] = round(o[key], 1)
    if 'r' in o and o['r'] is not None: o['r'] = [round(v, 1) for v in o['r']]
    if 'tag' in o and o['tag'] is not None: o['tag'] = [round(v, 1) for v in o['tag']]
    ev.append(o)

# only the pictures that the log names are copied
used = {e['img'] for e in ev if e['k'] == 'snap'}
if os.path.isdir(IMG): shutil.rmtree(IMG)
os.makedirs(IMG)
for n in sorted(used): shutil.copy(os.path.join(SRC, 'img', n), os.path.join(IMG, n))

scene = {'steps': [{'id': s['id'], 'start': round(s['start'], 3)} for s in steps], 'end': round(end, 3), 'events': ev}
html = open(os.path.join(HERE, 'explainer_template.html')).read()
html = html.replace('@@NARR@@', 'var NARR = ' + json.dumps(N, ensure_ascii=False, indent=1) + ';')
html = html.replace('@@VOICE@@', 'var VOICE = ' + json.dumps({'dir': 'stadiae_explainer_voice/', 'd': D}) + ';')
html = html.replace('@@SCENE@@', 'var SCENE = ' + json.dumps(scene, separators=(',', ':'), ensure_ascii=False) + ';')
open(OUT, 'w').write(html)
size = sum(os.path.getsize(os.path.join(IMG, n)) for n in used)
print('%s: %d steps, %d events, %d pictures (%.1f MB)' % (os.path.basename(OUT), len(steps), len(ev), len(used), size / 1e6))
