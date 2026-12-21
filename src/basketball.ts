/** Basketball sheet state. The default roster is ten blank slots. Volleyball keeps its own roster. */

import { deriveSequentialConnections, type ConnectionCount } from "./connections";

export const BB_STORAGE_KEY = "impact-stats-basketball-v1";
export const BB_GAMES_KEY = "impact-stats-basketball-games-v1";
export const SPORT_KEY = "impact-stats-sport-v1";

export type Sport = "volleyball" | "basketball";
export type PeriodId = "q1" | "q2" | "q3" | "q4" | "ot";
export type PeriodView = PeriodId | "game";

export type BbStat =
  | "fg2m"
  | "fg2x"
  | "fg3m"
  | "fg3x"
  | "ftm"
  | "ftx"
  | "reb"
  | "ast"
  | "stl"
  | "blk"
  | "to";

export interface BbPlayer {
  id: string;
  number: string;
  name: string;
  position: string;
  onCourt: boolean;
}

export interface BbLine {
  fg2m: number;
  fg2x: number;
  fg3m: number;
  fg3x: number;
  ftm: number;
  ftx: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  to: number;
}

export type BbStats = Record<PeriodId, Record<string, BbLine>>;

export interface BbStatEvent {
  kind: "stat";
  period: PeriodId;
  playerId: string;
  stat: BbStat;
  playerLabel: string;
}

export interface BbOppEvent {
  kind: "opp";
  period: PeriodId;
  delta: number;
}

export type BbEvent = BbStatEvent | BbOppEvent;

export interface BbState {
  opponent: string;
  period: PeriodView;
  opponentByPeriod: Record<PeriodId, number>;
  players: BbPlayer[];
  stats: BbStats;
  history: BbEvent[];
}

export interface BbGame {
  id: string;
  savedAt: string;
  label: string;
  opponent: string;
  clubName: string;
  home: number;
  opponentScore: number;
  players: BbPlayer[];
  stats: BbStats;
  opponentByPeriod: Record<PeriodId, number>;
}

export const PERIODS: PeriodId[] = ["q1", "q2", "q3", "q4", "ot"];
export const PERIOD_LABELS: Record<PeriodView, string> = {
  q1: "Q1",
  q2: "Q2",
  q3: "Q3",
  q4: "Q4",
  ot: "OT",
  game: "Game",
};
export const MAX_ON_COURT = 5;
export const BENCH_SLOTS = 5;

/** Ten blank slots: five starters on the court and five on the bench. No sample names or jersey numbers. */
export const DEFAULT_BB_PLAYERS: BbPlayer[] = Array.from({ length: MAX_ON_COURT + BENCH_SLOTS }, (_, index) => ({
  id: `bb-slot-${index + 1}`,
  number: "",
  name: "",
  position: "",
  onCourt: index < MAX_ON_COURT,
}));

export const PRIMARY_STATS: { key: BbStat; label: string }[] = [
  { key: "fg2m", label: "+2" },
  { key: "fg2x", label: "2×" },
  { key: "fg3m", label: "+3" },
  { key: "fg3x", label: "3×" },
  { key: "reb", label: "REB" },
  { key: "ast", label: "AST" },
];

export const SECONDARY_STATS: { key: BbStat; label: string }[] = [
  { key: "ftm", label: "FT+" },
  { key: "ftx", label: "FT×" },
  { key: "stl", label: "STL" },
  { key: "blk", label: "BLK" },
  { key: "to", label: "TO" },
];

export const STAT_KEYS: BbStat[] = [...PRIMARY_STATS, ...SECONDARY_STATS].map((item) => item.key);

export const EMPTY_LINE: BbLine = {
  fg2m: 0,
  fg2x: 0,
  fg3m: 0,
  fg3x: 0,
  ftm: 0,
  ftx: 0,
  reb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  to: 0,
};

const BB_COLORS = [
  "#E53935",
  "#1E88E5",
  "#43A047",
  "#FB8C00",
  "#8E24AA",
  "#00ACC1",
  "#F4C20D",
  "#D81B60",
  "#6D4C41",
  "#3949AB",
  "#7CB342",
  "#546E7A",
];

