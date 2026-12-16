export type ImportSetId = "set1" | "set2" | "set3" | "set4" | "set5";

export interface ImportRosterPlayer {
  id: string;
  number: string;
  name: string;
}

export interface ImportedLine {
  kills: number;
  errors: number;
  inPlay: number;
  assists: number;
  digs: number;
  blocks: number;
  blockAssists: number;
  blockErrors: number;
  sr: number;
  sr3: number;
  sr2: number;
  sr1: number;
  sre: number;
  aces: number;
  serveInPlay: number;
  serveErrors: number;
}

export interface ImportIssue {
  row: number;
  message: string;
}

export interface ImportPlan {
  bySet: Partial<Record<ImportSetId, Record<string, ImportedLine>>>;
  sets: ImportSetId[];
  matched: { setId: ImportSetId; playerId: string; number: string; name: string }[];
  issues: ImportIssue[];
  totals: { kills: number; errors: number; blocks: number; blockAssists: number; blockErrors: number; aces: number };
}

const EMPTY: ImportedLine = {
  kills: 0,
  errors: 0,
  inPlay: 0,
  assists: 0,
  digs: 0,
  blocks: 0,
  blockAssists: 0,
  blockErrors: 0,
  sr: 0,
  sr3: 0,
  sr2: 0,
  sr1: 0,
  sre: 0,
  aces: 0,
  serveInPlay: 0,
  serveErrors: 0,
};

const COUNT_FIELDS = [
  "kills",
  "errors",
  "inPlay",
  "assists",
  "digs",
  "blocks",
  "blockAssists",
  "blockErrors",
  "sr",
  "sr3",
  "sr2",
  "sr1",
  "sre",
  "aces",
  "serveInPlay",
  "serveErrors",
] as const;

type CountField = (typeof COUNT_FIELDS)[number];

const HEADER_FIELDS: { field: CountField | "number" | "name" | "ta"; names: string[] }[] = [
  { field: "number", names: ["#", "number", "no", "jersey", "num"] },
  { field: "name", names: ["player", "name"] },
  { field: "kills", names: ["k", "kills"] },
  { field: "errors", names: ["e", "errors", "attack errors", "atk err"] },
  { field: "inPlay", names: ["in-play", "in play", "inplay"] },
  { field: "ta", names: ["ta", "total attempts"] },
  { field: "assists", names: ["ast", "assists", "assist"] },
  { field: "digs", names: ["dig", "digs"] },
  { field: "blocks", names: ["blk", "blocks", "block"] },
  { field: "blockAssists", names: ["ba", "block assists", "block assist"] },
  { field: "blockErrors", names: ["be", "block errors", "block error"] },
  { field: "sr3", names: ["sr3"] },
  { field: "sr2", names: ["sr2"] },
  { field: "sr1", names: ["sr1"] },
  { field: "sre", names: ["sre", "sr errors", "sr error"] },
  { field: "sr", names: ["sr"] },
  { field: "serveInPlay", names: ["serve in", "serve in-play", "srv in"] },
  { field: "aces", names: ["ace", "aces"] },
  { field: "serveErrors", names: ["se", "serve errors", "serve error"] },
];

function emptyLine(): ImportedLine {
  return { ...EMPTY };
}

function addLines(a: ImportedLine, b: ImportedLine): ImportedLine {
  const next = emptyLine();
  for (const field of COUNT_FIELDS) next[field] = a[field] + b[field];
  return next;
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((part) => part.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += ch;
  }
  row.push(cell);
  if (row.some((part) => part.trim() !== "")) rows.push(row);
  return rows;
}

function normHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function normName(value: string): string {
  return value
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function setIdFromLabel(value: string): ImportSetId | null {
  const text = value.trim().toLowerCase().replace(/\s+/g, " ");
  const match = text.match(/^(?:set\s*([1-5])|s-([1-5]))$/);
  if (!match) return null;
  return `set${match[1] || match[2]}` as ImportSetId;
}

function isHeaderRow(row: string[]): boolean {
  const cells = row.map(normHeader);
  const hasPlayer = cells.includes("player") || cells.includes("name");
  const hasKills = cells.includes("k") || cells.includes("kills");
  return hasPlayer && hasKills;
}

function isTeamTotal(row: string[], nameIndex: number): boolean {
  const candidates = [row[0] ?? "", nameIndex >= 0 ? row[nameIndex] ?? "" : ""];
  return candidates.some((value) => {
    const text = value.trim().toLowerCase();
    return text === "team total" || text === "total" || text.startsWith("team total");
  });
}

function headerMap(row: string[]): Record<string, number> {
  const cells = row.map(normHeader);
  const map: Record<string, number> = {};
  for (const spec of HEADER_FIELDS) {
    for (const name of spec.names) {
      const index = cells.indexOf(name);
      if (index >= 0) {
        map[spec.field] = index;
        break;
      }
    }
  }
  return map;
}

function parseCount(raw: string | undefined): number | null {
  if (raw == null) return 0;
  const text = raw.trim();
  if (!text || text === "-" || text === "\u2014") return 0;
  const value = Number(text.replace(/,/g, "").replace(/%$/, ""));
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
}

function matchRosterPlayer(
  number: string,
  name: string,
  players: ImportRosterPlayer[]
): ImportRosterPlayer | null {
  const jersey = number.trim().replace(/^#/, "");
  if (jersey) {
    const byNumber = players.find((player) => player.number.trim() === jersey);
    if (byNumber) return byNumber;
  }
  const wanted = normName(name);
  if (!wanted) return null;
  const exact = players.find((player) => normName(player.name) === wanted);
  if (exact) return exact;
  const partial = players.filter((player) => {
    const bits = normName(player.name).split(" ").filter(Boolean);
    return bits.includes(wanted);
  });
  return partial.length === 1 ? partial[0] : null;
}

function blankRest(row: string[]): boolean {
  return row.slice(1).every((cell) => cell.trim() === "");
}

function rowsFromJson(value: unknown): { label: string; rows: string[][] }[] | null {
  if (Array.isArray(value)) {
    return [{ label: "", rows: objectsToRows(value) }];
  }
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (Array.isArray(record.rows)) return [{ label: "", rows: objectsToRows(record.rows) }];
  const sections = record.sets && typeof record.sets === "object" ? record.sets : record;
  const groups: { label: string; rows: string[][] }[] = [];
  for (const [key, entry] of Object.entries(sections as Record<string, unknown>)) {
    if (!Array.isArray(entry)) continue;
    groups.push({ label: key, rows: objectsToRows(entry) });
  }
  return groups.length > 0 ? groups : null;
}

function objectsToRows(entries: unknown[]): string[][] {
  const objects = entries.filter((entry) => entry && typeof entry === "object") as Record<string, unknown>[];
  if (objects.length === 0) return [];
  const headers: string[] = [];
  for (const object of objects) {
    for (const key of Object.keys(object)) {
      if (!headers.includes(key)) headers.push(key);
    }
  }
  const rows = [headers];
  for (const object of objects) {
    rows.push(headers.map((key) => (object[key] == null ? "" : String(object[key]))));
  }
  return rows;
}

export function parseStatImport(
  text: string,
  players: ImportRosterPlayer[],
  fallbackSet: ImportSetId
): ImportPlan {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const groups = rowsFromJson(JSON.parse(trimmed));
      if (!groups) {
        return emptyPlan([
          { row: 1, message: "Couldn't read this JSON as a stat sheet." },
        ]);
      }
      return parseGroups(groups, players, fallbackSet);
    } catch {
      return emptyPlan([{ row: 1, message: "Couldn't parse the JSON file." }]);
    }
  }
  return parseGroups([{ label: "", rows: parseCsvRows(text) }], players, fallbackSet);
}

function emptyPlan(issues: ImportIssue[]): ImportPlan {
  return {
    bySet: {},
    sets: [],
    matched: [],
    issues,
    totals: { kills: 0, errors: 0, blocks: 0, blockAssists: 0, blockErrors: 0, aces: 0 },
  };
}

