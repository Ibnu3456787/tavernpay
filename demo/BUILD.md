# BUILD — TavernPay demo video

Sources: `demo/shots/*.png` (Playwright dashboard captures + PIL terminal
slides) and `demo/audio/seg*.mp3` (Deepgram TTS, voice `aura-asteria-en`,
from `demo/NARRATION.md`).

## Narration (re-synthesize a segment)

```sh
KEY=$(cat ~/.config/deepgram/api-key)   # never print the key
curl -s -X POST "https://api.deepgram.com/v1/speak?model=aura-asteria-en" \
  -H "Authorization: Token $KEY" -H "Content-Type: application/json" \
  -d '{"text":"<segment text>"}' -o demo/audio/segN.mp3
```

## Slides

PIL slides: `/tmp/make-slides.py` (regenerate with `python3
/tmp/make-slides.py`). Dashboard shots: Playwright
`playwright-core` in `/tmp/pwcheck` (see `shoot.cjs`; gnoweb needs its
CSS/JS fetched via curl and served locally — Chromium cannot reach
`onyx.testnets.gno.land` directly from this VM).

## Assemble (v1 timeline, 122 s)

One clip per (image, audio-segment, offset, duration); then concat:

```sh
cd demo
mk() { ffmpeg -v error -y -loop 1 -t "$4" -i "shots/$1" -ss "$3" -t "$4" \
  -i "audio/$2" -c:v libx264 -pix_fmt yuv420p -r 30 -c:a aac "$5"; }
# seg0 13.531s: title 0/7.0, home 7.0/6.531
# seg1 17.424s: term15 0/8.0, invoice15 8.0/5.0, receipt15 13.0/4.424
# seg2 11.259s: term-reject 0/11.259
# seg3 20.532s: agents 0/7.0, receipt3 7.0/6.0, term-agent 13.0/7.532
# seg4 17.816s: invoice2 0/7.0, split 7.0/10.816
# seg5 11.677s: term-cancel 0/11.677
# seg6 13.087s: invoices 0/5.0, gnoweb 5.0/8.087
# seg7 16.745s: term-stats 0/9.0, followups 9.0/7.745 (fade out last 0.6s)
printf "file 'c00.mp4'\n... (16 clips in order)\n" > concat.txt
ffmpeg -v error -y -f concat -safe 0 -i concat.txt -c copy tavernpay-demo.mp4
```

## Verify

```sh
ffprobe -v error -show_entries format=duration \
  -show_entries stream=codec_name,width,height -of default=noprint_wrappers=1 \
  tavernpay-demo.mp4
ffmpeg -v error -i tavernpay-demo.mp4 -f null -   # must exit 0, no errors
```

v1 verified 30 Nov 2026: 122.15 s, 1280×720, H.264 + AAC, decodes clean,
audio present (narration, non-silent).
