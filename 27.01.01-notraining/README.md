# Stop Training On Me

One page with the switch for each app that trains AI on your stuff: https://notraining-daily.marcdshark.com

The video (`video.mp4`, 12 s) shows X's own Grok setting, LinkedIn's and GitHub's switched on, as cropped stills from my accounts, then the page.

## What the page says, and how far to trust it

- The list was checked on 2 January 2027, and the page says so. It is not every app there is.
- "On by default" comes from each company's own help pages. X's comes from TechCrunch.
- Not every link was opened signed in, so some may land on a sign-in page or a settings home.
- Ticks are saved in your browser only.

## Make the page again

In `source/`:

```
npm install && npx playwright install chromium
node build.mjs          # site/data.mjs + site/template.html -> dist/index.html
cp site/*.woff2 dist/
node site/og.mjs        # link preview and touch icon
python3 -m http.server 8765 -d dist &
mkdir -p out && node test.mjs
```

To publish it, change the name and domain in `wrangler.jsonc` to your own, then `npx wrangler deploy`.

Every row, sentence and link is in `site/data.mjs`. The notes behind them are in `research/`.

## Make the video again

Needs ffmpeg. Build the page first, then copy `making-of/film` and `making-of/stills` into `source/`, and run `mkdir -p out && node film/render.mjs film`. The result is `out/video.mp4`.
