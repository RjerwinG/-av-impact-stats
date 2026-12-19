/** Derive passer → scorer connections from consecutive play-by-play entries. */

export interface SequentialPlay {
  scope: string;
  playerId: string;
  stat: string;
}

export interface ConnectionCount {
  fromId: string;
  toId: string;
  count: number;
  twoMade: number;
  threeMade: number;
}

export function deriveSequentialConnections(
  plays: SequentialPlay[],
  fromStat: string,
  toStats: readonly string[],
  scope?: string | null
): ConnectionCount[] {
  const tallies = new Map<string, ConnectionCount>();
  for (let i = 0; i < plays.length - 1; i++) {
    const from = plays[i];
    const to = plays[i + 1];
    if (from.stat !== fromStat) continue;
    if (!toStats.includes(to.stat)) continue;
    if (from.scope !== to.scope) continue;
    if (scope && from.scope !== scope) continue;
    if (!from.playerId || !to.playerId || from.playerId === to.playerId) continue;
    const key = `${from.playerId}\0${to.playerId}`;
    const current = tallies.get(key) ?? {
      fromId: from.playerId,
      toId: to.playerId,
      count: 0,
      twoMade: 0,
      threeMade: 0,
    };
    current.count += 1;
    if (to.stat === "fg2m" || to.stat === "twoMade") current.twoMade += 1;
    if (to.stat === "fg3m" || to.stat === "threeMade") current.threeMade += 1;
    tallies.set(key, current);
  }
  return [...tallies.values()].sort(
    (a, b) => b.count - a.count || a.fromId.localeCompare(b.fromId) || a.toId.localeCompare(b.toId)
  );
}

export function compactPlayerLabel(number: string, name: string, fallback = "Player"): string {
  const first = name.trim().split(/\s+/).filter(Boolean)[0] ?? "";
  const jersey = number.trim();
  if (jersey && first) return `#${jersey} ${first}`;
  if (first) return first;
  if (jersey) return `#${jersey}`;
  return fallback;
}

export function formatConnectionLine(fromLabel: string, toLabel: string, count: number): string {
  return `${fromLabel} → ${toLabel} · ${count}`;
}
