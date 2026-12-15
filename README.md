# AV Impact

Phone stat tracker for AV Impact volleyball. One tap per play for attack, defense, serve receive, and serving, with a six-player court, subs, box score, CSV export, print, and microphone voice mode.

Stats stay in this browser under the `localStorage` key `av-impact-stats-v1`.

## Run

```bash
npm install
npm run dev
```

`npm run build` typechecks and writes `dist/`. `npm run preview` serves that build.

## Home screen

The site includes a web app manifest and icons. On a phone, open the HTTPS site in Chrome or Safari and use Add to Home Screen. Voice mode uses the browser microphone, which requires that HTTPS origin.

## Voice examples

With Voice on, say a player and a stat, such as “Mikey ace”, “Khloe kill”, “Bailey serve receive error”, or “Brenna dig”.