export function colorForPlayer(playerId: string): string {
  let hash = 0;
  for (let i = 0; i < playerId.length; i++) hash = (hash * 31 + playerId.charCodeAt(i)) >>> 0;
  return BB_COLORS[hash % BB_COLORS.length];
}

export function emptyStats(): BbStats {
  return { q1: {}, q2: {}, q3: {}, q4: {}, ot: {} };
}

export function emptyOpponent(): Record<PeriodId, number> {
  return { q1: 0, q2: 0, q3: 0, q4: 0, ot: 0 };
}

export function freshState(): BbState {
  return {
    opponent: "Opponent",
    period: "q1",
    opponentByPeriod: emptyOpponent(),
    players: DEFAULT_BB_PLAYERS.map((player) => ({ ...player })),
    stats: emptyStats(),
    history: [],
  };
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

export function sanitizeLine(raw: unknown): BbLine {
  const line: BbLine = { ...EMPTY_LINE };
  if (!raw || typeof raw !== "object") return line;
  const rec = raw as Record<string, unknown>;
  for (const key of STAT_KEYS) line[key] = count(rec[key]);
  return line;
}

function sanitizePlayer(raw: unknown): BbPlayer | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const name = typeof rec.name === "string" ? rec.name.trim() : "";
  const number = typeof rec.number === "string" ? rec.number.trim() : "";
  const position = typeof rec.position === "string" ? rec.position.trim() : "";
  const id = typeof rec.id === "string" ? rec.id.trim() : "";
  if (!id && !name && !number) return null;
  return {
    id: id || `b${Math.random().toString(36).slice(2, 8)}`,
    number,
    name,
    position,
    onCourt: rec.onCourt === true,
  };
}

function capCourt(players: BbPlayer[]): BbPlayer[] {
  let on = 0;
  return players.map((player) => {
    if (!player.onCourt) return player;
    on += 1;
    return on <= MAX_ON_COURT ? player : { ...player, onCourt: false };
  });
}

export function sanitizeState(raw: unknown): BbState {
  const base = freshState();
  if (!raw || typeof raw !== "object") return base;
  const rec = raw as Record<string, unknown>;
  const opponent = typeof rec.opponent === "string" && rec.opponent.trim() ? rec.opponent : base.opponent;
  const period = rec.period === "game" || PERIODS.includes(rec.period as PeriodId) ? (rec.period as PeriodView) : "q1";
  const opponentByPeriod = emptyOpponent();
  const oppRaw = rec.opponentByPeriod;
  if (oppRaw && typeof oppRaw === "object") {
    const map = oppRaw as Record<string, unknown>;
    for (const id of PERIODS) opponentByPeriod[id] = count(map[id]);
  }
  const players = capCourt(
    (Array.isArray(rec.players) ? rec.players : []).map(sanitizePlayer).filter((player): player is BbPlayer => player !== null)
  );
  const stats = emptyStats();
  const statsRaw = rec.stats;
  if (statsRaw && typeof statsRaw === "object") {
    const byPeriod = statsRaw as Record<string, unknown>;
    for (const id of PERIODS) {
      const periodRaw = byPeriod[id];
      if (!periodRaw || typeof periodRaw !== "object") continue;
      for (const [playerId, line] of Object.entries(periodRaw as Record<string, unknown>)) {
        stats[id][playerId] = sanitizeLine(line);
      }
    }
  }
  const history = sanitizeHistory(rec.history);
  return { opponent, period, opponentByPeriod, players, stats, history };
}

function sanitizeHistory(raw: unknown): BbEvent[] {
  if (!Array.isArray(raw)) return [];
  const events: BbEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (!PERIODS.includes(rec.period as PeriodId)) continue;
    const period = rec.period as PeriodId;
    if (rec.kind === "opp" && typeof rec.delta === "number" && rec.delta !== 0) {
      events.push({ kind: "opp", period, delta: rec.delta });
    } else if (rec.kind === "stat" && typeof rec.playerId === "string" && STAT_KEYS.includes(rec.stat as BbStat)) {
      events.push({
        kind: "stat",
        period,
        playerId: rec.playerId,
        stat: rec.stat as BbStat,
        playerLabel: typeof rec.playerLabel === "string" ? rec.playerLabel : rec.playerId,
      });
    }
  }
  return events;
}

