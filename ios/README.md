# Impact Stats for iOS

Native SwiftUI volleyball tracker that mirrors the web app in this repository.

## Features

- Default AV Impact roster with a strict 6-player court and bench
- Rotation positions 1–6 on the starting lineup, Rotate, and designated libero tracking
- Set 1–5 live tracking plus combined Match totals
- One-tap shorthand buttons: Kill, Err, In-Play, Ast, Dig, Blk, SR, SRE, In, Ace, SE
- Fast shorthand entry such as `3 K`, `4 SR3`, or `Bailey to Khloe K`
- Sub Out sheet that swaps a bench player into the open court slot
- Live scoreboard, undo, box score, pass rating, hit %, block +/−, and Setter → Hitter connections
- Local JSON persistence

## Build

```bash
xcodegen generate
xcodebuild -scheme AVImpactStats -destination 'platform=iOS Simulator,name=iPhone 17' build test
```
