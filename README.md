# Impact Stats

Phone stat tracker for volleyball and basketball. Switch sports in the header. Volleyball keeps the one-tap court, subs, box score, voice mode, and its saved roster. Basketball starts with an empty roster: five on the court, a live scoreboard, and the same sub modal.

Stats stay in this browser. Volleyball uses `av-impact-stats-v1`. Basketball uses `impact-stats-basketball-v1`, with game history in `impact-stats-basketball-games-v1`. Save PDF writes a stat-sheet file on the device.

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