export function points(line: BbLine): number {
  return line.fg2m * 2 + line.fg3m * 3 + line.ftm;
}

export function fgMade(line: BbLine): number {
  return line.fg2m + line.fg3m;
}

export function fgAttempts(line: BbLine): number {
  return line.fg2m + line.fg2x + line.fg3m + line.fg3x;
}

export function formatMadeAttempts(made: number, missed: number): string {
  return `${made}-${made + missed}`;
}

export function formatPct(made: number, attempts: number): string {
  if (attempts <= 0) return "—";
  return `${Math.round((made / attempts) * 100)}%`;
}

export function sumLines(lines: BbLine[]): BbLine {
  return lines.reduce<BbLine>((acc, line) => {
    const next = { ...acc };
    for (const key of STAT_KEYS) next[key] = acc[key] + line[key];
    return next;
  }, { ...EMPTY_LINE });
}

export function lineFor(stats: BbStats, playerId: string, view: PeriodView): BbLine {
  if (view !== "game") return stats[view][playerId] ?? { ...EMPTY_LINE };
  return sumLines(PERIODS.map((id) => stats[id][playerId] ?? EMPTY_LINE));
}

export function teamLine(stats: BbStats, players: BbPlayer[], view: PeriodView): BbLine {
  return sumLines(players.map((player) => lineFor(stats, player.id, view)));
}

export function homePoints(stats: BbStats, players: BbPlayer[]): number {
  return points(teamLine(stats, players, "game"));
}

export function opponentTotal(pointsByPeriod: Record<PeriodId, number>): number {
  return PERIODS.reduce((sum, id) => sum + pointsByPeriod[id], 0);
}

export function playerTag(player: BbPlayer): string {
  const name = player.name.trim();
  const number = player.number.trim();
  if (number && name) return `#${number} ${name}`;
  if (name) return name;
  if (number) return `#${number}`;
  const slot = /^bb-slot-(\d+)$/.exec(player.id);
  return slot ? `#${slot[1]}` : "Player";
}

export function basketballJerseyNumber(player: BbPlayer): string {
  const number = player.number.trim();
  if (number) return number;
  if (player.name.trim()) return "";
  const slot = /^bb-slot-(\d+)$/.exec(player.id);
  return slot?.[1] ?? "";
}

export function recordingPeriod(view: PeriodView): PeriodId {
  return view === "game" ? "q4" : view;
}

export function applyStat(state: BbState, player: BbPlayer, stat: BbStat): BbState {
  if (state.period === "game") return state;
  const period = state.period;
  const existing = state.stats[period][player.id] ?? { ...EMPTY_LINE };
  return {
    ...state,
    stats: {
      ...state.stats,
      [period]: {
        ...state.stats[period],
        [player.id]: { ...existing, [stat]: existing[stat] + 1 },
      },
    },
    history: [
      ...state.history,
      { kind: "stat", period, playerId: player.id, stat, playerLabel: playerTag(player) },
    ],
  };
}

export function applyOpponent(state: BbState, delta: number): BbState {
  if (state.period === "game" || delta === 0) return state;
  const period = state.period;
  const current = state.opponentByPeriod[period];
  const next = Math.max(0, current + delta);
  const applied = next - current;
  if (applied === 0) return state;
  return {
    ...state,
    opponentByPeriod: { ...state.opponentByPeriod, [period]: next },
    history: [...state.history, { kind: "opp", period, delta: applied }],
  };
}

