# Impact Stats

Phone stat tracker for volleyball and basketball. Switch sports with the Sport dropdown in the header. Volleyball keeps the one-tap court, subs, box score, voice mode, and its saved roster. The starting lineup shows rotation positions 1–6, with position 1 as the serving spot, a Rotate control, and an optional designated libero marked with an L. Basketball opens with ten blank slots — five starters on the court and five on the bench — plus a live scoreboard and the same sub modal. Names, jerseys, and positions stay empty until you fill them in.

Stats stay in this browser. Volleyball uses `av-impact-stats-v1`. Basketball uses `impact-stats-basketball-v1`, with game history in `impact-stats-basketball-games-v1`. Save PDF writes a stat-sheet file on the device.

## Run

```bash
npm install
npm run dev
```

`npm run build` typechecks and writes `dist/`. `npm run preview` serves that build.

## Native iOS app

A SwiftUI iPhone/iPad app lives in `ios/`. It keeps the same volleyball roster, set tracking, shorthand stat codes, Sub Out bench sheet, scoreboard, rotation and libero tracking, and impact calculations as the web app. Stats stay on device.

```bash
cd ios
xcodegen generate
xcodebuild -scheme AVImpactStats -destination 'platform=iOS Simulator,name=iPhone 17' -derivedDataPath DerivedData build
```

Open `ios/AVImpactStats.xcodeproj` in Xcode to run on a simulator or device.

## Home screen

The site includes a web app manifest and icons. On a phone, open the HTTPS site in Chrome or Safari and use Add to Home Screen. Voice mode uses the browser microphone, which requires that HTTPS origin.

## Voice examples

With Voice on, say a player and a stat, such as “Mikey ace”, “Khloe kill”, “Bailey serve receive error”, or “Brenna dig”. “Bailey to Khloe kill” records Bailey’s assist and Khloe’s kill together. A compact mic pill next to the Voice button shows the active input, such as `Mic: AirPods Pro`. If the browser hides device names, it shows `Mic: System Mic` or `Mic: Default Mic`.

Setter → Hitter (volleyball) and Assist Connections (basketball) fill in automatically when an assist is logged immediately before a different teammate’s kill or made basket. Undo and Reset follow the play-by-play history.
