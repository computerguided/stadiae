#!/usr/bin/env python3
"""Builds the film from what record.js stored in build/: the screencast frames (each with the time Chrome produced
it) and the timeline of narration steps (when each one really started). The voice clips in voice/ are laid on the
audio track at those times, the voice is levelled, and everything is muxed into stadiae-tutorial.mp4 with a soft
subtitle track (stadiae-tutorial.srt is written next to it as well).

  python3 movie/assemble.py            needs ffmpeg
"""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, 'build')
OUT = os.path.join(HERE, 'stadiae-tutorial.mp4')
SRT = os.path.join(HERE, 'stadiae-tutorial.srt')
FPS = 30

tl = json.load(open(os.path.join(BUILD, 'timeline.json')))
t0 = tl['t0']
steps = [s for s in tl['steps'] if 'id' in s]
end = [s for s in tl['steps'] if 'end' in s][0]['end']
frames = tl['frames']

# ---- video: every frame stays until the next one arrived --------------------------------------------------
lst = os.path.join(BUILD, 'frames.txt')
times = [max(0.0, f['ts'] - t0) for f in frames]
with open(lst, 'w') as fh:
    for i, f in enumerate(frames):
        t = times[i]
        nxt = times[i + 1] if i + 1 < len(frames) else end
        d = max(0.001, nxt - t)
        if i == 0:
            d = max(d, 0.001) + t            # the first frame also covers the time before it
        fh.write("file 'frames/%s'\nduration %.4f\n" % (f['file'], d))
    fh.write("file 'frames/%s'\n" % frames[-1]['file'])

video = os.path.join(BUILD, 'video.mp4')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst,
                '-vf', 'fps=%d,scale=1920:1080:flags=lanczos,format=yuv420p' % FPS, '-r', str(FPS),
                '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-movflags', '+faststart', video], check=True)

# ---- audio: clips at their step times, one level for the whole voice track -------------------------------
ins, parts = [], []
for i, s in enumerate(steps):
    ins += ['-i', os.path.join(HERE, 'voice', s['id'] + '.mp3')]
    parts.append('[%d:a]aformat=sample_rates=44100:channel_layouts=mono,adelay=%d:all=1[a%d]' % (i, round(s['start'] * 1000), i))
mix = ''.join('[a%d]' % i for i in range(len(steps))) + 'amix=inputs=%d:normalize=0:duration=longest,apad=whole_dur=%.3f,atrim=0:%.3f,loudnorm=I=-16:TP=-1.5:LRA=9[v]' % (len(steps), end, end)
voice = os.path.join(BUILD, 'voice.m4a')
subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ins + ['-filter_complex', ';'.join(parts) + ';' + mix, '-map', '[v]',
                '-ar', '44100', '-c:a', 'aac', '-b:a', '192k', voice], check=True)

# ---- subtitles ----------------------------------------------------------------------------------------------
def ts(t):
    h, m = int(t // 3600), int(t % 3600 // 60)
    return ('%02d:%02d:%06.3f' % (h, m, t % 60)).replace('.', ',')

def wrap(text, width=62):
    out, line = [], ''
    for w in text.split():
        if len(line) + len(w) + 1 > width and line:
            out.append(line); line = w
        else:
            line = (line + ' ' + w).strip()
    out.append(line)
    return '\n'.join(out)

with open(SRT, 'w') as fh:
    for i, s in enumerate(steps, 1):
        fh.write('%d\n%s --> %s\n%s\n\n' % (i, ts(s['start']), ts(s['start'] + s['dur'] + 0.2), wrap(s['text'])))

subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-i', voice, '-i', SRT, '-map', '0:v', '-map', '1:a', '-map', '2:s',
                '-c:v', 'copy', '-c:a', 'copy', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-metadata:s:a:0', 'language=eng',
                '-metadata', 'title=Stadiae tutorial', '-movflags', '+faststart', OUT], check=True)
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT], capture_output=True, text=True).stdout)
print('%s  %.1f s  %.1f MB' % (OUT, dur, os.path.getsize(OUT) / 1e6))