export function undoState(state: BbState): BbState {
  const last = state.history[state.history.length - 1];
  if (!last) return state;
  const history = state.history.slice(0, -1);
  if (last.kind === "opp") {
    return {
      ...state,
      history,
      opponentByPeriod: {
        ...state.opponentByPeriod,
        [last.period]: Math.max(0, state.opponentByPeriod[last.period] - last.delta),
      },
    };
  }
  const existing = state.stats[last.period][last.playerId] ?? { ...EMPTY_LINE };
  return {
    ...state,
    history,
    stats: {
      ...state.stats,
      [last.period]: {
        ...state.stats[last.period],
        [last.playerId]: { ...existing, [last.stat]: Math.max(0, existing[last.stat] - 1) },
      },
    },
  };
}

export function resetView(state: BbState): BbState {
  if (state.period === "game") {
    return { ...state, stats: emptyStats(), opponentByPeriod: emptyOpponent(), history: [] };
  }
  const period = state.period;
  return {
    ...state,
    stats: { ...state.stats, [period]: {} },
    opponentByPeriod: { ...state.opponentByPeriod, [period]: 0 },
    history: state.history.filter((event) => event.period !== period),
  };
}

export function sheetHasActivity(state: BbState): boolean {
  if (PERIODS.some((id) => state.opponentByPeriod[id] > 0)) return true;
  for (const id of PERIODS) {
    for (const line of Object.values(state.stats[id])) {
      if (STAT_KEYS.some((key) => line[key] > 0)) return true;
    }
  }
  return false;
}

export function clearedSheet(state: BbState): BbState {
  return {
    ...state,
    period: "q1",
    opponentByPeriod: emptyOpponent(),
    stats: emptyStats(),
    history: [],
  };
}

export function gameSnapshot(state: BbState, clubName: string): BbGame {
  const home = homePoints(state.stats, state.players);
  const opponentScore = opponentTotal(state.opponentByPeriod);
  const club = clubName.trim() || "Home Club";
  return {
    id: `g${Date.now().toString(36)}`,
    savedAt: new Date().toISOString(),
    label: `${club} vs. ${state.opponent.trim() || "Opponent"}`,
    opponent: state.opponent,
    clubName: club,
    home,
    opponentScore,
    players: state.players.map((player) => ({ ...player })),
    stats: PERIODS.reduce<BbStats>((acc, id) => {
      acc[id] = { ...state.stats[id] };
      return acc;
    }, emptyStats()),
    opponentByPeriod: { ...state.opponentByPeriod },
  };
}

