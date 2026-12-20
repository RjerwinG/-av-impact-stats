export type SetId = "set1" | "set2" | "set3" | "set4" | "set5";
export type SetScore = { home: number; away: number };

const SET_IDS: SetId[] = ["set1", "set2", "set3", "set4", "set5"];
const SETS_TO_WIN = 3;

export function setTargetFor(setId: SetId): number {
  return setId === "set5" ? 15 : 25;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.floor(value);
}

function clampTarget(target: number): number {
  if (!Number.isFinite(target) || target < 1) return 25;
  return Math.floor(target);
}

function homeHasWonSet(home: number, away: number, target: number): boolean {
  return home >= target && home - away >= 2;
}

function setIsComplete(home: number, away: number, target: number): boolean {
  return homeHasWonSet(home, away, target) || homeHasWonSet(away, home, target);
}

function inDeuce(home: number, away: number, target: number): boolean {
  return home >= target - 1 && away >= target - 1;
}

function deuceWinChance(home: number, away: number): number {
  if (home === away) return 0.5;
  if (home === away + 1) return 0.75;
  if (away === home + 1) return 0.25;
  return home > away ? 1 : 0;
}

function setWinChance(home: number, away: number, target: number): number {
  if (homeHasWonSet(home, away, target)) return 1;
  if (homeHasWonSet(away, home, target)) return 0;
  if (inDeuce(home, away, target)) return deuceWinChance(home, away);

  const memo = new Map<string, number>();
  const visit = (h: number, a: number): number => {
    if (homeHasWonSet(h, a, target)) return 1;
    if (homeHasWonSet(a, h, target)) return 0;
    if (inDeuce(h, a, target)) return deuceWinChance(h, a);
    const key = `${h},${a}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const value = 0.5 * visit(h + 1, a) + 0.5 * visit(h, a + 1);
    memo.set(key, value);
    return value;
  };

  return visit(home, away);
}

function roundPercent(chance: number): number {
  return Math.min(100, Math.max(0, Math.round(chance * 100)));
}

function roundSymmetricPercent(home: number, away: number, chance: number): number {
  if (home === away) return 50;
  if (home > away) return roundPercent(chance);
  return 100 - roundPercent(1 - chance);
}

export function setWinProbability(home: number, away: number, target: number): number {
  const h = clampScore(home);
  const a = clampScore(away);
  const t = clampTarget(target);
  if (h === 0 && a === 0) return 50;
  return roundSymmetricPercent(h, a, setWinChance(h, a, t));
}

export function opponentWinProbability(homePct: number): number {
  const home = Number.isFinite(homePct) ? Math.min(100, Math.max(0, Math.round(homePct))) : 50;
  return 100 - home;
}

export function dualWinProbabilityLabel(
  homeName: string,
  awayName: string,
  homePct: number,
  awayPct: number
): string {
  return `${homeName} ${homePct}% vs ${awayName} ${awayPct}% chance of winning`;
}

function matchWinChance(homeSets: number, awaySets: number, remaining: number[]): number {
  if (homeSets >= SETS_TO_WIN) return 1;
  if (awaySets >= SETS_TO_WIN) return 0;
  if (remaining.length === 0) {
    if (homeSets === awaySets) return 0.5;
    return homeSets > awaySets ? 1 : 0;
  }
  const [setChance, ...rest] = remaining;
  return (
    setChance * matchWinChance(homeSets + 1, awaySets, rest) +
    (1 - setChance) * matchWinChance(homeSets, awaySets + 1, rest)
  );
}

export function matchWinProbability(scores: Record<SetId, SetScore>): number {
  let homeSets = 0;
  let awaySets = 0;
  const remaining: number[] = [];
  let liveSetUsed = false;

  for (const setId of SET_IDS) {
    if (homeSets >= SETS_TO_WIN || awaySets >= SETS_TO_WIN) break;
    const target = setTargetFor(setId);
    const score = scores[setId] ?? { home: 0, away: 0 };
    const home = clampScore(score.home);
    const away = clampScore(score.away);

    if (homeHasWonSet(home, away, target)) {
      homeSets += 1;
      continue;
    }
    if (homeHasWonSet(away, home, target)) {
      awaySets += 1;
      continue;
    }

    const inProgress = (home > 0 || away > 0) && !setIsComplete(home, away, target);
    if (inProgress && !liveSetUsed) {
      remaining.push(setWinChance(home, away, target));
      liveSetUsed = true;
    } else {
      remaining.push(0.5);
    }
  }

  if (homeSets === 0 && awaySets === 0 && remaining.every((chance) => chance === 0.5)) {
    return 50;
  }
  const chance = matchWinChance(homeSets, awaySets, remaining);
  if (Math.abs(chance - 0.5) < 1e-12) return 50;
  if (chance > 0.5) return roundPercent(chance);
  return 100 - roundPercent(1 - chance);
}
