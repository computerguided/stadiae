Stadiae tutorial movie
======================

The film (stadiae-tutorial.mp4, deleted on 11 December 2026; assemble.py makes it again from build/) was a narrated screen recording of Stadiae (1920 x 1080, 30 fps, H.264 + AAC, loudness -17 LUFS)
with a soft subtitle track; stadiae-tutorial.srt was the same subtitle text. Chapters:
  1 Introduction                  the finished WIND example
  2 The method behind Stadiae     FCM (github.com/computerguided/FCM): device and component level, functional components,
                                  interfaces and messages, handlers, the message queue and run-to-completion, state machines
  3 The window
  4 The device                    builds a small coffee machine: component, interface, messages, handler, wiring
  5 The behaviour                 states, transitions, actions
  6 The layout                    steering the diagrams with the arrow keys (direction, length), on the state machine
                                  and on the device diagram
  7 The output                    specification export, images, JSON
  8 Claude                        the optional bridge

stadiae_explainer.html is the same walk-through as a page, in the format of the PulseWave explainers (chapters, one
narrated step per clip, seek bar, captions, speed, full screen). Its clips are read from stadiae_explainer_voice/ (a copy of
voice/) and its pictures from stadiae_explainer_img/ (keep the three together; webpage/ links to all three). The pictures are screenshots of the real window at its normal size,
taken while record.js ran the same steps; the cursor, clicks, rings, tags and key caps are not in them but in a log of
the session, and the page draws them. Where a diagram is small (chapter 6) the view zooms in on it and says so with a
"Zoomed in" chip; for that the screenshots of the diagram are taken at three times the resolution. The film
(stadiae-tutorial.mp4) was recorded with the diagrams enlarged (record.js --fit); the page shows them at their size.

Nothing in it is edited by hand: record.js drives the real stadiae.html in headless Chrome (an animated cursor and real
mouse and key events over the DevTools protocol, a screencast of every frame) and assemble.py lays the voice-over on it.

  narration.json      the spoken text, one string per step (voice lUTamkMw7gOzZbFIwmq4, model eleven_v4, as in PulseWave)
  voice/cCC_SS.mp3    (CC = chapter number above, SS = step) one clip per step, as delivered by ElevenLabs, one take each (about 1 credit per character, 4 450
                      in total). voice/generations.tsv lists the generation of each clip in ElevenLabs flow
                      CwkfAcK31p9rAwhlzczR.
  record.js           one function per step: what is clicked and typed, which part of the window is highlighted, and
                      when (relative to the start of the step). It checks the model after the wiring steps, so a step
                      that did not do what the voice says stops the run.
  actor.js            cursor, clicks, typing, highlights and title cards, and the screencast recorder.
  cdp.js              a minimal Chrome DevTools Protocol client (Node 20, no packages).
  assemble.py         frames -> video at their real timings, clips -> audio at the moments the steps started,
                      loudnorm, subtitles, mux.

  node --experimental-websocket movie/record.js          record (about 4 min, writes movie/build/)
  node --experimental-websocket movie/record.js --dry    the same without recording; a screenshot per step in build/
  node --experimental-websocket movie/record.js --dry --fast    no waiting: checks that every step still works
  python3 movie/assemble.py                              build stadiae-tutorial.mp4 (needs ffmpeg)
  node --experimental-websocket movie/record.js --present
                                                          the same run in real time without a video: screenshots and
                                                          the session log in movie/build/present/ (about 8 minutes)
  python3 movie/make_presentation.py                     build stadiae_explainer.html and stadiae_explainer_img/
                                                          from that (explainer_template.html is the player)
  node --experimental-websocket movie/record.js --fit    (with the first command) enlarge the diagrams, as in the film

Changing the narration: change the text in narration.json, generate the clip again with the same voice and model,
replace voice/cCC_SS.mp3 and run record.js and assemble.py again (the steps wait for their clip, so the timing follows).
Changing the app: run record.js --dry --fast first; a selector that no longer exists is reported with the step name.
"stadiae" in the narration is spelled "Stadiae" and read as the text model reads it; if the name should be said another
way, respell it in narration.json (in the clips that contain it: c01_00, c01_01, c05_01, c06_01) and generate those again.