function storageOf(storage: Pick<Storage, "getItem" | "setItem"> | null): Pick<Storage, "getItem" | "setItem"> | null {
  if (storage) return storage;
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadState(storage?: Pick<Storage, "getItem"> | null): BbState {
  const store = storage === undefined ? storageOf(null) : storage;
  if (!store) return freshState();
  try {
    const raw = store.getItem(BB_STORAGE_KEY);
    if (!raw) return freshState();
    const state = sanitizeState(JSON.parse(raw));
    if (state.players.length === 0 && state.history.length === 0 && !sheetHasActivity(state)) {
      return { ...state, players: DEFAULT_BB_PLAYERS.map((player) => ({ ...player })) };
    }
    return state;
  } catch {
    return freshState();
  }
}

export function saveState(state: BbState, storage?: Pick<Storage, "setItem"> | null): void {
  const store = storage === undefined ? storageOf(null) : storage;
  if (!store) return;
  try {
    store.setItem(BB_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // the sheet still lives in memory
  }
}

export function loadGames(storage?: Pick<Storage, "getItem"> | null): BbGame[] {
  const store = storage === undefined ? storageOf(null) : storage;
  if (!store) return [];
  try {
    const raw = store.getItem(BB_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === "object" && typeof (item as BbGame).label === "string")
      .slice(-20) as BbGame[];
  } catch {
    return [];
  }
}

export function saveGames(games: BbGame[], storage?: Pick<Storage, "setItem"> | null): void {
  const store = storage === undefined ? storageOf(null) : storage;
  if (!store) return;
  try {
    store.setItem(BB_GAMES_KEY, JSON.stringify(games.slice(-20)));
  } catch {
    // history is optional
  }
}

export function loadSport(storage?: Pick<Storage, "getItem"> | null): Sport {
  const store = storage === undefined ? storageOf(null) : storage;
  if (!store) return "volleyball";
  try {
    return store.getItem(SPORT_KEY) === "basketball" ? "basketball" : "volleyball";
  } catch {
    return "volleyball";
  }
}

export function saveSport(sport: Sport, storage?: Pick<Storage, "setItem"> | null): void {
  const store = storage === undefined ? storageOf(null) : storage;
  if (!store) return;
  try {
    store.setItem(SPORT_KEY, sport);
  } catch {
    // the in-memory sport still switches
  }
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(state: BbState, clubName: string): string {
  const club = clubName.trim() || "Home Club";
  const header = "Player,#,Pos,Status,PTS,REB,AST,2PT,3PT,FT,FG%,STL,BLK,TO";
  const rows = state.players.map((player) => {
    const line = lineFor(state.stats, player.id, "game");
    const status = player.onCourt ? "On Court" : "Bench";
    return [
      csvCell(player.name),
      player.number,
      csvCell(player.position),
      status,
      String(points(line)),
      String(line.reb),
      String(line.ast),
      formatMadeAttempts(line.fg2m, line.fg2x),
      formatMadeAttempts(line.fg3m, line.fg3x),
      formatMadeAttempts(line.ftm, line.ftx),
      formatPct(fgMade(line), fgAttempts(line)),
      String(line.stl),
      String(line.blk),
      String(line.to),
    ].join(",");
  });
  const totals = teamLine(state.stats, state.players, "game");
  rows.push(
    [
      "TEAM TOTAL",
      "",
      "",
      "",
      String(points(totals)),
      String(totals.reb),
      String(totals.ast),
      formatMadeAttempts(totals.fg2m, totals.fg2x),
      formatMadeAttempts(totals.fg3m, totals.fg3x),
      formatMadeAttempts(totals.ftm, totals.ftx),
      formatPct(fgMade(totals), fgAttempts(totals)),
      String(totals.stl),
      String(totals.blk),
      String(totals.to),
    ].join(",")
  );
  const summary = [
    "SUMMARY",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    `FG% ${formatPct(fgMade(totals), fgAttempts(totals))}`,
    `3P% ${formatPct(totals.fg3m, totals.fg3m + totals.fg3x)}`,
    `FT% ${formatPct(totals.ftm, totals.ftm + totals.ftx)}`,
    "",
  ].join(",");
  return `# ${club} vs. ${state.opponent.trim() || "Opponent"}\n# Home ${homePoints(state.stats, state.players)} Opponent ${opponentTotal(state.opponentByPeriod)}\n${header}\n${rows.join("\n")}\n${summary}`;
}

export function toJson(state: BbState, clubName: string): string {
  return JSON.stringify(
    {
      sport: "basketball",
      clubName: clubName.trim() || "Home Club",
      ...state,
    },
    null,
    2
  );
}

export function fromJson(text: string): { state: BbState } | { error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "That JSON file could not be read." };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { error: "That file is not a basketball sheet." };
  const rec = data as Record<string, unknown>;
  if (rec.sport && rec.sport !== "basketball") return { error: "That file is not a basketball sheet." };
  if (!rec.players && !rec.stats) return { error: "That file has no basketball sheet." };
  return { state: sanitizeState(data) };
}

export function statLabel(stat: BbStat): string {
  return [...PRIMARY_STATS, ...SECONDARY_STATS].find((item) => item.key === stat)?.label ?? stat;
}

/** Assist → made basket pairs. Opponent score taps are not player stats, so they do not break a pair. */
export function assistConnections(history: BbEvent[], view: PeriodView): ConnectionCount[] {
  const plays = history
    .filter((event): event is BbStatEvent => event.kind === "stat")
    .map((event) => ({ scope: event.period, playerId: event.playerId, stat: event.stat }));
  return deriveSequentialConnections(plays, "ast", ["fg2m", "fg3m"], view === "game" ? null : view);
}
