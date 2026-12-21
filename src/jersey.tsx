import type { CSSProperties } from "react";

export const NEON_JERSEY_GREEN = "#39FF14";
export const NEON_JERSEY_BLUE = "#00E5FF";

export const NEON_JERSEY_COLORS = [NEON_JERSEY_GREEN, NEON_JERSEY_BLUE] as const;

export function neonJerseyColor(index: number): string {
  const safe = Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0;
  return NEON_JERSEY_COLORS[safe % NEON_JERSEY_COLORS.length];
}

export function rosterColorIndex(players: { id: string }[], playerId: string): number {
  const idx = players.findIndex((player) => player.id === playerId);
  return idx >= 0 ? idx : 0;
}

export function JerseyNumber({
  number,
  colorIndex,
}: {
  number: string;
  colorIndex: number;
}) {
  const shown = number.trim().replace(/^#/, "");
  if (!shown) return null;
  return (
    <span
      className="av-jersey-num"
      style={{ "--jersey-neon": neonJerseyColor(colorIndex) } as CSSProperties}
    >
      #{shown}
    </span>
  );
}

export function PlayerIdentity({
  number,
  name,
  colorIndex,
}: {
  number: string;
  name: string;
  colorIndex: number;
}) {
  const shownNumber = number.trim().replace(/^#/, "");
  const shownName = name.trim();
  return (
    <span className="av-player-id">
      <JerseyNumber number={shownNumber} colorIndex={colorIndex} />
      {shownNumber && shownName ? " " : null}
      {shownName ? <span className="av-player-name">{shownName}</span> : null}
    </span>
  );
}
