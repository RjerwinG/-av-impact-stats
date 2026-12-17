import {
  parseStatImport,
  type ImportPlan,
  type ImportRosterPlayer,
  type ImportSetId,
  type ImportedLine,
} from "./importStats";

const SETS: ImportSetId[] = ["set1", "set2", "set3", "set4", "set5"];

const ZERO: ImportedLine = {
  kills: 0,
  errors: 0,
  inPlay: 0,
  assists: 0,
  digs: 0,
  blocks: 0,
  blockAssists: 0,
  sr: 0,
  sr3: 0,
  sr2: 0,
  sr1: 0,
  sre: 0,
  aces: 0,
  serveInPlay: 0,
  serveErrors: 0,
  blockErrors: 0,
};

export interface MatchFileRead {
  plans: ImportPlan[];
  error?: string;
}

function emptyLine(): ImportedLine {
  return { ...ZERO };
}

function asCount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function lineFrom(raw: unknown): ImportedLine {
  const line = emptyLine();
  if (!raw || typeof raw !== "object") return line;
  const rec = raw as Record<string, unknown>;
  (Object.keys(ZERO) as (keyof ImportedLine)[]).forEach((key) => {
    if (key in rec) line[key] = asCount(rec[key]);
  });
  return line;
}

function planFromStats(
  stats: unknown,
  roster: ImportRosterPlayer[]
): ImportPlan {
  const bySet: ImportPlan["bySet"] = {};
  const matched: ImportPlan["matched"] = [];
  const issues: ImportPlan["issues"] = [];
  const source = stats && typeof stats === "object" ? (stats as Record<string, unknown>) : {};
  for (const setId of SETS) {
    const setRaw = source[setId];
    if (!setRaw || typeof setRaw !== "object") continue;
    const setMap: Record<string, ImportedLine> = {};
    for (const [key, value] of Object.entries(setRaw as Record<string, unknown>)) {
      const player = roster.find((item) => item.id === key || item.number.trim() === key.replace(/^#/, ""));
      if (!player) {
        issues.push({ row: 0, message: `No roster match for ${key}.` });
        continue;
      }
      setMap[player.id] = lineFrom(value);
      matched.push({ setId, playerId: player.id, number: player.number, name: player.name });
    }
    if (Object.keys(setMap).length > 0) bySet[setId] = setMap;
  }
  const sets = (Object.keys(bySet) as ImportSetId[]).sort();
  return {
    bySet,
    sets,
    matched,
    issues,
    totals: { kills: 0, errors: 0, blocks: 0, blockAssists: 0, blockErrors: 0, aces: 0 },
  };
}

export function readMatchFile(
  text: string,
  roster: ImportRosterPlayer[],
  fallbackSet: ImportSetId
): MatchFileRead {
  const trimmed = text.trim();
  if (!trimmed) return { plans: [], error: "That file is empty." };
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    let data: unknown;
    try {
      data = JSON.parse(trimmed);
    } catch {
      return { plans: [], error: "That JSON file could not be read." };
    }
    if (data && typeof data === "object" && !Array.isArray(data) && "matches" in data && Array.isArray((data as { matches: unknown }).matches)) {
      const matches = (data as { matches: unknown[] }).matches;
      const plans = matches.map((match) => {
        const stats = match && typeof match === "object" && "stats" in match ? (match as { stats: unknown }).stats : match;
        const plan = planFromStats(stats, roster);
        return plan;
      }).filter((plan) => plan.matched.length > 0);
      if (plans.length === 0) return { plans: [], error: "No players in that archive match this roster." };
      return { plans };
    }
    if (data && typeof data === "object" && !Array.isArray(data) && "stats" in data) {
      const plan = planFromStats((data as { stats: unknown }).stats, roster);
      if (plan.matched.length === 0) return { plans: [], error: "No players in that file match this roster." };
      return { plans: [plan] };
    }
  }
  const plan = parseStatImport(text, roster, fallbackSet);
  if (plan.matched.length === 0) {
    return { plans: [], error: plan.issues[0]?.message || "No stat rows matched the roster." };
  }
  return { plans: [plan] };
}

export function describeImport(plans: ImportPlan[]): { matches: number; players: number } {
  const players = new Set<string>();
  for (const plan of plans) {
    for (const row of plan.matched) players.add(row.playerId);
  }
  return { matches: plans.length, players: players.size };
}