function parseGroups(
  groups: { label: string; rows: string[][] }[],
  players: ImportRosterPlayer[],
  fallbackSet: ImportSetId
): ImportPlan {
  const bySet: Partial<Record<ImportSetId, Record<string, ImportedLine>>> = {};
  const matched: ImportPlan["matched"] = [];
  const issues: ImportIssue[] = [];
  let sawSection = false;
  let rowNumber = 0;

  for (const group of groups) {
    let currentSet = setIdFromLabel(group.label);
    if (currentSet) sawSection = true;
    let columns: Record<string, number> | null = null;
    for (const row of group.rows) {
      rowNumber += 1;
      const first = (row[0] ?? "").trim();
      if (first.startsWith("#") && blankRest(row)) continue;
      const marker = setIdFromLabel(first);
      if (marker && blankRest(row)) {
        currentSet = marker;
        sawSection = true;
        columns = null;
        continue;
      }
      if (isHeaderRow(row)) {
        columns = headerMap(row);
        continue;
      }
      if (!columns) continue;
      const nameIndex = columns.name ?? -1;
      if (isTeamTotal(row, nameIndex)) continue;
      const number = columns.number != null ? row[columns.number] ?? "" : "";
      const name = nameIndex >= 0 ? row[nameIndex] ?? "" : "";
      if (!number.trim() && !name.trim()) {
        issues.push({ row: rowNumber, message: "Skipped a row with no jersey or player name." });
        continue;
      }
      const player = matchRosterPlayer(number, name, players);
      if (!player) {
        const who = [number.trim() && `#${number.trim().replace(/^#/, "")}`, name.trim()]
          .filter(Boolean)
          .join(" ");
        issues.push({ row: rowNumber, message: `No roster match for ${who}.` });
        continue;
      }
      const setId = currentSet ?? fallbackSet;
      const line = emptyLine();
      let badCell = false;
      for (const field of COUNT_FIELDS) {
        const index = columns[field];
        if (index == null || field === "inPlay") continue;
        const parsed = parseCount(row[index]);
        if (parsed == null) {
          badCell = true;
          continue;
        }
        line[field] = parsed;
      }
      if (columns.inPlay != null) {
        const parsed = parseCount(row[columns.inPlay]);
        if (parsed == null) badCell = true;
        else line.inPlay = parsed;
      } else if (columns.ta != null) {
        const ta = parseCount(row[columns.ta]);
        if (ta == null) badCell = true;
        else line.inPlay = Math.max(0, ta - line.kills - line.errors);
      }
      if (badCell) {
        issues.push({
          row: rowNumber,
          message: `Some counts for ${player.name} were not numbers and were left at 0.`,
        });
      }
      const setMap = bySet[setId] ?? {};
      if (setMap[player.id]) {
        issues.push({
          row: rowNumber,
          message: `Combined another row for #${player.number} ${player.name}.`,
        });
        setMap[player.id] = addLines(setMap[player.id], line);
      } else {
        setMap[player.id] = line;
        matched.push({
          setId,
          playerId: player.id,
          number: player.number,
          name: player.name,
        });
      }
      bySet[setId] = setMap;
    }
  }

  if (!sawSection && matched.length === 0 && issues.length === 0) {
    issues.push({ row: 1, message: "No stat rows found." });
  }
  const sets = (Object.keys(bySet) as ImportSetId[]).sort();
  const totals = { kills: 0, errors: 0, blocks: 0, blockAssists: 0, blockErrors: 0, aces: 0 };
  for (const setId of sets) {
    for (const line of Object.values(bySet[setId] ?? {})) {
      totals.kills += line.kills;
      totals.errors += line.errors;
      totals.blocks += line.blocks;
      totals.blockAssists += line.blockAssists;
      totals.blockErrors += line.blockErrors;
      totals.aces += line.aces;
    }
  }
  return { bySet, sets, matched, issues, totals };
}
