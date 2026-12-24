import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Button,
  CodeBlock,
  ConnectionsList,
  Input,
  Metrics,
  Page,
  Rows,
  Section,
  Table,
  Text,
  useGrokTheme,
  type TableCell,
} from "./ui";
import { createRecordingContext, decodeRecording } from "./decodeAudio";
import { parseStatImport, type ImportPlan, type ImportSetId, type ImportedLine } from "./importStats";
import { countSwears, withoutSwears } from "./swears";
import {
  DEFAULT_CLUB,
  loadClub,
  loadMatchHistory,
  matchLabelFor,
  saveClub,
  saveMatchHistory,
  subOutChoice,
  type ClubProfile,
  type HistoryNote,
} from "./clubProfile";
import { describeImport, readMatchFile } from "./matchArchive";
import { ClubBadge, SettingsScreen } from "./SettingsScreen";
import { BasketballSheet } from "./BasketballSheet";
import { loadSport, saveSport, type Sport } from "./basketball";
import { PlayerIdentity, rosterColorIndex } from "./jersey";
import {
  STANDARD_POSITION_CODES,
  isStandardPositionCode,
  normalizePositionCode,
} from "./positionCode";
import {
  bringLiberoIn,
  cyclePlayerPosition,
  designateLibero,
  liberoTargetId,
  moveCourtStatus,
  positionOf,
  removePlayerFromRotation,
  replaceInRotation,
  restoreStartingLineup,
  rotateOnce,
  sanitizeRotation,
  sanitizeStartingRotations,
  servingPlayerId,
  startingSixPlayers,
  syncStartingSix,
  takeLiberoOut,
  type RotationState,
} from "./rotation";
import { opponentFromLabel, pdfFilename, saveStatPdf, type PdfTable } from "./savePdf";
import { resolveActiveMic, type MicKind, type ResolvedMic } from "./micDevice";
import {
  compactPlayerLabel,
  deriveSequentialConnections,
  formatConnectionLine,
  type ConnectionCount,
} from "./connections";
import {
  dualWinProbabilityLabel,
  matchWinProbability,
  opponentWinProbability,
  setTargetFor,
  setWinProbability,
} from "./winProbability";

const STORAGE_KEY = "av-impact-stats-v1";
const IMPORT_BACKUP_KEY = "av-impact-stats-v1-backup";

function loadSaved(): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const SAVED = loadSaved();

type StatKey =
  | "kills"
  | "errors"
  | "inPlay"
  | "assists"
  | "digs"
  | "blocks"
  | "blockAssists"
  | "blockErrors"
  | "sr"
  | "sr3"
  | "sr2"
  | "sr1"
  | "sre"
  | "aces"
  | "serveInPlay"
  | "serveErrors";
type SetView = "set1" | "set2" | "set3" | "set4" | "set5" | "match";
type SetId = "set1" | "set2" | "set3" | "set4" | "set5";
type StatMenuKind = "attack" | "defense" | "receive" | "serve";

interface Player {
  id: string;
  number: string;
  name: string;
  onCourt: boolean;
  positionCode?: string;
}

interface StatLine {
  kills: number;
  errors: number;
  inPlay: number;
  assists: number;
  digs: number;
  blocks: number;
  blockAssists: number;
  blockErrors: number;
  /** Unrated receives saved before pass ratings. Kept, but not scored. */
  sr: number;
  sr3: number;
  sr2: number;
  sr1: number;
  sre: number;
  aces: number;
  serveInPlay: number;
  serveErrors: number;
}

interface HistoryEntry {
  setId: SetId;
  playerId: string;
  stat: StatKey;
  playerLabel: string;
  swears?: number;
}

type StatsBySet = Record<SetId, Record<string, StatLine>>;

const MAX_ON_COURT = 6;
const SET_IDS: SetId[] = ["set1", "set2", "set3", "set4", "set5"];

const SET_COLORS: Record<SetView, string> = {
  set1: "#2563EB",
  set2: "#16A34A",
  set3: "#EA580C",
  set4: "#9333EA",
  set5: "#DC2626",
  match: "#334155",
};

const SET_LABELS: Record<SetView, string> = {
  set1: "Set 1",
  set2: "Set 2",
  set3: "Set 3",
  set4: "Set 4",
  set5: "Set 5",
  match: "Match",
};

const STAT_LABELS: Record<StatKey, string> = {
  kills: "Kill",
  errors: "Atk Err",
  inPlay: "In-Play",
  assists: "Assist",
  digs: "Dig",
  blocks: "Block",
  blockAssists: "BA",
  blockErrors: "BE",
  sr: "SR",
  sr3: "SR3",
  sr2: "SR2",
  sr1: "SR1",
  sre: "SRE",
  aces: "Ace",
  serveInPlay: "Srv In",
  serveErrors: "Srv Err",
};

const EMPTY_LINE: StatLine = {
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

const STAT_KEYS: StatKey[] = Object.keys(EMPTY_LINE) as StatKey[];

const STAT_MENUS: Record<
  StatMenuKind,
  { label: string; acronym: string; options: { key: StatKey; label: string }[] }
> = {
  attack: {
    label: "Attack",
    acronym: "ATK",
    options: [
      { key: "kills", label: "Kill" },
      { key: "inPlay", label: "In-Play" },
      { key: "assists", label: "Assist" },
      { key: "errors", label: "Error" },
    ],
  },
  defense: {
    label: "Defense / Net",
    acronym: "DEF",
    options: [
      { key: "digs", label: "Dig" },
      { key: "blocks", label: "+1 Block" },
      { key: "blockAssists", label: "+0.5 Block Assist" },
      { key: "blockErrors", label: "−1 Block Error" },
    ],
  },
  receive: {
    label: "Serve Receive",
    acronym: "SR",
    options: [
      { key: "sr3", label: "3 – Perfect (setter has all options)" },
      { key: "sr2", label: "2 – Good (setter has limited options)" },
      { key: "sr1", label: "1 – Poor (only a high ball)" },
      { key: "sre", label: "SRE – Receive Error" },
    ],
  },
  serve: {
    label: "Serving",
    acronym: "SRV",
    options: [
      { key: "serveInPlay", label: "Serve In" },
      { key: "aces", label: "Ace" },
      { key: "serveErrors", label: "Serve Error" },
    ],
  },
};

function categorySummary(kind: StatMenuKind, line: StatLine): string {
  if (kind === "attack") {
    return `K ${line.kills} · E ${line.errors} · IP ${line.inPlay} · A ${line.assists}`;
  }
  if (kind === "defense") {
    return `D ${line.digs} · Blk ${formatBlockDelta(line)}`;
  }
  if (kind === "receive") {
    return `Pass ${formatPassRating(line)} · SRE ${line.sre}`;
  }
  return `In ${line.serveInPlay} · Ace ${line.aces} · SE ${line.serveErrors}`;
}

function categoryShortSummary(kind: StatMenuKind, line: StatLine): string {
  if (kind === "attack") return `K${line.kills}`;
  if (kind === "defense") return `D${line.digs}`;
  if (kind === "receive") return formatPassRating(line);
  return `A${line.aces}`;
}

function statOptionTone(key: StatKey): "positive" | "error" | "neutral" {
  if (key === "kills" || key === "aces" || key === "digs" || key === "blocks" || key === "blockAssists" || key === "sr3") {
    return "positive";
  }
  if (key === "errors" || key === "sre" || key === "serveErrors" || key === "blockErrors") {
    return "error";
  }
  return "neutral";
}

function sanitizeLine(raw: unknown): StatLine {
  const line: StatLine = { ...EMPTY_LINE };
  if (!raw || typeof raw !== "object") return line;
  const rec = raw as Record<string, unknown>;
  for (const key of STAT_KEYS) {
    const v = rec[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) line[key] = v;
  }
  return line;
}

function sanitizeHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return (raw as HistoryEntry[]).filter(
    (e: HistoryEntry) =>
      e &&
      typeof e === "object" &&
      SET_IDS.includes(e.setId) &&
      typeof e.playerId === "string" &&
      STAT_KEYS.includes(e.stat)
  );
}

const LEGACY_DEFAULT_P1_NAME = "Mikaela Rae Garcia";
const DEFAULT_P1_NAME = "Rae Garcia";

const DEFAULT_PLAYERS: Player[] = [
  { id: "p1", number: "1", name: DEFAULT_P1_NAME, onCourt: true },
  { id: "p2", number: "2", name: "Sa’mya Ritchie", onCourt: true },
  { id: "p3", number: "3", name: "Khloe Holeman", onCourt: true },
  { id: "p4", number: "4", name: "Bailey Lewis", onCourt: true },
  { id: "p5", number: "5", name: "Brenna McBryde", onCourt: true },
  { id: "p6", number: "6", name: "Aubrey Haubruge", onCourt: true },
  { id: "p8", number: "8", name: "Leila Parkhurst", onCourt: false },
  { id: "p10", number: "10", name: "Carine Chikwelu", onCourt: false },
  { id: "p21", number: "21", name: "Madison Rothgery", onCourt: false },
  { id: "p22", number: "22", name: "Kaci Burton", onCourt: false },
  { id: "p77", number: "77", name: "Natalia Serrano", onCourt: false },
];

type SetScore = { home: number; away: number };
type ScoresBySet = Record<SetId, SetScore>;

const EMPTY_SET_SCORE: SetScore = { home: 0, away: 0 };

function createEmptyScores(): ScoresBySet {
  return {
    set1: { ...EMPTY_SET_SCORE },
    set2: { ...EMPTY_SET_SCORE },
    set3: { ...EMPTY_SET_SCORE },
    set4: { ...EMPTY_SET_SCORE },
    set5: { ...EMPTY_SET_SCORE },
  };
}

function sanitizeScoreNumber(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) return Math.floor(raw);
  return 0;
}

function sanitizeScores(raw: unknown): ScoresBySet {
  const next = createEmptyScores();
  if (!raw || typeof raw !== "object") return next;
  const rec = raw as Record<string, unknown>;
  for (const sid of SET_IDS) {
    const value = rec[sid];
    if (!value || typeof value !== "object") continue;
    const setScore = value as Record<string, unknown>;
    next[sid] = {
      home: sanitizeScoreNumber(setScore.home),
      away: sanitizeScoreNumber(setScore.away),
    };
  }
  return next;
}

function bumpSetScore(
  scores: ScoresBySet,
  setId: SetId,
  side: "home" | "away",
  delta: number
): ScoresBySet {
  const current = scores[setId] ?? EMPTY_SET_SCORE;
  const nextValue = Math.max(0, current[side] + delta);
  if (nextValue === current[side]) return scores;
  return {
    ...scores,
    [setId]: { ...current, [side]: nextValue },
  };
}

function setsWon(scores: ScoresBySet): SetScore {
  const won = { home: 0, away: 0 };
  for (const sid of SET_IDS) {
    const setScore = scores[sid] ?? EMPTY_SET_SCORE;
    if (setScore.home <= 0 && setScore.away <= 0) continue;
    if (setScore.home > setScore.away) won.home += 1;
    else if (setScore.away > setScore.home) won.away += 1;
  }
  return won;
}

function hasRecordedScore(scores: ScoresBySet): boolean {
  return SET_IDS.some((sid) => {
    const setScore = scores[sid];
    return Boolean(setScore && (setScore.home > 0 || setScore.away > 0));
  });
}

function formatMatchScoreLine(scores: ScoresBySet): string {
  const won = setsWon(scores);
  const parts = [`Sets ${won.home}\u2013${won.away}`];
  for (const sid of SET_IDS) {
    const setScore = scores[sid] ?? EMPTY_SET_SCORE;
    if (setScore.home <= 0 && setScore.away <= 0) continue;
    parts.push(`${SET_LABELS[sid]} ${setScore.home}\u2013${setScore.away}`);
  }
  return parts.join(" \u00b7 ");
}

function resetSheet(
  stats: StatsBySet,
  history: HistoryEntry[],
  view: SetView,
  scores: ScoresBySet = createEmptyScores()
): { stats: StatsBySet; history: HistoryEntry[]; swearCount: 0; scores: ScoresBySet } {
  const currentScores = sanitizeScores(scores);
  if (view === "match") {
    return { stats: createEmptyStats(), history: [], swearCount: 0, scores: createEmptyScores() };
  }
  return {
    stats: { ...stats, [view]: {} },
    history: history.filter((entry) => entry.setId !== view),
    swearCount: 0,
    scores: { ...currentScores, [view]: { home: 0, away: 0 } },
  };
}

function createEmptyStats(): StatsBySet {
  return {
    set1: {},
    set2: {},
    set3: {},
    set4: {},
    set5: {},
  };
}

function getLine(map: Record<string, StatLine>, playerId: string): StatLine {
  return map[playerId] ?? EMPTY_LINE;
}

function sumLines(lines: StatLine[]): StatLine {
  return lines.reduce<StatLine>(
    (acc: StatLine, cur: StatLine) => ({
      kills: acc.kills + cur.kills,
      errors: acc.errors + cur.errors,
      inPlay: acc.inPlay + cur.inPlay,
      assists: acc.assists + cur.assists,
      digs: acc.digs + cur.digs,
      blocks: acc.blocks + cur.blocks,
      blockAssists: acc.blockAssists + cur.blockAssists,
      blockErrors: acc.blockErrors + cur.blockErrors,
      sr: acc.sr + cur.sr,
      sr3: acc.sr3 + cur.sr3,
      sr2: acc.sr2 + cur.sr2,
      sr1: acc.sr1 + cur.sr1,
      sre: acc.sre + cur.sre,
      aces: acc.aces + cur.aces,
      serveInPlay: acc.serveInPlay + cur.serveInPlay,
      serveErrors: acc.serveErrors + cur.serveErrors,
    }),
    EMPTY_LINE
  );
}

function totalAttempts(line: StatLine): number {
  return line.kills + line.errors + line.inPlay;
}

function formatHitPct(kills: number, errors: number, attempts: number): string {
  if (attempts === 0) return ".000";
  const pct = (kills - errors) / attempts;
  const sign = pct < 0 ? "-" : "";
  const abs = Math.abs(pct);
  if (abs >= 1) return `${sign}${abs.toFixed(3)}`;
  return `${sign}${abs.toFixed(3).slice(1)}`;
}

function receiveAttempts(line: StatLine): number {
  return line.sr3 + line.sr2 + line.sr1 + line.sre;
}

function receivePoints(line: StatLine): number {
  return line.sr3 * 3 + line.sr2 * 2 + line.sr1;
}

function formatPassRating(line: StatLine): string {
  const attempts = receiveAttempts(line);
  if (attempts === 0) return "-";
  return (receivePoints(line) / attempts).toFixed(2);
}

function blockPoints(line: StatLine): number {
  return line.blocks + line.blockAssists / 2;
}

function blockDelta(line: StatLine): number {
  return blockPoints(line) - line.blockErrors;
}

function formatHalf(value: number): string {
  const halves = Math.round(Math.abs(value) * 2);
  const whole = Math.floor(halves / 2);
  if (halves % 2 === 0) return String(whole);
  return `${whole}.5`;
}

function formatBlockTotal(line: StatLine): string {
  return formatHalf(blockPoints(line));
}

function formatBlockDelta(line: StatLine): string {
  const delta = blockDelta(line);
  if (delta === 0) return "0";
  const text = formatHalf(delta);
  return delta > 0 ? `+${text}` : `\u2212${text}`;
}

function formatServePct(aces: number, serveInPlay: number, serveErrors: number): string {
  const total = aces + serveInPlay + serveErrors;
  if (total === 0) return "—";
  return `${Math.round(((aces + serveInPlay) / total) * 100)}%`;
}

function hitPctTone(
  kills: number,
  errors: number,
  attempts: number
): "success" | "danger" | undefined {
  if (attempts < 3) return undefined;
  const pct = (kills - errors) / attempts;
  if (pct >= 0.25) return "success";
  if (pct < 0) return "danger";
  return undefined;
}

function playerTag(p: Player): string {
  return p.number ? `#${p.number} ${p.name}` : p.name;
}

function PositionCodeField({
  playerId,
  value,
  onChange,
}: {
  playerId: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const custom = value !== "" && !isStandardPositionCode(value);
  return (
    <label className="field av-pos-code-field">
      <span>Position</span>
      <select
        aria-label={`Position code for ${playerId}`}
        value={custom ? "CUSTOM" : value}
        onChange={(event) => {
          const next = event.target.value;
          if (next === "CUSTOM") {
            onChange(value && !isStandardPositionCode(value) ? value : "X");
            return;
          }
          onChange(next);
        }}
      >
        <option value="">—</option>
        {STANDARD_POSITION_CODES.map((code) => (
          <option key={code} value={code}>
            {code}
          </option>
        ))}
        <option value="CUSTOM">Custom</option>
      </select>
      {custom ? (
        <input
          aria-label={`Custom position code for ${playerId}`}
          value={value}
          maxLength={6}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
      {value ? <span className="av-pos-code">{value}</span> : null}
    </label>
  );
}

function formatOnCourtName(name: string): string {
  const trimmed = name.trim();
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return trimmed;
  const first = parts[0];
  const last = parts[parts.length - 1];
  return `${first} ${last[0].toUpperCase()}.`;
}

function migrateSavedPlayers(raw: unknown): Player[] {
  if (!Array.isArray(raw)) return DEFAULT_PLAYERS;
  return raw.map((item) => {
    if (!item || typeof item !== "object") return item as Player;
    const player = item as Player;
    const isPlayerOne = player.id === "p1" || String(player.number ?? "") === "1";
    const positionCode = normalizePositionCode(player.positionCode);
    const named =
      isPlayerOne && player.name === LEGACY_DEFAULT_P1_NAME
        ? { ...player, name: DEFAULT_P1_NAME }
        : player;
    return { ...named, positionCode };
  });
}

const PLAYER_COLORS: string[] = [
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

const DEFAULT_ORDER: string[] = DEFAULT_PLAYERS.map((p: Player) => p.id);

function colorFor(playerId: string): string {
  const idx = DEFAULT_ORDER.indexOf(playerId);
  if (idx >= 0) return PLAYER_COLORS[idx % PLAYER_COLORS.length];
  let hash = 0;
  for (let i = 0; i < playerId.length; i++) {
    hash = (hash * 31 + playerId.charCodeAt(i)) >>> 0;
  }
  return PLAYER_COLORS[hash % PLAYER_COLORS.length];
}

interface VoiceAlt {
  transcript: string;
}
interface VoiceResult {
  isFinal: boolean;
  length: number;
  [index: number]: VoiceAlt;
}
interface VoiceEvent {
  resultIndex: number;
  results: { length: number; [index: number]: VoiceResult };
}
interface VoiceErrorEvent {
  error: string;
  message?: string;
}
interface PermissionsLike {
  query: (d: { name: string }) => Promise<{ state: string }>;
}
interface VoiceRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: VoiceEvent) => void) | null;
  onerror: ((e: VoiceErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
interface VoiceWindow {
  SpeechRecognition?: new () => VoiceRecognition;
  webkitSpeechRecognition?: new () => VoiceRecognition;
}
interface VoiceHit {
  player: Player;
  key: StatKey;
  spoken: string;
}

const VOICE_LABELS: Record<StatKey, string> = {
  kills: "Kill",
  errors: "Attack Error",
  inPlay: "Attack In-Play",
  assists: "Assist",
  digs: "Dig",
  blocks: "Block +1",
  blockAssists: "Block Assist",
  blockErrors: "Block −1",
  sr: "Receive",
  sr3: "Receive 3",
  sr2: "Receive 2",
  sr1: "Receive 1",
  sre: "Receive 0",
  aces: "Ace",
  serveInPlay: "Serve In-Play",
  serveErrors: "Serve Error",
};

const VOICE_NICKNAMES: Record<string, string[]> = {
  p1: ["mikey", "mikaela", "rae", "ray", "kaela"],
  p2: ["samya", "somya"],
  p3: [
    "chloe",
    "khloe",
    "cloe",
    "kloe",
    "chloey",
    "cloey",
    "khloey",
    "kloey",
    "chloie",
    "khloie",
    "chlo",
  ],
  p5: ["brenna", "brena", "mcbride"],
  p8: ["layla", "leila"],
  p10: [
    "carine",
    "karine",
    "corinne",
    "corine",
    "karen",
    "karin",
    "caren",
    "carin",
    "caryn",
    "karyn",
    "carina",
    "karina",
  ],
  p21: ["maddie", "madison"],
  p22: ["casey", "kaci", "kc"],
  p77: ["natalie", "talia"],
};

// Shared speech-to-text spellings, matched from a player's normalized name token
// so custom roster ids still pick up the same aliases as p3 / p10.
const VOICE_PRONUNCIATION_GROUPS: string[][] = [VOICE_NICKNAMES.p3, VOICE_NICKNAMES.p10];

const VOICE_RESERVED_WORDS = new Set<string>([
  "serve",
  "receive",
  "received",
  "reception",
  "pass",
  "sr",
  "block",
  "blocks",
  "blk",
  "plus",
  "minus",
  "negative",
  "kill",
  "kills",
  "attack",
  "dig",
  "digs",
  "assist",
  "assists",
  "ace",
  "aces",
  "in",
  "play",
  "inplay",
  "number",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "eight",
  "ten",
  "zero",
  "won",
  "to",
  "too",
  "for",
  "s",
  "r",
  "e",
  "error",
]);

const VOICE_NUMBER_WORDS: Record<string, string> = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  eight: "8",
  ten: "10",
};

const VOICE_STAT_PHRASES: { words: string[]; key: StatKey }[] = (
  [
    ["serve receive error", "sre"],
    ["receive error", "sre"],
    ["s r e", "sre"],
    ["sre", "sre"],
    ["serve receive 3", "sr3"],
    ["serve receive 2", "sr2"],
    ["serve receive 1", "sr1"],
    ["receive 3", "sr3"],
    ["receive 2", "sr2"],
    ["receive 1", "sr1"],
    ["pass 3", "sr3"],
    ["pass 2", "sr2"],
    ["pass 1", "sr1"],
    ["s r 3", "sr3"],
    ["s r 2", "sr2"],
    ["s r 1", "sr1"],
    ["sr 3", "sr3"],
    ["sr 2", "sr2"],
    ["sr 1", "sr1"],
    ["reception 3", "sr3"],
    ["reception 2", "sr2"],
    ["reception 1", "sr1"],
    ["reception 0", "sre"],
    ["reception error", "sre"],
    ["serve receive 0", "sre"],
    ["serve received 3", "sr3"],
    ["serve received 2", "sr2"],
    ["serve received 1", "sr1"],
    ["serve received 0", "sre"],
    ["received 3", "sr3"],
    ["received 2", "sr2"],
    ["received 1", "sr1"],
    ["received 0", "sre"],
    ["received error", "sre"],
    ["receive 0", "sre"],
    ["pass 0", "sre"],
    ["s r 0", "sre"],
    ["sr 0", "sre"],
    ["block negative 1", "blockErrors"],
    ["blocks negative 1", "blockErrors"],
    ["blk negative 1", "blockErrors"],
    ["block minus 1", "blockErrors"],
    ["blocks minus 1", "blockErrors"],
    ["blk minus 1", "blockErrors"],
    ["block plus 1", "blocks"],
    ["blocks plus 1", "blocks"],
    ["blk plus 1", "blocks"],
    ["block point 5", "blockAssists"],
    ["blocks point 5", "blockAssists"],
    ["blk point 5", "blockAssists"],
    ["block 0 5", "blockAssists"],
    ["blocks 0 5", "blockAssists"],
    ["blk 0 5", "blockAssists"],
    ["block assist", "blockAssists"],
    ["blocks assist", "blockAssists"],
    ["blk assist", "blockAssists"],
    ["block assists", "blockAssists"],
    ["blocks assists", "blockAssists"],
    ["blk assists", "blockAssists"],
    ["blocked assist", "blockAssists"],
    ["blocked assists", "blockAssists"],
    ["block a sis", "blockAssists"],
    ["blocks a sis", "blockAssists"],
    ["blk a sis", "blockAssists"],
    ["blocked a sis", "blockAssists"],
    ["block a assist", "blockAssists"],
    ["assist block", "blockAssists"],
    ["assist blocks", "blockAssists"],
    ["assist blk", "blockAssists"],
    ["half block", "blockAssists"],
    ["half blocks", "blockAssists"],
    ["half blk", "blockAssists"],
    ["block half", "blockAssists"],
    ["blocks half", "blockAssists"],
    ["blk half", "blockAssists"],
    ["block error", "blockErrors"],
    ["blocks error", "blockErrors"],
    ["blk error", "blockErrors"],
    ["block 1", "blocks"],
    ["blocks 1", "blocks"],
    ["blk 1", "blocks"],
    ["block", "blocks"],
    ["blocks", "blocks"],
    ["blk", "blocks"],
    ["serve in play", "serveInPlay"],
    ["serve inplay", "serveInPlay"],
    ["serve in", "serveInPlay"],
    ["serve ace", "aces"],
    ["ace", "aces"],
    ["aces", "aces"],
    ["serve error", "serveErrors"],
    ["error serve", "serveErrors"],
    ["attack kill", "kills"],
    ["kill", "kills"],
    ["kills", "kills"],
    ["attack error", "errors"],
    ["attack in play", "inPlay"],
    ["attack inplay", "inPlay"],
    ["dig", "digs"],
    ["digs", "digs"],
    ["assist", "assists"],
  ] as [string, StatKey][]
)
  .map((p: [string, StatKey]) => ({ words: p[0].split(" "), key: p[1] }))
  .sort(
    (a: { words: string[] }, b: { words: string[] }) =>
      b.words.length - a.words.length
  );

// Whole-word stand-ins for "error", longer phrases first.
// "terror" is included: it is not a roster name, nickname, or category word.
const ERROR_ALIAS_PHRASES: string[][] = [
  ["air", "or"],
  ["uh", "ror"],
  ["airer"],
  ["eror"],
  ["errer"],
  ["ehrer"],
  ["arrow"],
  ["errors"],
  ["terror"],
  ["era"],
  ["err"],
  ["air"],
  ["er"],
];

function foldErrorAliases(words: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    const phrase = ERROR_ALIAS_PHRASES.find((alias) =>
      alias.every((word, j) => words[i + j] === word)
    );
    if (phrase) {
      out.push("error");
      i += phrase.length;
      continue;
    }
    out.push(words[i]);
    i += 1;
  }
  return out;
}

function foldDiacritics(raw: string): string {
  return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function voiceNameTokens(name: string): string[] {
  return foldDiacritics(name)
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w: string) => w.length > 0);
}

function pronunciationAliasesFor(token: string): string[] {
  const group = VOICE_PRONUNCIATION_GROUPS.find((aliases) => aliases.indexOf(token) !== -1);
  return group ?? [];
}

function isReservedVoiceAlias(token: string): boolean {
  if (VOICE_RESERVED_WORDS.has(token)) return true;
  return ERROR_ALIAS_PHRASES.some((phrase) => phrase.indexOf(token) !== -1);
}

function normalizeSpeech(raw: string): string[] {
  let t = foldDiacritics(raw)
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .replace(/\+\s*(?=\d)/g, " plus ")
    .replace(/(?:\u2212|\u2013|-)\s*(?=\d)/g, " minus ");
  t = t.replace(/[^a-z0-9]+/g, " ").trim();
  t = t
    .replace(/\btwenty one\b/g, "21")
    .replace(/\btwenty two\b/g, "22")
    .replace(/\bseventy seven\b/g, "77");
  return t
    .split(" ")
    .filter((w: string) => w.length > 0)
    .map((w: string) => VOICE_NUMBER_WORDS[w] ?? w);
}

function applyRatingHomophones(words: string[]): string[] {
  const out = words.slice();
  for (let i = 0; i < out.length; i++) {
    if (out[i] === "number" && out[i + 1] === "for") out[i + 1] = "4";
    const prev = out[i - 1];
    const prev2 = out[i - 2];
    const afterReceive =
      prev === "receive" ||
      prev === "reception" ||
      prev === "pass" ||
      prev === "sr" ||
      (prev === "receive" && prev2 === "serve") ||
      (prev === "r" && prev2 === "s");
    const afterBlockNumber =
      prev === "block" ||
      prev === "blk" ||
      prev === "blocks" ||
      prev === "plus" ||
      prev === "minus" ||
      prev === "negative";
    if (out[i] === "won" && (afterReceive || afterBlockNumber)) out[i] = "1";
    if ((out[i] === "to" || out[i] === "too") && afterReceive) out[i] = "2";
    if (out[i] === "zero" && afterReceive) out[i] = "0";
  }
  return out;
}

function voiceWords(text: string): string[] {
  return applyRatingHomophones(foldErrorAliases(normalizeSpeech(text)));
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev: number[] = [];
  for (let j = 0; j <= b.length; j++) prev.push(j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(
        prev[j] + 1,
        prev[j - 1] + 1,
        diag + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      diag = tmp;
    }
  }
  return prev[b.length];
}

function voiceAliases(p: Player): string[] {
  const set: string[] = [];
  const add = (w: string) => {
    if (w.length >= 2 && set.indexOf(w) === -1) set.push(w);
  };
  const tokens = voiceNameTokens(p.name);
  tokens.forEach(add);
  (VOICE_NICKNAMES[p.id] ?? []).forEach(add);
  for (const token of tokens) {
    for (const alias of pronunciationAliasesFor(token)) {
      if (!isReservedVoiceAlias(alias)) add(alias);
    }
  }
  return set;
}

function matchVoicePlayer(token: string, players: Player[]): Player | null {
  if (/^[0-9]+$/.test(token)) {
    return players.find((p: Player) => p.number.trim() === token) ?? null;
  }
  const exact = players.find((p: Player) => voiceAliases(p).indexOf(token) !== -1);
  if (exact) return exact;
  if (token.length < 4) return null;
  let best: Player | null = null;
  let tie = false;
  for (const p of players) {
    for (const a of voiceAliases(p)) {
      if (a.length < 4) continue;
      if (levenshtein(token, a) <= 1) {
        if (!best) best = p;
        else if (best.id !== p.id) tie = true;
      }
    }
  }
  return tie ? null : best;
}

function voiceNeedNumber(text: string): "receive" | "block" | null {
  const words = voiceWords(withoutSwears(text));
  for (let i = 0; i < words.length; i++) {
    if (words[i] === "serve" && words[i + 1] === "receive") {
      const next = words[i + 2];
      if (next === "error" || next === "0" || next === "1" || next === "2" || next === "3") continue;
      return "receive";
    }
    if (words[i] === "s" && words[i + 1] === "r") {
      const next = words[i + 2];
      if (next === "e" || next === "0" || next === "1" || next === "2" || next === "3") continue;
      return "receive";
    }
    if (
      ((words[i] === "receive" || words[i] === "received") && words[i - 1] !== "serve") ||
      words[i] === "reception" ||
      words[i] === "pass" ||
      words[i] === "sr"
    ) {
      const next = words[i + 1];
      if (next === "error" || next === "0" || next === "1" || next === "2" || next === "3") continue;
      return "receive";
    }
    if (words[i] === "block" || words[i] === "blk" || words[i] === "blocks") {
      const next = words[i + 1];
      const after = words[i + 2];
      if (!next || next === "error" || next === "1" || next === "assist" || next === "assists" || next === "half") continue;
      if (next === "a" && (after === "sis" || after === "assist")) continue;
      if (next === "point" && after === "5") continue;
      if (next === "0" && after === "5") continue;
      if ((next === "plus" || next === "minus" || next === "negative") && (!after || after === "1")) continue;
      return "block";
    }
  }
  return null;
}

function voiceNeedMessage(kind: "receive" | "block"): string {
  return kind === "receive"
    ? "Need a number: receive 3/2/1"
    : "Need a number: block plus/minus 1";
}

function voiceReceivePrompt(text: string): boolean {
  return voiceNeedNumber(text) === "receive";
}

function MicGlyph({ kind }: { kind: MicKind }) {
  if (kind === "headset") {
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M3.2 8.2V7a4.8 4.8 0 0 1 9.6 0v1.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <rect x="2.1" y="7.6" width="2.6" height="4.2" rx="1.1" fill="currentColor" />
        <rect x="11.3" y="7.6" width="2.6" height="4.2" rx="1.1" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="6.1" y="2.1" width="3.8" height="7.1" rx="1.9" fill="currentColor" />
      <path
        d="M4.2 7.6a3.8 3.8 0 0 0 7.6 0M8 11.4v2.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function voiceHeardLine(hits: VoiceHit[]): string {
  return `Heard: ${hits
    .map((hit: VoiceHit) => {
      const first = hit.player.name.split(" ")[0] || hit.player.name;
      const who = hit.player.number ? `#${hit.player.number} ${first}` : first;
      return `${who} – ${VOICE_LABELS[hit.key]}`;
    })
    .join(" · ")}`;
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((part: string) => part.trim())
    .filter((part: string) => part.length > 0);
}

function applyCallsToStats(
  stats: StatsBySet,
  calls: { playerId: string; stat: string }[],
  setId: SetId,
  knownPlayerIds: ReadonlySet<string>
): { stats: StatsBySet; applied: { playerId: string; stat: StatKey }[] } {
  const applied: { playerId: string; stat: StatKey }[] = [];
  let setMap: Record<string, StatLine> = { ...(stats[setId] ?? {}) };
  for (const call of calls) {
    if (!knownPlayerIds.has(call.playerId) || !STAT_KEYS.includes(call.stat as StatKey)) continue;
    const stat = call.stat as StatKey;
    const existing = setMap[call.playerId] ?? EMPTY_LINE;
    const current = existing[stat];
    const count = typeof current === "number" && Number.isFinite(current) ? current : 0;
    setMap = {
      ...setMap,
      [call.playerId]: { ...existing, [stat]: count + 1 },
    };
    applied.push({ playerId: call.playerId, stat });
  }
  return { stats: { ...stats, [setId]: setMap }, applied };
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const agent = navigator.userAgent || "";
  return /iPad|iPhone|iPod/.test(agent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

interface ReviewCall {
  id: string;
  checked: boolean;
  start: number;
  playerId: string;
  stat: StatKey;
  phrase: string;
}

interface RecordingReview {
  calls: ReviewCall[];
  skipped: { start: number; text: string }[];
  targetSet: SetId;
  modelBytes: number;
  seconds: number;
  transcript: string;
  swears: number;
}

function voiceSpoken(token: string, player: Player): string {
  return /^[0-9]+$/.test(token)
    ? player.name.split(" ")[0]
    : token.charAt(0).toUpperCase() + token.slice(1);
}

function volleyballConnections(history: HistoryEntry[], view: SetView): ConnectionCount[] {
  const plays = history.map((entry) => ({
    scope: entry.setId,
    playerId: entry.playerId,
    stat: entry.stat,
  }));
  return deriveSequentialConnections(plays, "assists", ["kills"], view === "match" ? null : view);
}

function connectionPlayerLabel(
  playerId: string,
  players: Player[],
  history: HistoryEntry[]
): string {
  const player = players.find((item) => item.id === playerId);
  if (player) return compactPlayerLabel(player.number, player.name, playerTag(player));
  const labeled = history.find((entry) => entry.playerId === playerId)?.playerLabel;
  return labeled?.trim() || playerId;
}

function parseVoice(text: string, players: Player[]): VoiceHit[] {
  const words = voiceWords(withoutSwears(text));
  const hits: VoiceHit[] = [];
  let pending: { player: Player; spoken: string } | null = null;
  let pendingStat: StatKey | null = null;
  let i = 0;
  while (i < words.length) {
    const link = words[i + 1];
    const finish = words[i + 3];
    if (
      i + 3 < words.length &&
      (link === "to" || link === "too") &&
      (finish === "kill" || finish === "kills")
    ) {
      const passer = matchVoicePlayer(words[i], players);
      const hitter = matchVoicePlayer(words[i + 2], players);
      if (passer && hitter) {
        hits.push({ player: passer, key: "assists", spoken: voiceSpoken(words[i], passer) });
        hits.push({ player: hitter, key: "kills", spoken: voiceSpoken(words[i + 2], hitter) });
        pending = null;
        pendingStat = null;
        i += 4;
        continue;
      }
    }
    let matchedStat = false;
    for (const ph of VOICE_STAT_PHRASES) {
      if (
        i + ph.words.length <= words.length &&
        ph.words.every((w: string, j: number) => words[i + j] === w)
      ) {
        matchedStat = true;
        i += ph.words.length;
        if (pending) {
          hits.push({ player: pending.player, key: ph.key, spoken: pending.spoken });
          pending = null;
        } else {
          pendingStat = ph.key;
        }
        break;
      }
    }
    if (matchedStat) continue;
    const p = matchVoicePlayer(words[i], players);
    if (p) {
      const spoken = voiceSpoken(words[i], p);
      if (pendingStat) {
        hits.push({ player: p, key: pendingStat, spoken });
        pendingStat = null;
        pending = null;
      } else {
        pending = { player: p, spoken };
      }
    }
    i++;
  }
  return hits;
}

function ScoreboardHeading({
  homeName,
  awayName,
  home,
  away,
  editable,
  scoreKind,
  onBump,
  homeWinPct,
  awayWinPct,
  winTitle,
}: {
  homeName: string;
  awayName: string;
  home: number;
  away: number;
  editable: boolean;
  scoreKind?: string;
  onBump?: (side: "home" | "away", delta: number) => void;
  homeWinPct: number;
  awayWinPct: number;
  winTitle: string;
}) {
  const dualLabel = dualWinProbabilityLabel(homeName, awayName, homeWinPct, awayWinPct);
  return (
    <span className={`av-scoreboard${editable ? "" : " av-scoreboard-match"}`} role="group" aria-label={`${homeName} versus ${awayName} score. ${dualLabel}`}>
      <WinProbabilityBadge
        percent={homeWinPct}
        side="home"
        teamName={homeName}
        title={`${dualLabel}. ${winTitle}`}
      />
      <span className="av-score-name av-score-home-name" title={homeName}>
        {homeName}
      </span>
      <span className="av-score-side av-score-home">
        {editable ? (
          <button
            type="button"
            className="av-score-btn"
            aria-label={`Decrease ${homeName} score`}
            disabled={home <= 0}
            onClick={() => onBump?.("home", -1)}
          >
            {"\u2212"}
          </button>
        ) : null}
        <strong className="av-score-value">{home}</strong>
        {editable ? (
          <button
            type="button"
            className="av-score-btn"
            aria-label={`Increase ${homeName} score`}
            onClick={() => onBump?.("home", 1)}
          >
            +
          </button>
        ) : null}
      </span>
      <span className="av-score-mid">
        {scoreKind ? <span className="av-score-kind">{scoreKind}</span> : "vs"}
      </span>
      <span className="av-score-side av-score-away">
        {editable ? (
          <button
            type="button"
            className="av-score-btn"
            aria-label={`Decrease ${awayName} score`}
            disabled={away <= 0}
            onClick={() => onBump?.("away", -1)}
          >
            {"\u2212"}
          </button>
        ) : null}
        <strong className="av-score-value">{away}</strong>
        {editable ? (
          <button
            type="button"
            className="av-score-btn"
            aria-label={`Increase ${awayName} score`}
            onClick={() => onBump?.("away", 1)}
          >
            +
          </button>
        ) : null}
      </span>
      <span className="av-score-name av-score-away-name" title={awayName}>
        {awayName}
      </span>
      <WinProbabilityBadge
        percent={awayWinPct}
        side="away"
        teamName={awayName}
        title={`${dualLabel}. ${winTitle}`}
      />
    </span>
  );
}

function winProbabilityTone(percent: number): "ahead" | "even" | "behind" {
  if (percent > 50) return "ahead";
  if (percent < 50) return "behind";
  return "even";
}

function WinProbabilityBadge({
  percent,
  side,
  teamName,
  title,
}: {
  percent: number;
  side: "home" | "away";
  teamName: string;
  title: string;
}) {
  return (
    <span
      className={`av-win-pill av-win-pill-${side} av-win-pill-${winProbabilityTone(percent)}`}
      title={title}
      aria-label={`${teamName} ${percent}% chance of winning`}
      role="status"
    >
      {percent}%
    </span>
  );
}

export default function App() {
  const theme = useGrokTheme();

  const [matchLabel, setMatchLabel] = useState<string>(() => {
    const saved = typeof SAVED?.matchLabel === "string" ? SAVED.matchLabel : "";
    const clubName = loadClub(typeof window === "undefined" ? null : window.localStorage).clubName;
    if (!saved || saved === "AV Impact vs. Opponent") return matchLabelFor(clubName);
    return saved;
  });
  const [activeView, setActiveView] = useState<SetView>(
    typeof SAVED?.activeView === "string" ? (SAVED.activeView as SetView) : "set1"
  );
  const [players, setPlayers] = useState<Player[]>(() => {
    const loadedPlayers = Array.isArray(SAVED?.players) ? migrateSavedPlayers(SAVED.players) : DEFAULT_PLAYERS;
    const loadedRotation = sanitizeRotation(SAVED?.rotation, loadedPlayers);
    return syncStartingSix(loadedRotation, loadedPlayers);
  });
  const [rotation, setRotation] = useState<RotationState>(() => {
    const loadedPlayers = Array.isArray(SAVED?.players) ? migrateSavedPlayers(SAVED.players) : DEFAULT_PLAYERS;
    return sanitizeRotation(SAVED?.rotation, loadedPlayers);
  });
  const [startingRotations, setStartingRotations] = useState<Record<SetId, RotationState>>(() => {
    const loadedPlayers = Array.isArray(SAVED?.players) ? migrateSavedPlayers(SAVED.players) : DEFAULT_PLAYERS;
    const loadedRotation = sanitizeRotation(SAVED?.rotation, loadedPlayers);
    return sanitizeStartingRotations(SAVED?.startingRotations, loadedPlayers, loadedRotation);
  });
  const [rotatedSets, setRotatedSets] = useState<Partial<Record<SetId, boolean>>>(() => {
    const raw = SAVED?.rotatedSets;
    if (!raw || typeof raw !== "object") return {};
    const rec = raw as Record<string, unknown>;
    const next: Partial<Record<SetId, boolean>> = {};
    for (const setId of SET_IDS) next[setId] = rec[setId] === true;
    return next;
  });
  const [positionUndo, setPositionUndo] = useState<{
    rotation: RotationState;
    onCourt: Record<string, boolean>;
  } | null>(() => {
    const raw = SAVED?.positionUndo;
    if (!raw || typeof raw !== "object") return null;
    const rec = raw as { rotation?: unknown; onCourt?: unknown };
    if (!rec.onCourt || typeof rec.onCourt !== "object") return null;
    const loadedPlayers = Array.isArray(SAVED?.players) ? migrateSavedPlayers(SAVED.players) : DEFAULT_PLAYERS;
    return {
      rotation: sanitizeRotation(rec.rotation, loadedPlayers),
      onCourt: rec.onCourt as Record<string, boolean>,
    };
  });
  const [lastLineupAction, setLastLineupAction] = useState<"positions" | null>(() =>
    SAVED?.lastLineupAction === "positions" ? "positions" : null
  );
  const [lineupSetId, setLineupSetId] = useState<SetId>(() =>
    typeof SAVED?.activeView === "string" && SAVED.activeView !== "match"
      ? (SAVED.activeView as SetId)
      : "set1"
  );
  const [stats, setStats] = useState<StatsBySet>(() => {
    const s = SAVED?.stats;
    if (!s || typeof s !== "object") return createEmptyStats();
    const base = createEmptyStats();
    const rec = s as Record<string, Record<string, Partial<StatLine>>>;
    for (const sid of SET_IDS) {
      const setMap: Record<string, unknown> =
        rec[sid] && typeof rec[sid] === "object" ? rec[sid] : {};
      for (const pid of Object.keys(setMap)) {
        base[sid][pid] = sanitizeLine(setMap[pid]);
      }
    }
    return base;
  });
  const [history, setHistory] = useState<HistoryEntry[]>(
    sanitizeHistory(SAVED?.history)
  );
  const [swearCount, setSwearCount] = useState<number>(() => {
    const saved = SAVED?.swearCount;
    return typeof saved === "number" && Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
  });
  const [scores, setScores] = useState<ScoresBySet>(() => sanitizeScores(SAVED?.scores));
  const [swearMenu, setSwearMenu] = useState<{ top: number; left: number } | null>(null);
  const [club, setClub] = useState<ClubProfile>(() =>
    loadClub(typeof window === "undefined" ? null : window.localStorage)
  );
  const [screen, setScreen] = useState<"sheet" | "settings">("sheet");
  const [sport, setSport] = useState<Sport>(() =>
    loadSport(typeof window === "undefined" ? null : window.localStorage)
  );
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const [subOutModalId, setSubOutModalId] = useState<string | null>(null);
  const [matchHistory, setMatchHistory] = useState<HistoryNote[]>(() =>
    loadMatchHistory(typeof window === "undefined" ? null : window.localStorage)
  );
  const [settingsNote, setSettingsNote] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [pendingPlans, setPendingPlans] = useState<ImportPlan[] | null>(null);
  const [importPlan, setImportPlan] = useState<ImportPlan | null>(null);
  const [recordingNote, setRecordingNote] = useState<string | null>(null);
  const [recordingDetail, setRecordingDetail] = useState<string | null>(null);
  const [recordingReview, setRecordingReview] = useState<RecordingReview | null>(null);
  const recordingWorkerRef = useRef<Worker | null>(null);
  const modelFilesRef = useRef<Record<string, number>>({});
  const recordingStartedRef = useRef<number>(0);
  const [hasImportBackup, setHasImportBackup] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(IMPORT_BACKUP_KEY));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          matchLabel,
          activeView,
          players,
          stats,
          history,
          swearCount,
          scores,
          rotation,
          startingRotations,
          rotatedSets,
          positionUndo,
          lastLineupAction,
        })
      );
    } catch {
      // storage unavailable; nothing to do
    }
  }, [
    matchLabel,
    activeView,
    players,
    stats,
    history,
    swearCount,
    scores,
    rotation,
    startingRotations,
    rotatedSets,
    positionUndo,
    lastLineupAction,
  ]);

  useEffect(() => {
    if (activeView === "match") return;
    setLineupSetId(activeView);
    setStartingRotations((prev) => (prev[activeView] ? prev : { ...prev, [activeView]: rotation }));
  }, [activeView, rotation]);

  useEffect(() => {
    saveClub(typeof window === "undefined" ? null : window.localStorage, club);
  }, [club]);

  useEffect(() => {
    saveMatchHistory(typeof window === "undefined" ? null : window.localStorage, matchHistory);
  }, [matchHistory]);

  const [subbingOutId, setSubbingOutId] = useState<string | null>(null);
  const [subbingInId, setSubbingInId] = useState<string | null>(null);
  const [statMenu, setStatMenu] = useState<{
    kind: StatMenuKind;
    playerId: string;
    top: number;
    left: number;
  } | null>(null);

  const [newNumber, setNewNumber] = useState<string>("");
  const [newName, setNewName] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  const isMatchView = activeView === "match";
  const homePct = isMatchView
    ? matchWinProbability(scores)
    : setWinProbability(
        scores[activeView as SetId].home,
        scores[activeView as SetId].away,
        setTargetFor(activeView as SetId)
      );
  const awayPct = 100 - homePct;

  const onCourtPlayers = useMemo<Player[]>(
    () => startingSixPlayers(rotation, players),
    [players, rotation]
  );

  const benchPlayers = useMemo<Player[]>(
    () =>
      players.filter(
        (p: Player) => !p.onCourt && !(rotation.liberoActive && p.id === rotation.liberoId)
      ),
    [players, rotation]
  );

  const courtIsFull = onCourtPlayers.length >= MAX_ON_COURT;
  const servingId = servingPlayerId(rotation);
  const servingPlayer = players.find((player: Player) => player.id === servingId) ?? null;
  const designatedLibero = players.find((player: Player) => player.id === rotation.liberoId) ?? null;
  const liberoReplaced = players.find((player: Player) => player.id === rotation.liberoReplacedId) ?? null;
  const liberoOnCourt = Boolean(rotation.liberoActive);
  const canBringLiberoIn = Boolean(designatedLibero && !liberoOnCourt && liberoTargetId(rotation));
  const canTakeLiberoOut = Boolean(liberoOnCourt);

  const subbingOutPlayer = useMemo<Player | null>(
    () => players.find((p: Player) => p.id === subbingOutId) ?? null,
    [players, subbingOutId]
  );

  const subbingInPlayer = useMemo<Player | null>(
    () => players.find((p: Player) => p.id === subbingInId) ?? null,
    [players, subbingInId]
  );

  const getPlayerLineForView = (playerId: string, view: SetView): StatLine => {
    if (view !== "match") {
      return getLine(stats[view], playerId);
    }
    return sumLines(SET_IDS.map((sid: SetId) => getLine(stats[sid], playerId)));
  };

  const viewTotals = useMemo<StatLine>(() => {
    return sumLines(
      players.map((p: Player) => getPlayerLineForView(p.id, activeView))
    );
  }, [players, stats, activeView]);

  const viewAttempts = totalAttempts(viewTotals);
  const viewHitPct = formatHitPct(
    viewTotals.kills,
    viewTotals.errors,
    viewAttempts
  );
  const viewPassRating = formatPassRating(viewTotals);
  const viewReceiveAttempts = receiveAttempts(viewTotals);
  const viewServePct = formatServePct(
    viewTotals.aces,
    viewTotals.serveInPlay,
    viewTotals.serveErrors
  );
  const viewConnections = useMemo(
    () => volleyballConnections(history, activeView),
    [history, activeView]
  );
  const connectionItems = viewConnections.map((item) => ({
    key: `${item.fromId}-${item.toId}`,
    label: formatConnectionLine(
      connectionPlayerLabel(item.fromId, players, history),
      connectionPlayerLabel(item.toId, players, history),
      item.count
    ),
  }));

  const recordInto = (targetSet: SetId, player: Player, stat: StatKey, swears = 0) => {
    setLastLineupAction(null);
    setStats((prev: StatsBySet) => {
      const setMap = prev[targetSet];
      const existing = setMap[player.id] ?? EMPTY_LINE;
      return {
        ...prev,
        [targetSet]: {
          ...setMap,
          [player.id]: {
            ...existing,
            [stat]: existing[stat] + 1,
          },
        },
      };
    });
    if (swears > 0) setSwearCount((count) => count + swears);
    setHistory((prev: HistoryEntry[]) => [
      ...prev,
      {
        setId: targetSet,
        playerId: player.id,
        stat,
        playerLabel: playerTag(player),
        ...(swears > 0 ? { swears } : {}),
      },
    ]);
  };

  const recordTap = (player: Player, stat: StatKey, swears = 0) => {
    if (isMatchView) return;
    recordInto(activeView, player, stat, swears);
  };

  const [voiceOn, setVoiceOn] = useState<boolean>(false);
  const [voiceToast, setVoiceToast] = useState<string | null>(null);
  const [voiceTone, setVoiceTone] = useState<"ok" | "info" | "warn">("ok");
  const [voiceStatus, setVoiceStatus] = useState<string>("Voice off");
  const [voiceMicPerm, setVoiceMicPerm] = useState<string>("");
  const [activeMic, setActiveMic] = useState<ResolvedMic>(() => resolveActiveMic(null));
  const wantListeningRef = useRef<boolean>(false);
  const recognitionRef = useRef<VoiceRecognition | null>(null);
  const refreshMicRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    saveSport(sport, typeof window === "undefined" ? null : window.localStorage);
    if (sport === "volleyball") return;
    wantListeningRef.current = false;
    setVoiceOn(false);
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.abort();
    } catch {
      try {
        rec.stop();
      } catch {
        // voice is already stopped
      }
    }
  }, [sport]);
  useEffect(() => {
    const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
    let cancelled = false;
    const refresh = async () => {
      try {
        if (!media || typeof media.enumerateDevices !== "function") {
          if (!cancelled) setActiveMic(resolveActiveMic(null));
          return;
        }
        const devices = await media.enumerateDevices();
        if (!cancelled) setActiveMic(resolveActiveMic(devices));
      } catch {
        if (!cancelled) setActiveMic(resolveActiveMic(null));
      }
    };
    // Labels often stay empty until the mic permission prompt. Refresh after Voice
    // starts instead of opening a second getUserMedia stream beside SpeechRecognition.
    refreshMicRef.current = () => {
      void refresh();
    };
    void refresh();
    const onDeviceChange = () => {
      void refresh();
    };
    if (media && typeof media.addEventListener === "function") {
      media.addEventListener("devicechange", onDeviceChange);
    }
    return () => {
      cancelled = true;
      refreshMicRef.current = () => undefined;
      if (media && typeof media.removeEventListener === "function") {
        media.removeEventListener("devicechange", onDeviceChange);
      }
    };
  }, []);

  useEffect(() => {
    if (!voiceOn) return;
    refreshMicRef.current();
    const first = window.setTimeout(() => refreshMicRef.current(), 400);
    const second = window.setTimeout(() => refreshMicRef.current(), 1400);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, [voiceOn]);

  const voiceTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const applyRef = useRef<(t: string) => void>(() => undefined);
  const voiceToastRef = useRef<(m: string, tone: "ok" | "info" | "warn", ms: number) => void>(
    () => undefined
  );
  const sessionHadResultRef = useRef<boolean>(false);
  const noResultEndsRef = useRef<number[]>([]);

  voiceToastRef.current = (msg: string, tone: "ok" | "info" | "warn", ms: number) => {
    setVoiceToast(msg);
    setVoiceTone(tone);
    clearTimeout(voiceTimerRef.current);
    voiceTimerRef.current = setTimeout(() => setVoiceToast(null), ms);
  };

  const errText = (e: unknown): string => {
    if (e && typeof e === "object") {
      const o = e as { name?: string; message?: string };
      return `${o.name ?? "Error"}: ${o.message ?? ""}`;
    }
    return String(e);
  };

  const checkMicPermission = () => {
    try {
      const nav = navigator as unknown as { permissions?: PermissionsLike };
      if (!nav.permissions || typeof nav.permissions.query !== "function") {
        setVoiceMicPerm("mic permission: unknown");
        return;
      }
      nav.permissions
        .query({ name: "microphone" })
        .then((p: { state: string }) => setVoiceMicPerm(`mic permission: ${p.state}`))
        .catch(() => setVoiceMicPerm("mic permission: unknown"));
    } catch {
      setVoiceMicPerm("mic permission: unknown");
    }
  };

  const clearWatchdog = () => clearTimeout(watchdogRef.current);

  // Latest parse/apply function, read through a ref so recognition handlers never see stale state.
  applyRef.current = (transcript: string) => {
    try {
      const hits = parseVoice(transcript, players);
      const swears = countSwears(transcript);
      if (hits.length === 0 || isMatchView) {
        if (swears > 0) setSwearCount((count) => count + swears);
      }
      if (hits.length === 0) {
        const t = transcript.trim();
        const need = t ? voiceNeedNumber(t) : null;
        if (need) {
          const msg = voiceNeedMessage(need);
          setVoiceStatus(msg);
          voiceToastRef.current(msg, "info", 2200);
          return;
        }
        const cleaned = withoutSwears(t).replace(/\s+/g, " ").trim();
        voiceToastRef.current(
          cleaned ? `Didn't catch that: ${cleaned.slice(0, 40)}` : "Didn't catch that",
          "info",
          1800
        );
        return;
      }
      const heard = voiceHeardLine(hits);
      setVoiceStatus(heard);
      if (isMatchView) {
        voiceToastRef.current("Match Total is view-only. Pick S-1 to S-5 to record.", "warn", 2500);
        return;
      }
      hits.forEach((hit, index) => recordTap(hit.player, hit.key, index === hits.length - 1 ? swears : 0));
      voiceToastRef.current(heard, "ok", 2000);
    } catch {
      // ignore anything unexpected; voice must never break the page
    }
  };

  const stopVoice = () => {
    wantListeningRef.current = false;
    setVoiceOn(false);
    clearTimeout(restartTimerRef.current);
    clearWatchdog();
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.abort();
      } catch {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
    }
  };

  const failVoice = (msg: string) => {
    stopVoice();
    setVoiceStatus(msg);
    voiceToastRef.current(msg, "warn", 5000);
  };

  // Creates the single recognition instance once and attaches handlers once.
  const getRecognition = (): VoiceRecognition | null => {
    if (recognitionRef.current) return recognitionRef.current;
    if (typeof window === "undefined") return null;
    const w = window as unknown as VoiceWindow;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return null;
    const rec: VoiceRecognition = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = "en-US";
    const started = () => {
      clearWatchdog();
      if (wantListeningRef.current) {
        setVoiceStatus("Listening…");
        refreshMicRef.current();
      }
    };
    rec.onstart = started;
    rec.onaudiostart = started;
    rec.onresult = (ev: VoiceEvent) => {
      clearWatchdog();
      try {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (res && res.isFinal && res[0]) {
            sessionHadResultRef.current = true;
            noResultEndsRef.current = [];
            const spoken = res[0].transcript;
            const heardText = withoutSwears(spoken).replace(/\s+/g, " ").trim();
            setVoiceStatus(`Heard: ${heardText || "…"}`);
            applyRef.current(spoken);
          }
        }
      } catch {
        // ignore
      }
    };
    rec.onerror = (ev: VoiceErrorEvent) => {
      clearWatchdog();
      const code = ev && ev.error ? ev.error : "unknown";
      const detail = ev && ev.message ? ` ${ev.message}` : "";
      if (code === "not-allowed" || code === "service-not-allowed") {
        failVoice("Mic blocked — allow microphone for this site in browser settings");
        setVoiceStatus(`Mic blocked — allow microphone for this site in browser settings (Error: ${code}${detail})`);
      } else if (code === "audio-capture") {
        failVoice("No microphone found. Voice mode is off.");
        setVoiceStatus(`Error: ${code}${detail} — no microphone found. Voice mode is off.`);
      } else {
        // "no-speech", "aborted", "network" and others are transient: let onend restart.
        setVoiceStatus(`Error: ${code}${detail}`);
      }
    };
    rec.onend = () => {
      if (!wantListeningRef.current) return;
      const now = Date.now();
      if (!sessionHadResultRef.current) {
        noResultEndsRef.current = noResultEndsRef.current.filter((t: number) => now - t < 10000);
        noResultEndsRef.current.push(now);
        if (noResultEndsRef.current.length > 8) {
          noResultEndsRef.current = [];
          failVoice("Voice listening keeps stopping, so it's off. Tap Voice to try again.");
          return;
        }
      }
      setVoiceStatus("Restarting…");
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = setTimeout(() => {
        if (!wantListeningRef.current) return;
        sessionHadResultRef.current = false;
        try {
          rec.start();
        } catch {
          // InvalidStateError: already started; ignore
        }
      }, 250);
    };
    recognitionRef.current = rec;
    return rec;
  };

  // Runs from the toggle tap (a user gesture), so the mic permission prompt appears once.
  const toggleVoice = () => {
    setVoiceStatus("Tap received…");
    try {
      if (wantListeningRef.current) {
        stopVoice();
        setVoiceStatus("Voice off");
        return;
      }
      checkMicPermission();
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        setVoiceStatus("Needs HTTPS");
        voiceToastRef.current("Needs HTTPS for microphone access.", "warn", 5000);
        return;
      }
      setVoiceStatus("Starting…");
      let rec: VoiceRecognition | null = null;
      try {
        rec = getRecognition();
      } catch (e) {
        setVoiceStatus(`Error: ${errText(e)}`);
        return;
      }
      if (!rec) {
        setVoiceStatus("Not supported in this browser — try Chrome (Android/desktop) or Safari 14.5+");
        voiceToastRef.current(
          "Not supported in this browser — try Chrome (Android/desktop) or Safari 14.5+.",
          "warn",
          5000
        );
        return;
      }
      const r = rec;
      wantListeningRef.current = true;
      setVoiceOn(true);
      refreshMicRef.current();
      sessionHadResultRef.current = false;
      noResultEndsRef.current = [];
      clearTimeout(restartTimerRef.current);
      clearWatchdog();
      try {
        r.start();
      } catch (e) {
        const name = e && typeof e === "object" ? (e as { name?: string }).name : "";
        if (name !== "InvalidStateError") {
          wantListeningRef.current = false;
          setVoiceOn(false);
          setVoiceStatus(`Error: ${errText(e)}`);
          return;
        }
      }
      watchdogRef.current = setTimeout(() => {
        if (wantListeningRef.current) {
          setVoiceStatus(
            "No response from speech service — mic may be blocked by the page viewer. Try opening the link directly in Chrome or Safari."
          );
        }
      }, 3000);
    } catch (e) {
      setVoiceStatus(`Error: ${errText(e)}`);
    }
  };

  // Stop on unmount.
  useEffect(() => {
    return () => {
      wantListeningRef.current = false;
      clearTimeout(restartTimerRef.current);
      clearTimeout(voiceTimerRef.current);
      clearTimeout(watchdogRef.current);
      const rec = recognitionRef.current;
      if (rec) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.onstart = null;
        rec.onaudiostart = null;
        try {
          rec.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!statMenu) return;
    const close = () => setStatMenu(null);
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(".av-sr-menu, .av-sr-btn, .av-blk-menu, .av-blk-btn, .av-stat-menu, .av-stat-btn")
      ) {
        return;
      }
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [statMenu]);

  const toggleStatMenu = (
    kind: StatMenuKind,
    playerId: string,
    anchor: HTMLButtonElement,
    estimated: number
  ) => {
    if (isMatchView) return;
    setStatMenu((prev) => {
      if (prev?.kind === kind && prev.playerId === playerId) return null;
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(kind === "receive" ? 352 : 312, window.innerWidth - 16);
      let left = rect.left;
      if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8;
      if (left < 8) left = 8;
      let top = rect.bottom + 4;
      if (top + estimated > window.innerHeight - 8) top = Math.max(8, rect.top - estimated - 4);
      return { kind, playerId, top, left };
    });
  };

  const undoLast = () => {
    if (lastLineupAction === "positions" && positionUndo) {
      const restoredPlayers = players.map((player: Player) => ({
        ...player,
        onCourt: positionUndo.onCourt[player.id] ?? player.onCourt,
      }));
      setPlayers(restoredPlayers);
      setRotation(sanitizeRotation(positionUndo.rotation, restoredPlayers));
      setPositionUndo(null);
      setLastLineupAction(null);
      return;
    }
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setStats((prev: StatsBySet) => {
      const setMap = prev[last.setId];
      const existing = setMap[last.playerId] ?? EMPTY_LINE;
      const nextVal = Math.max(0, existing[last.stat] - 1);
      return {
        ...prev,
        [last.setId]: {
          ...setMap,
          [last.playerId]: {
            ...existing,
            [last.stat]: nextVal,
          },
        },
      };
    });
    const dropped = typeof last.swears === "number" && last.swears > 0 ? Math.floor(last.swears) : 0;
    if (dropped > 0) setSwearCount((count) => Math.max(0, count - dropped));
    setHistory((prev: HistoryEntry[]) => prev.slice(0, -1));
  };

  const persistGame = (next: {
    stats: StatsBySet;
    history: HistoryEntry[];
    swearCount: number;
    matchLabel?: string;
    activeView?: SetView;
    players?: Player[];
    scores?: ScoresBySet;
    rotation?: RotationState;
  }) => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          matchLabel: next.matchLabel ?? matchLabel,
          activeView: next.activeView ?? activeView,
          players: next.players ?? players,
          stats: next.stats,
          history: next.history,
          swearCount: next.swearCount,
          scores: next.scores ?? scores,
          rotation: next.rotation ?? rotation,
          startingRotations,
          rotatedSets,
          positionUndo,
          lastLineupAction,
        })
      );
    } catch {
      // the in-memory sheet is already updated
    }
  };

  const resetCurrentSet = () => {
    const next = resetSheet(stats, history, activeView, scores);
    setStats(next.stats);
    setHistory(next.history);
    setSwearCount(next.swearCount);
    setScores(next.scores);
    if (activeView === "match") setRotatedSets({});
    else setRotatedSets((prev) => ({ ...prev, [activeView]: false }));
    persistGame(next);
  };

  const bumpScore = (side: "home" | "away", delta: number) => {
    if (activeView === "match") return;
    setScores((prev) => bumpSetScore(prev, activeView, side, delta));
  };

  const setHasStartedPlay = (setId: SetId) => {
    if (rotatedSets[setId]) return true;
    if (history.some((entry: HistoryEntry) => entry.setId === setId)) return true;
    const score = scores[setId];
    return Boolean(score && (score.home > 0 || score.away > 0));
  };

  const rememberStartingRotation = (setId: SetId, nextRotation: RotationState) => {
    if (setHasStartedPlay(setId)) return;
    setStartingRotations((prev) => ({ ...prev, [setId]: nextRotation }));
  };

  const applyLineup = (
    nextPlayers: Player[],
    nextRotation: RotationState,
    options?: { startedPlay?: boolean }
  ) => {
    const sanitized = sanitizeRotation(nextRotation, nextPlayers);
    setPlayers(nextPlayers);
    setRotation(sanitized);
    if (options?.startedPlay) {
      setRotatedSets((prev) => ({ ...prev, [lineupSetId]: true }));
      return;
    }
    rememberStartingRotation(lineupSetId, sanitized);
  };

  const performSwap = (outId: string, inId: string) => {
    const outIdx = players.findIndex((p: Player) => p.id === outId);
    const inIdx = players.findIndex((p: Player) => p.id === inId);
    if (outIdx === -1 || inIdx === -1) return;
    const next = [...players];
    const outPlayer: Player = { ...next[outIdx], onCourt: false };
    const inPlayer: Player = { ...next[inIdx], onCourt: true };
    next[outIdx] = inPlayer;
    next[inIdx] = outPlayer;
    const lined = replaceInRotation(rotation, next, outId, inId);
    applyLineup(lined.players as Player[], lined.rotation);
    setSubbingOutId(null);
    setSubbingInId(null);
  };

  const movePlayerLineupStatus = (id: string, toCourt: boolean) => {
    if (toCourt && courtIsFull) return;
    const lined = moveCourtStatus(rotation, players, id, toCourt);
    applyLineup(lined.players as Player[], lined.rotation);
    if (subbingOutId === id) setSubbingOutId(null);
    if (subbingInId === id) setSubbingInId(null);
  };

  const advanceRotation = () => {
    const lined = rotateOnce(rotation, players);
    applyLineup(lined.players as Player[], lined.rotation, { startedPlay: true });
  };

  const changePlayerPosition = (playerId: string) => {
    const nextRotation = cyclePlayerPosition(rotation, playerId);
    applyLineup(players, nextRotation);
  };

  const resetPositions = () => {
    const start = startingRotations[lineupSetId] ?? rotation;
    const confirmed = window.confirm(
      "Reset player positions to the starting rotation for this set? Stats, scores, names, and position codes will stay."
    );
    if (!confirmed) return;
    const onCourt: Record<string, boolean> = {};
    for (const player of players) onCourt[player.id] = player.onCourt;
    setPositionUndo({ rotation, onCourt });
    setLastLineupAction("positions");
    const lined = restoreStartingLineup(start, players);
    setPlayers(lined.players as Player[]);
    setRotation(lined.rotation);
  };

  const chooseLibero = (liberoId: string) => {
    const previousLiberoId = rotation.liberoId;
    const nextRotation = designateLibero(rotation, liberoId || null);
    setRotation(nextRotation);
    rememberStartingRotation(lineupSetId, nextRotation);
    setPlayers((prev: Player[]) =>
      prev.map((player: Player) => {
        if (liberoId && player.id === liberoId) return { ...player, positionCode: "L" };
        if (
          player.id === previousLiberoId &&
          player.id !== liberoId &&
          normalizePositionCode(player.positionCode) === "L"
        ) {
          return { ...player, positionCode: "" };
        }
        return player;
      })
    );
  };

  const sendLiberoIn = () => {
    const lined = bringLiberoIn(rotation, players);
    applyLineup(lined.players as Player[], lined.rotation);
  };

  const sendLiberoOut = () => {
    const lined = takeLiberoOut(rotation, players);
    applyLineup(lined.players as Player[], lined.rotation);
  };

  const handleOnCourtSubClick = (courtPlayerId: string) => {
    if (subbingInId) {
      performSwap(courtPlayerId, subbingInId);
      return;
    }
    const benchCount = players.filter((player: Player) => !player.onCourt).length;
    if (subOutChoice(benchCount) === "modal") {
      setSubOutModalId(courtPlayerId);
      return;
    }
    setSubbingInId(null);
    setSubbingOutId((prev: string | null) =>
      prev === courtPlayerId ? null : courtPlayerId
    );
  };

  const handleBenchSubClick = (benchPlayerId: string) => {
    if (subbingOutId) {
      performSwap(subbingOutId, benchPlayerId);
      return;
    }
    if (!courtIsFull) {
      movePlayerLineupStatus(benchPlayerId, true);
      return;
    }
    setSubbingOutId(null);
    setSubbingInId((prev: string | null) =>
      prev === benchPlayerId ? null : benchPlayerId
    );
  };

  const addPlayer = (toCourt: boolean) => {
    const trimmedName = newName.trim();
    const trimmedNum = newNumber.trim();
    if (!trimmedName && !trimmedNum) return;
    const placeOnCourt = toCourt && !courtIsFull;
    const id = `p${Date.now()}`;
    const nextPlayers = [
      ...players,
      {
        id,
        number: trimmedNum || String(players.length + 1),
        name: trimmedName || `Player ${trimmedNum || players.length + 1}`,
        onCourt: placeOnCourt,
        positionCode: "",
      },
    ];
    applyLineup(nextPlayers, rotation);
    setNewNumber("");
    setNewName("");
  };

  const updatePlayer = (id: string, field: "number" | "name" | "positionCode", value: string) => {
    const nextValue = field === "positionCode" ? normalizePositionCode(value) : value;
    setPlayers((prev: Player[]) =>
      prev.map((p: Player) => (p.id === id ? { ...p, [field]: nextValue } : p))
    );
    if (field !== "positionCode") return;
    if (nextValue === "L") {
      setPlayers((prev: Player[]) =>
        prev.map((player: Player) =>
          player.id !== id && normalizePositionCode(player.positionCode) === "L"
            ? { ...player, positionCode: "" }
            : player
        )
      );
      const nextRotation = designateLibero(rotation, id);
      setRotation(nextRotation);
      rememberStartingRotation(lineupSetId, nextRotation);
      return;
    }
    if (rotation.liberoId === id) {
      const nextRotation = designateLibero(rotation, null);
      setRotation(nextRotation);
      rememberStartingRotation(lineupSetId, nextRotation);
    }
  };

  const removePlayer = (id: string) => {
    if (players.length <= 1) return;
    const nextPlayers = players.filter((p: Player) => p.id !== id);
    applyLineup(nextPlayers, removePlayerFromRotation(rotation, players, id));
    if (subbingOutId === id) setSubbingOutId(null);
    if (subbingInId === id) setSubbingInId(null);
  };

  const csvText = useMemo<string>(() => {
    const header =
      "Player,#,Status,Kills,Attack Errors,In-Play,Total Attempts,Hit %,Assists,Digs,BLK,BA,BE,BLK Tot,BLK +/-,SR3,SR2,SR1,SRE,Rec Att,Pass Rtg,Serve In-Play,Aces,Serve Errors,Serve %";
    const lines = players.map((p: Player) => {
      const line = getPlayerLineForView(p.id, "match");
      const ta = totalAttempts(line);
      const pct = formatHitPct(line.kills, line.errors, ta);
      const passRating = formatPassRating(line);
      const servePct = formatServePct(line.aces, line.serveInPlay, line.serveErrors);
      const safeName = p.name.includes(",") ? `"${p.name}"` : p.name;
      const status = p.onCourt ? "On Court" : "Bench";
      return `${safeName},${p.number},${status},${line.kills},${line.errors},${line.inPlay},${ta},${pct},${line.assists},${line.digs},${line.blocks},${line.blockAssists},${line.blockErrors},${formatBlockTotal(line)},${formatBlockDelta(line)},${line.sr3},${line.sr2},${line.sr1},${line.sre},${receiveAttempts(line)},${passRating},${line.serveInPlay},${line.aces},${line.serveErrors},${servePct}`;
    });
    const matchTotals = sumLines(
      players.map((p: Player) => getPlayerLineForView(p.id, "match"))
    );
    const totalTa = totalAttempts(matchTotals);
    const totalPct = formatHitPct(
      matchTotals.kills,
      matchTotals.errors,
      totalTa
    );
    const totalPassRating = formatPassRating(matchTotals);
    const totalServePct = formatServePct(
      matchTotals.aces,
      matchTotals.serveInPlay,
      matchTotals.serveErrors
    );
    lines.push(
      `TEAM TOTAL,,,${matchTotals.kills},${matchTotals.errors},${matchTotals.inPlay},${totalTa},${totalPct},${matchTotals.assists},${matchTotals.digs},${matchTotals.blocks},${matchTotals.blockAssists},${matchTotals.blockErrors},${formatBlockTotal(matchTotals)},${formatBlockDelta(matchTotals)},${matchTotals.sr3},${matchTotals.sr2},${matchTotals.sr1},${matchTotals.sre},${receiveAttempts(matchTotals)},${totalPassRating},${matchTotals.serveInPlay},${matchTotals.aces},${matchTotals.serveErrors},${totalServePct}`
    );
    return `# ${matchLabel}\n# #@$!& ${swearCount}\n${header}\n${lines.join("\n")}`;
  }, [players, stats, matchLabel, swearCount]);

  const copyCsv = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(csvText).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const fallbackImportSet = (): ImportSetId => (activeView === "match" ? "set1" : activeView);

  const onImportFile = (event: { target: HTMLInputElement }) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setImportPlan(parseStatImport(text, players, fallbackImportSet()));
    };
    reader.onerror = () => {
      setImportPlan({
        bySet: {},
        sets: [],
        matched: [],
        issues: [{ row: 1, message: "Couldn't read that file." }],
        totals: { kills: 0, errors: 0, blocks: 0, blockAssists: 0, blockErrors: 0, aces: 0 },
      });
    };
    reader.readAsText(file);
  };

  const saveImportBackup = () => {
    try {
      window.localStorage.setItem(
        IMPORT_BACKUP_KEY,
        JSON.stringify({ matchLabel, activeView, players, stats, history, swearCount, scores, rotation })
      );
      setHasImportBackup(true);
    } catch {
      // the sheet itself remains the working copy
    }
  };

  const applyImport = (source?: ImportPlan | ImportPlan[]) => {
    const plans = Array.isArray(source)
      ? source
      : source && typeof source === "object" && "matched" in source
        ? [source]
        : importPlan
          ? [importPlan]
          : [];
    if (plans.length === 0 || plans.every((plan) => plan.matched.length === 0)) return;
    saveImportBackup();
    const replacesStats = plans.some((plan) => plan.sets.some((setId: ImportSetId) => hasSetStats(setId)));
    let nextStats: StatsBySet = { ...stats };
    let nextHistory = history;
    for (const plan of plans) {
      for (const setId of plan.sets) {
        const rows = plan.bySet[setId];
        if (!rows) continue;
        const setMap = { ...(nextStats[setId] ?? {}) };
        for (const [playerId, line] of Object.entries(rows)) {
          setMap[playerId] = { ...EMPTY_LINE, ...(line as ImportedLine) };
        }
        nextStats = { ...nextStats, [setId]: setMap };
      }
      nextHistory = nextHistory.filter((entry: HistoryEntry) => {
        const rows = plan.bySet[entry.setId];
        return !rows || rows[entry.playerId] == null;
      });
    }
    const nextTally = replacesStats ? 0 : swearCount;
    setStats(nextStats);
    setHistory(nextHistory);
    setSwearCount(nextTally);
    persistGame({ stats: nextStats, history: nextHistory, swearCount: nextTally });
    if (plans.length === 1 && plans[0].sets.length === 1) setActiveView(plans[0].sets[0]);
    setImportPlan(null);
    const summary = describeImport(plans);
    const note = `Imported ${summary.matches} ${summary.matches === 1 ? "match" : "matches"}, ${summary.players} ${summary.players === 1 ? "player" : "players"} into Match History.`;
    setSettingsNote(note);
    setMatchHistory((prev) => [
      ...prev,
      {
        id: `m${Date.now()}`,
        label: matchLabel,
        importedAt: new Date().toISOString(),
        playerCount: summary.players,
        matchCount: summary.matches,
      },
    ]);
  };

  const restoreImportBackup = () => {
    try {
      const raw = window.localStorage.getItem(IMPORT_BACKUP_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Record<string, unknown>;
      if (typeof saved.matchLabel === "string") setMatchLabel(saved.matchLabel);
      if (typeof saved.activeView === "string") setActiveView(saved.activeView as SetView);
      if (Array.isArray(saved.players)) {
        const restored = migrateSavedPlayers(saved.players);
        const restoredRotation = sanitizeRotation(saved.rotation, restored);
        setPlayers(syncStartingSix(restoredRotation, restored));
        setRotation(restoredRotation);
      }
      let restoredStats = stats;
      if (saved.stats && typeof saved.stats === "object") {
        restoredStats = createEmptyStats();
        const rec = saved.stats as Record<string, Record<string, unknown>>;
        for (const sid of SET_IDS) {
          const setMap = rec[sid] && typeof rec[sid] === "object" ? rec[sid] : {};
          for (const pid of Object.keys(setMap)) restoredStats[sid][pid] = sanitizeLine(setMap[pid]);
        }
        setStats(restoredStats);
      }
      const restoredHistory = sanitizeHistory(saved.history);
      const restoredTally =
        typeof saved.swearCount === "number" && Number.isFinite(saved.swearCount) && saved.swearCount >= 0
          ? Math.floor(saved.swearCount)
          : swearCount;
      const restoredScores = saved.scores !== undefined ? sanitizeScores(saved.scores) : scores;
      const restoredLabel = typeof saved.matchLabel === "string" ? saved.matchLabel : matchLabel;
      const restoredView = typeof saved.activeView === "string" ? (saved.activeView as SetView) : activeView;
      const restoredPlayers = Array.isArray(saved.players) ? migrateSavedPlayers(saved.players) : players;
      const restoredRotation = sanitizeRotation(saved.rotation ?? rotation, restoredPlayers);
      const syncedPlayers = syncStartingSix(restoredRotation, restoredPlayers);
      setPlayers(syncedPlayers);
      setHistory(restoredHistory);
      setSwearCount(restoredTally);
      setScores(restoredScores);
      setRotation(restoredRotation);
      if (saved.startingRotations) {
        setStartingRotations(sanitizeStartingRotations(saved.startingRotations, syncedPlayers, restoredRotation));
      }
      persistGame({
        stats: restoredStats,
        history: restoredHistory,
        swearCount: restoredTally,
        matchLabel: restoredLabel,
        activeView: restoredView,
        players: syncedPlayers,
        scores: restoredScores,
        rotation: restoredRotation,
      });
      window.localStorage.removeItem(IMPORT_BACKUP_KEY);
      setHasImportBackup(false);
    } catch {
      // leave the current sheet in place
    }
  };

  const reportRecordingFailure = (stage: string, error: unknown) => {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const memory = /memory|allocate|out of memory|oom/i.test(message);
    const summary = memory
      ? `${stage}: this device ran out of memory. Try a shorter clip.`
      : `${stage}: ${message}`;
    const detail = [
      `stage: ${stage}`,
      `message: ${message}`,
      `model: ${isIosDevice() ? "onnx-community/whisper-tiny.en" : "onnx-community/whisper-base.en"}`,
      `userAgent: ${navigator.userAgent}`,
      `wasm: ${typeof WebAssembly}`,
      `sharedArrayBuffer: ${typeof SharedArrayBuffer}`,
      `webgpu: ${"gpu" in navigator}`,
    ].join("\n");
    setRecordingNote(summary);
    setRecordingDetail(detail);
  };

  const onRecordingFile = (event: { target: HTMLInputElement }) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (typeof WebAssembly !== "object") {
      reportRecordingFailure(
        "load runtime",
        new Error("This browser has no WebAssembly or WebGPU. Try a shorter clip on a newer phone.")
      );
      return;
    }
    const audioContext = createRecordingContext();
    setRecordingReview(null);
    setRecordingDetail(null);
    setRecordingNote("Reading the recording…");
    const reader = new FileReader();
    reader.onerror = () => reportRecordingFailure("decode audio", reader.error ?? new Error("Couldn't read that file."));
    reader.onload = () => {
      void (async () => {
        try {
          const bytes = reader.result;
          if (!(bytes instanceof ArrayBuffer)) throw new Error("Couldn't read that file.");
          const audio = await decodeRecording(bytes, audioContext ?? undefined);
          await audioContext?.close().catch(() => undefined);
          const preferred = isIosDevice() ? "onnx-community/whisper-tiny.en" : "onnx-community/whisper-base.en";
          await runTranscription(audio, preferred, !isIosDevice());
        } catch (error) {
          reportRecordingFailure("decode audio", error);
        }
      })();
    };
    reader.readAsArrayBuffer(file);
  };

  const runTranscription = async (audio: Float32Array, modelId: string, allowTinyFallback: boolean) => {
    recordingWorkerRef.current?.terminate();
    recordingWorkerRef.current = null;
    const handle = (message: {
      type?: string;
      stage?: string;
      info?: { status?: string; progress?: number; total?: number; file?: string };
      index?: number;
      total?: number;
      chunks?: { text: string; start: number }[];
      message?: string;
    }) => {
      if (message.type === "progress" && message.info) {
        const info = message.info;
        if (info.file && typeof info.total === "number") modelFilesRef.current[info.file] = info.total;
        if (info.status === "progress" && typeof info.progress === "number") {
          setRecordingNote(`Downloading model ${Math.round(info.progress)}%`);
        }
        return;
      }
      if (message.type === "chunk") {
        setRecordingNote(`Transcribing ${message.index ?? 1}/${message.total ?? 1}`);
        return;
      }
      if (message.type === "error") {
        const raw = message.message ?? "Transcription failed.";
        if (allowTinyFallback && modelId !== "onnx-community/whisper-tiny.en") {
          setRecordingNote("The larger model failed. Retrying with the smaller model…");
          void runTranscription(audio.slice(), "onnx-community/whisper-tiny.en", false);
          return;
        }
        reportRecordingFailure(message.stage || "transcribe", new Error(raw));
        return;
      }
      if (message.type !== "done" || !message.chunks) return;
      const calls: ReviewCall[] = [];
      const skipped: { start: number; text: string }[] = [];
      const transcript = message.chunks.map((chunk) => chunk.text).join(" ");
      const swears = countSwears(transcript);
      for (const chunk of message.chunks) {
        const sentences = splitSentences(chunk.text);
        const pieces = sentences.length > 0 ? sentences : [chunk.text];
        for (const sentence of pieces) {
          const shown = withoutSwears(sentence).replace(/\s+/g, " ").trim();
          const hits = parseVoice(sentence, players);
          if (hits.length === 0) {
            const need = voiceNeedNumber(sentence);
            skipped.push({
              start: chunk.start,
              text: need ? `${shown || "…"} (${voiceNeedMessage(need)})` : shown || "…",
            });
            continue;
          }
          for (const hit of hits) {
            calls.push({
              id: `${chunk.start}-${calls.length}-${hit.player.id}-${hit.key}`,
              checked: true,
              start: chunk.start,
              playerId: hit.player.id,
              stat: hit.key,
              phrase: shown || "…",
            });
          }
        }
      }
      const modelBytes = Object.values(modelFilesRef.current).reduce((sum, size) => sum + size, 0);
      setRecordingDetail(null);
      setRecordingNote(null);
      setRecordingReview({
        calls,
        skipped,
        targetSet: activeView === "match" ? "set1" : activeView,
        modelBytes,
        seconds: (performance.now() - recordingStartedRef.current) / 1000,
        transcript: withoutSwears(transcript).replace(/\s+/g, " ").trim(),
        swears,
      });
    };

    modelFilesRef.current = {};
    recordingStartedRef.current = performance.now();
    setRecordingNote(`Downloading model ${modelId.endsWith("tiny.en") ? "(small)" : ""}`.trim());
    const startWorker = () => {
      const worker = new Worker(new URL("./transcribe.worker.ts", import.meta.url), { type: "module" });
      recordingWorkerRef.current = worker;
      worker.onmessage = (event: MessageEvent) => handle(event.data);
      worker.onerror = () => {
        worker.terminate();
        recordingWorkerRef.current = null;
        void runOnMain();
      };
      const copy = new Float32Array(audio);
      worker.postMessage({ audio: copy, modelId }, [copy.buffer]);
    };
    const runOnMain = async () => {
      try {
        setRecordingNote("Loading the speech model on this page…");
        const { transcribePcm } = await import("./transcribeCore");
        await transcribePcm(audio, modelId, handle);
      } catch (error) {
        reportRecordingFailure("load runtime", error);
      }
    };
    try {
      startWorker();
    } catch (error) {
      void runOnMain().catch(() => reportRecordingFailure("load runtime", error));
    }
  };

  const applyRecording = () => {
    if (!recordingReview) return;
    const chosen = recordingReview.calls.filter((call) => call.checked);
    const target = recordingReview.targetSet;
    const swearAdd = recordingReview.swears;
    if (chosen.length === 0 && swearAdd <= 0) {
      setRecordingNote("No stats selected to add.");
      setRecordingReview(null);
      return;
    }
    const known = new Set(players.map((player: Player) => player.id));
    const result = applyCallsToStats(stats, chosen, target, known);
    setStats(result.stats);
    if (swearAdd > 0) setSwearCount((count) => count + swearAdd);
    if (result.applied.length > 0) {
      setHistory((prev: HistoryEntry[]) => {
        const added: HistoryEntry[] = result.applied.map((call) => {
          const player = players.find((item: Player) => item.id === call.playerId);
          return {
            setId: target,
            playerId: call.playerId,
            stat: call.stat,
            playerLabel: player ? playerTag(player) : call.playerId,
          };
        });
        if (swearAdd > 0) added[added.length - 1] = { ...added[added.length - 1], swears: swearAdd };
        return [...prev, ...added];
      });
    }
    setActiveView(target);
    setRecordingReview(null);
    let backupNote = "";
    try {
      window.localStorage.setItem(
        IMPORT_BACKUP_KEY,
        JSON.stringify({ matchLabel, activeView, players, stats, history, swearCount, scores, rotation })
      );
      setHasImportBackup(true);
    } catch {
      backupNote = " Undo backup could not be saved.";
      setRecordingDetail(
        `stage: save backup\nmessage: localStorage rejected the undo backup\nstats were still added`
      );
    }
    const label = SET_LABELS[target] ?? "Set 1";
    if (result.applied.length > 0) {
      setRecordingNote(
        `Added ${result.applied.length} ${result.applied.length === 1 ? "stat" : "stats"} to ${label}.${backupNote}`
      );
    } else if (swearAdd <= 0) {
      setRecordingNote(`Couldn't match those calls to the roster.${backupNote}`);
    } else {
      setRecordingNote(backupNote.trim() ? backupNote.trim() : null);
    }
  };

  const hasSetStats = (sid: SetId): boolean => {
    const totals = sumLines(
      players.map((p: Player) => getLine(stats[sid], p.id))
    );
    return (
      totals.kills > 0 ||
      totals.errors > 0 ||
      totals.inPlay > 0 ||
      totals.assists > 0 ||
      totals.digs > 0 ||
      totals.blocks > 0 ||
      totals.blockAssists > 0 ||
      totals.blockErrors > 0 ||
      totals.sr > 0 ||
      totals.sr3 > 0 ||
      totals.sr2 > 0 ||
      totals.sr1 > 0 ||
      totals.sre > 0 ||
      totals.aces > 0 ||
      totals.serveInPlay > 0 ||
      totals.serveErrors > 0
    );
  };

  const playedSets = SET_IDS.filter((sid: SetId) => hasSetStats(sid));

  const lastEntry = history.length > 0 ? history[history.length - 1] : null;

  const boxScoreRows: TableCell[][] = players.map((p: Player) => {
    const line = getPlayerLineForView(p.id, activeView);
    const ta = totalAttempts(line);
    const pct = formatHitPct(line.kills, line.errors, ta);
    const tone = hitPctTone(line.kills, line.errors, ta);
    return [
      p.number ? `#${p.number}` : "-",
      p.onCourt ? p.name : `${p.name} (Bench)`,
      String(line.kills),
      String(line.errors),
      String(ta),
      tone ? { text: pct, tone } : pct,
      String(line.assists),
      String(line.digs),
      String(line.blocks),
      String(line.blockAssists),
      String(line.blockErrors),
      formatBlockTotal(line),
      formatBlockDelta(line),
      String(line.sr3),
      String(line.sr2),
      String(line.sr1),
      String(line.sre),
      String(receiveAttempts(line)),
      formatPassRating(line),
      String(line.serveInPlay),
      String(line.aces),
      String(line.serveErrors),
      formatServePct(line.aces, line.serveInPlay, line.serveErrors),
    ];
  });

  const totalTone = hitPctTone(
    viewTotals.kills,
    viewTotals.errors,
    viewAttempts
  );
  boxScoreRows.push([
    "",
    "Team Total",
    String(viewTotals.kills),
    String(viewTotals.errors),
    String(viewAttempts),
    totalTone ? { text: viewHitPct, tone: totalTone } : viewHitPct,
    String(viewTotals.assists),
    String(viewTotals.digs),
    String(viewTotals.blocks),
    String(viewTotals.blockAssists),
    String(viewTotals.blockErrors),
    formatBlockTotal(viewTotals),
    formatBlockDelta(viewTotals),
    String(viewTotals.sr3),
    String(viewTotals.sr2),
    String(viewTotals.sr1),
    String(viewTotals.sre),
    String(viewReceiveAttempts),
    viewPassRating,
    String(viewTotals.serveInPlay),
    String(viewTotals.aces),
    String(viewTotals.serveErrors),
    viewServePct,
  ]);

  const boardRowStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns:
      "minmax(140px, 1.3fr) minmax(120px, 1.5fr) minmax(120px, 1.4fr) minmax(120px, 1.4fr) minmax(120px, 1.4fr) minmax(64px, 0.7fr)",
    gap: 8,
    alignItems: "center",
    padding: "10px 6px",
    borderBottom: `1px solid ${theme.border.subtle}`,
  };

  const categoryButtonStyle = (): CSSProperties => ({
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    padding: "4px 2px",
    minHeight: 44,
    width: "100%",
    borderRadius: theme.radius.md,
    cursor: isMatchView ? "not-allowed" : "pointer",
    opacity: isMatchView ? 0.55 : 1,
    fontFamily: theme.font.family,
    transition: `background ${theme.motion.hover} ${theme.motion.easing}`,
  });

  const inlineActionStyle = (highlighted: boolean): CSSProperties => ({
    padding: "3px 8px",
    borderRadius: theme.radius.sm,
    border: `1px solid ${highlighted ? club.primaryColor : club.secondaryColor}`,
    background: highlighted ? `${club.primaryColor}22` : theme.bg.base,
    color: highlighted ? theme.text.primary : theme.text.secondary,
    fontSize: theme.font.caption.fontSize,
    fontWeight: theme.weight.semibold,
    cursor: "pointer",
    fontFamily: theme.font.family,
  });

  const benchRowStyle = (highlighted: boolean): CSSProperties => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "10px 12px",
    borderRadius: theme.radius.md,
    border: `1px solid ${highlighted ? theme.border.focus : theme.border.default}`,
    background: highlighted ? theme.fill.accentSubtle : theme.bg.subtle,
    flexWrap: "wrap",
  });

  const rosterRowStyle: CSSProperties = {
    display: "grid",
    gridTemplateColumns: "82px minmax(0, 1fr) 108px auto auto",
    gap: 8,
    alignItems: "end",
    marginBottom: 8,
  };

  const renderBoardColHead = (kind: StatMenuKind) => {
    const menu = STAT_MENUS[kind];
    return (
      <div className={`av-col-head av-col-head-${kind}`}>
        <span className="av-col-head-acronym">{menu.acronym}</span>
        <span className="av-col-head-full">{menu.label}</span>
      </div>
    );
  };

  const renderCategoryButton = (player: Player, kind: StatMenuKind, line: StatLine) => {
    const menu = STAT_MENUS[kind];
    const open = statMenu?.kind === kind && statMenu.playerId === player.id;
    return (
      <button
        type="button"
        disabled={isMatchView}
        className={`av-tap av-stat-btn av-stat-btn-${kind}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${menu.label} for ${player.name}`}
        onClick={(event) => toggleStatMenu(kind, player.id, event.currentTarget, 280)}
        title={`${menu.label}: ${categorySummary(kind, line)}`}
        style={categoryButtonStyle()}
      >
        <span className="av-stat-acronym">{menu.acronym}</span>
        <span className="av-stat-full">{menu.label}</span>
        <span
          className="av-stat-summary"
          style={{
            fontFamily: theme.font.mono,
            fontSize: theme.font.caption.fontSize,
            textAlign: "center",
          }}
        >
          {categoryShortSummary(kind, line)}
        </span>
      </button>
    );
  };

  const saveVolleyballPdf = () => {
    const columns = ["#", "Player", "K", "E", "TA", "Hit %", "Ast", "Dig", "BLK", "BA", "BE", "Tot", "+/-", "SR3", "SR2", "SR1", "SRE", "Rec", "Pass", "In", "Ace", "SE", "Srv %"];
    const tableFor = (title: string, view: SetView): PdfTable => {
      const totals = sumLines(players.map((p: Player) => getPlayerLineForView(p.id, view)));
      const cells = (line: StatLine, name: string, number: string): string[] => {
        const ta = totalAttempts(line);
        return [
          number,
          name,
          String(line.kills),
          String(line.errors),
          String(ta),
          formatHitPct(line.kills, line.errors, ta),
          String(line.assists),
          String(line.digs),
          String(line.blocks),
          String(line.blockAssists),
          String(line.blockErrors),
          formatBlockTotal(line),
          formatBlockDelta(line),
          String(line.sr3),
          String(line.sr2),
          String(line.sr1),
          String(line.sre),
          String(receiveAttempts(line)),
          formatPassRating(line),
          String(line.serveInPlay),
          String(line.aces),
          String(line.serveErrors),
          formatServePct(line.aces, line.serveInPlay, line.serveErrors),
        ];
      };
      const rows = players.map((p: Player) =>
        cells(
          getPlayerLineForView(p.id, view),
          p.onCourt ? p.name : `${p.name} (Bench)`,
          p.number ? `#${p.number}` : "\u2014"
        )
      );
      rows.push(cells(totals, "Team Total", ""));
      return { title, columns, rows };
    };
    const matchTotals = sumLines(players.map((p: Player) => getPlayerLineForView(p.id, "match")));
    const matchTa = totalAttempts(matchTotals);
    const opponent = opponentFromLabel(matchLabel, club.clubName);
    const filename = pdfFilename("volleyball", opponent);
    const summaryScore = `Kills ${matchTotals.kills} \u00b7 Hit % ${formatHitPct(matchTotals.kills, matchTotals.errors, matchTa)} \u00b7 Digs ${matchTotals.digs} \u00b7 Aces ${matchTotals.aces}`;
    const pdfScore = hasRecordedScore(scores) ? `${formatMatchScoreLine(scores)} \u00b7 ${summaryScore}` : summaryScore;
    const connectionTable = (title: string, view: SetView): PdfTable | null => {
      const rows = volleyballConnections(history, view).map((item) => [
        `${connectionPlayerLabel(item.fromId, players, history)} -> ${connectionPlayerLabel(item.toId, players, history)}`,
        String(item.count),
      ]);
      if (rows.length === 0) return null;
      return { title, columns: ["Setter -> Hitter", "Kills"], rows, emphasizeLastRow: false };
    };
    const matchConnections = connectionTable("Setter -> Hitter - Match", "match");
    const setConnections = playedSets
      .map((sid: SetId) => connectionTable(`Setter -> Hitter - ${SET_LABELS[sid]}`, sid))
      .filter((table): table is PdfTable => table !== null);
    void saveStatPdf({
      filename,
      sportLabel: "Volleyball",
      clubName: club.clubName,
      opponent,
      score: pdfScore,
      primaryColor: club.primaryColor,
      secondaryColor: club.secondaryColor,
      tables: [
        tableFor("Match total", "match"),
        ...playedSets.map((sid: SetId) => tableFor(SET_LABELS[sid], sid)),
        ...(matchConnections ? [matchConnections, ...setConnections] : []),
      ],
    })
      .then((how) => setPdfNote(how === "shared" ? "Share sheet opened." : `PDF saved to your device. ${filename}`))
      .catch(() => setPdfNote("Couldn't save the PDF."));
  };

  const updateClubName = (name: string) => {
    setClub((prev) => {
      setMatchLabel((label) =>
        label === matchLabelFor(prev.clubName) || label === "AV Impact vs. Opponent"
          ? matchLabelFor(name)
          : label
      );
      return { ...prev, clubName: name, updatedAt: new Date().toISOString() };
    });
  };

  const updateClubColors = (primary: string, secondary: string) => {
    setClub((prev) => ({
      ...prev,
      primaryColor: primary,
      secondaryColor: secondary,
      updatedAt: new Date().toISOString(),
    }));
  };

  const onClubLogo = (file: File) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const max = 192;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const logoDataUrl = canvas.toDataURL("image/jpeg", 0.82);
      setClub((prev) => ({ ...prev, logoDataUrl, updatedAt: new Date().toISOString() }));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      setSettingsError("That image could not be read.");
    };
    image.src = url;
  };

  const onSettingsImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const read = readMatchFile(text, players, fallbackImportSet());
      if (read.error || read.plans.length === 0) {
        setPendingPlans(null);
        setSettingsNote(null);
        setSettingsError(read.error || "No stat rows matched the roster.");
        return;
      }
      setSettingsError(null);
      setPendingPlans(read.plans);
    };
    reader.onerror = () => setSettingsError("Couldn't read that file.");
    reader.readAsText(file);
  };

  const confirmSettingsImport = () => {
    if (!pendingPlans) return;
    applyImport(pendingPlans);
    setPendingPlans(null);
    setScreen("sheet");
  };

  const subOutPlayer = players.find((player: Player) => player.id === subOutModalId) ?? null;

  return (
    <Page
      title="Impact Stats"
      summary={
        sport === "basketball"
          ? "Five on the court. Everyday stats sit in the first row, then free throws, steals, blocks, and turnovers."
          : "One-tap live stat sheet for attacking, defense, serve receive, and serving, with a strict 6-player on-court lineup separated from the bench."
      }
      width="wide"
      style={{
        ["--club-primary" as string]: club.primaryColor,
        ["--club-secondary" as string]: club.secondaryColor,
        ["--accent" as string]: club.primaryColor,
        ["--border-focus" as string]: club.primaryColor,
      }}
      brand={
        <>
          <div className="app-brand">
            <ClubBadge club={club} size={48} />
            <div>
              <h1>Impact Stats</h1>
              <p className="club-name">{club.clubName.trim() || "Home Club"}</p>
            </div>
          </div>
          <div className="app-toolbar">
            <label className="sport-switch">
              <span className="sport-switch-kicker">Sport</span>
              <select
                aria-label="Sport"
                value={sport}
                onChange={(event) => {
                  const next = event.target.value;
                  if (next === "volleyball" || next === "basketball") setSport(next);
                }}
              >
                <option value="volleyball">Volleyball</option>
                <option value="basketball">Basketball</option>
              </select>
            </label>
            <nav className="app-tabs" aria-label="App sections">
              <button type="button" aria-pressed={screen === "sheet"} onClick={() => setScreen("sheet")}>Sheet</button>
              <button type="button" aria-pressed={screen === "settings"} onClick={() => setScreen("settings")}>Settings</button>
            </nav>
          </div>
          <p className="page-summary">
            {sport === "basketball"
              ? "Five on the court. Everyday stats sit in the first row, then free throws, steals, blocks, and turnovers."
              : "One-tap live stat sheet for attacking, defense, serve receive, and serving, with a strict 6-player on-court lineup separated from the bench."}
          </p>
        </>
      }
    >
      <style>{`
        .av-print-only {
          display: none;
        }
        @media (orientation: landscape) and (max-width: 1100px) {
          .av-print-scroll {
            overflow-x: visible !important;
          }
          .av-board {
            min-width: 0 !important;
          }
          .av-board-row {
            grid-template-columns: minmax(112px, 1.5fr) minmax(0, 1.4fr) minmax(0, 1.3fr) minmax(0, 1.3fr) minmax(0, 1.3fr) minmax(34px, 0.55fr) !important;
            gap: 3px !important;
            padding: 2px 2px !important;
            margin-bottom: 2px !important;
          }
          .av-board-row > div:first-child {
            display: flex !important;
            align-items: center !important;
            gap: 3px !important;
            min-width: 0 !important;
          }
          .av-board-row > div:first-child > div {
            margin-top: 0 !important;
            min-width: 0 !important;
          }
          .av-board-row > div:first-child > div:first-child {
            flex: 1 1 auto !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
          }
          .av-board-row > div:first-child div {
            font-size: 11px !important;
            line-height: 1.15 !important;
          }
          .av-board-row > div:first-child button {
            font-size: 10px !important;
            padding: 2px 5px !important;
          }
          .av-board-row > div:last-child div {
            font-size: 11px !important;
          }
          .av-group-4 {
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
            gap: 3px !important;
          }
          .av-group-4,
          .av-group-3 {
            gap: 2px !important;
          }
          .av-group-3 {
            grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
            padding-left: 3px !important;
          }
          .av-group-2 {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
            gap: 2px !important;
            padding-left: 3px !important;
          }
          .av-tap {
            min-height: 30px !important;
            padding: 1px 0 !important;
            gap: 0 !important;
          }
          .av-tap span {
            font-size: 10px !important;
            line-height: 1.1 !important;
          }
          .av-metrics-wrap,
          .av-live-text {
            display: none !important;
          }
          .av-section-reset button {
            padding: 2px 6px !important;
            font-size: 11px !important;
            min-height: 26px !important;
          }
          .av-controls-row {
            display: flex !important;
            align-items: center !important;
            gap: 6px !important;
            margin-top: 2px !important;
          }
          .av-set-picker {
            flex: 1 1 auto !important;
            margin-top: 0 !important;
            gap: 4px !important;
          }
          .av-set-picker button {
            min-height: 28px !important;
            font-size: 11px !important;
            padding: 2px 3px !important;
            border-width: 1px !important;
          }
          .av-undo-wrap {
            flex: 0 0 auto !important;
            margin-top: 0 !important;
          }
          .av-undo-wrap button {
            min-height: 28px !important;
            padding: 2px 8px !important;
            font-size: 11px !important;
          }
          .av-board-scroll {
            margin-top: 2px !important;
          }
          .av-voice-hint {
            display: none !important;
          }
          .av-voice-status {
            margin-top: 1px !important;
            font-size: 9px !important;
            line-height: 1.1 !important;
          }
          .av-mic-indicator {
            max-width: 84px !important;
            min-height: 26px !important;
            padding: 1px 6px !important;
            font-size: 10px !important;
          }
          .av-mic-prefix {
            display: none !important;
          }
          .av-board-header {
            padding: 1px 2px !important;
            margin-bottom: 1px !important;
            font-size: 10px !important;
          }
          .av-volley-board .av-col-head {
            padding: 1px 3px 2px !important;
            min-height: 16px;
          }
          .av-volley-board .av-col-head-full {
            font-size: 9px !important;
          }
        }
        @media (orientation: landscape) and (max-width: 1100px) and (max-height: 500px) {
          h1,
          h1 + p,
          h1 + div,
          .app-brand,
          .app-toolbar,
          .app-tabs,
          .sport-switch,
          .page-summary {
            display: none !important;
          }
          .av-top-section h2 ~ p,
          .av-top-section h2 ~ div:not(:has(button)):not(:has(.av-controls-row)),
          .av-top-section h3 ~ p,
          .av-top-section h3 ~ div:not(:has(button)):not(:has(.av-controls-row)) {
            display: none !important;
          }
          .av-top-section h2,
          .av-top-section h3 {
            font-size: 14px !important;
            margin: 0 !important;
          }
          .av-top-section h2 .av-scoreboard {
            gap: 4px !important;
            font-size: 12px !important;
          }
          .av-top-section h2 .av-score-btn {
            min-width: 22px !important;
            min-height: 22px !important;
            font-size: 13px !important;
          }
          .av-top-section h2 .av-score-value {
            min-width: 1.1em !important;
            font-size: 14px !important;
          }
          .av-top-section h2 .av-score-name {
            font-size: 11px !important;
          }
          .av-top-section h2 .av-court-header {
            gap: 6px !important;
          }
          .av-top-section h2 .av-win-pill {
            min-height: 20px !important;
            min-width: 2.2em !important;
            padding: 1px 5px !important;
            font-size: 10px !important;
          }
          .av-board-row > div:first-child div {
            font-size: 10px !important;
          }
        }
      `}</style>
      {screen === "settings" ? (
        <>
          <SettingsScreen
            club={club}
            history={matchHistory}
            importNote={settingsNote}
            importError={settingsError}
            onClubName={updateClubName}
            onColors={updateClubColors}
            onResetBranding={() =>
              setClub((prev) => ({
                ...prev,
                primaryColor: DEFAULT_CLUB.primaryColor,
                secondaryColor: DEFAULT_CLUB.secondaryColor,
                updatedAt: new Date().toISOString(),
              }))
            }
            onLogo={onClubLogo}
            onRemoveLogo={() =>
              setClub((prev) => ({ ...prev, logoDataUrl: null, updatedAt: new Date().toISOString() }))
            }
            onImportFile={onSettingsImport}
          />
          {pendingPlans ? (
            <div className="av-modal-back" role="presentation">
              <div className="av-modal" role="dialog" aria-modal="true" aria-labelledby="import-confirm-title">
                <h2 id="import-confirm-title">Import these stats?</h2>
                <p>
                  {describeImport(pendingPlans).matches} {describeImport(pendingPlans).matches === 1 ? "match" : "matches"},{" "}
                  {describeImport(pendingPlans).players} players. The latest match replaces the live sheet. Every match is added to Match History.
                </p>
                <div className="av-sheet-actions">
                  <button type="button" className="btn btn-primary" onClick={confirmSettingsImport}>Import</button>
                  <button type="button" className="btn btn-quiet" onClick={() => setPendingPlans(null)}>Cancel</button>
                </div>
              </div>
            </div>
          ) : null}
        </>
      ) : sport === "basketball" ? (
        <BasketballSheet club={club} theme={theme} />
      ) : (
      <>
      <div className="av-top-section">
      <Section
        heading={
          <span className="av-court-header">
            <ScoreboardHeading
              homeName={club.clubName.trim() || "My Team"}
              awayName={opponentFromLabel(matchLabel, club.clubName) || "Opponent"}
              home={isMatchView ? setsWon(scores).home : scores[activeView as SetId].home}
              away={isMatchView ? setsWon(scores).away : scores[activeView as SetId].away}
              editable={!isMatchView}
              scoreKind={isMatchView ? "Sets" : undefined}
              onBump={bumpScore}
              homeWinPct={homePct}
              awayWinPct={awayPct}
              winTitle={
                isMatchView
                  ? "Win probability based on sets won and current set points"
                  : `Win probability based on current set points (to ${setTargetFor(activeView as SetId)}, win by 2)`
              }
            />
          </span>
        }
        caption={
          subbingInPlayer
            ? `Subbing in ${playerTag(subbingInPlayer)} — tap Replace on the on-court player coming out.`
            : isMatchView
              ? "Viewing combined match totals across all 5 sets. Switch to Set 1–5 to record live taps."
              : `Recording ${SET_LABELS[activeView]} for ${matchLabel}. Only the ${MAX_ON_COURT} players in the game appear here.`
        }
        actions={
          <div className="av-no-print av-section-reset" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {subbingInPlayer || subbingOutPlayer ? (
              <Button
                label="Cancel Sub"
                variant="quiet"
                onClick={() => {
                  setSubbingInId(null);
                  setSubbingOutId(null);
                }}
              />
            ) : null}
            <Button
              label={isMatchView ? "Reset Match" : `Reset ${SET_LABELS[activeView]}`}
              variant="quiet"
              icon="refresh"
              onClick={resetCurrentSet}
            />
          </div>
        }
      >
        <div className="av-live-text">
        <Text>
          {isMatchView
            ? `Match totals across all sets for ${matchLabel}.`
            : `Live ${SET_LABELS[activeView]} totals for ${matchLabel}.`}
        </Text>
        </div>

        <div className="av-metrics-wrap">
        <Metrics
          metrics={[
            {
              value: `${viewTotals.kills} (${viewHitPct})`,
              label: "Kills & Hit %",
              detail: `${viewAttempts} TA · ${viewTotals.errors} E · ${viewTotals.assists} Ast`,
              tone: totalTone,
            },
            {
              value: `${viewTotals.digs} / ${formatBlockDelta(viewTotals)}`,
              label: "Digs / Blocks",
              detail: `${formatBlockTotal(viewTotals)} tot · ${viewTotals.blocks} BLK · ${viewTotals.blockAssists} BA · ${viewTotals.blockErrors} BE`,
            },
            {
              value: viewPassRating,
              label: "Pass Rating",
              detail:
                viewTotals.sr > 0
                  ? `${viewReceiveAttempts} att · ${viewTotals.sre} SRE · ${viewTotals.sr} unrated`
                  : `${viewReceiveAttempts} att · ${viewTotals.sre} SRE`,
            },
            {
              value: `${viewTotals.aces} / ${viewTotals.serveErrors}`,
              label: "Aces / Serve Err",
              detail: `${viewTotals.serveInPlay} In · Serve ${viewServePct}`,
            },
          ]}
        />
        </div>

        <div className="av-controls-row">
        <div
          className="av-no-print av-set-picker"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr)) minmax(0, 1.6fr)",
            gap: 6,
            marginTop: 14,
          }}
        >
          {(["set1", "set2", "set3", "set4", "set5", "match"] as SetView[]).map((sv: SetView) => {
            const active = activeView === sv;
            return (
              <button
                key={sv}
                type="button"
                onClick={() => setActiveView(sv)}
                style={{
                  minHeight: 40,
                  borderRadius: 8,
                  border: `2px solid ${active ? club.primaryColor : club.secondaryColor}`,
                  background: active ? club.primaryColor : `${club.secondaryColor}22`,
                  color: active ? "#FFFFFF" : theme.text.primary,
                  fontWeight: active ? 800 : 600,
                  fontSize: 13,
                  cursor: "pointer",
                  padding: "4px 6px",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  boxShadow: active ? `0 0 0 2px ${club.primaryColor}55` : "none",
                }}
              >
                {sv === "match" ? "Match Total" : `S-${sv.slice(3)}`}
              </button>
            );
          })}
        </div>

        <div
          className="av-no-print av-undo-wrap"
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: 8,
            marginTop: 8,
          }}
        >
          <div className="av-voice-pair">
          <div className="av-swear-wrap">
            <button
              type="button"
              className="av-swear-chip"
              aria-label="#@$!& tally"
              aria-expanded={swearMenu != null}
              onClick={(event) => {
                if (swearMenu) {
                  setSwearMenu(null);
                  return;
                }
                const rect = event.currentTarget.getBoundingClientRect();
                const menuWidth = 132;
                const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8));
                const below = rect.bottom + 4;
                const top = below + 44 > window.innerHeight ? Math.max(8, rect.top - 44) : below;
                setSwearMenu({ top, left });
              }}
            >
              #@$!& {swearCount}
            </button>
            {swearMenu ? (
              <div
                className="av-swear-menu"
                role="menu"
                aria-label="#@$!& tally actions"
                style={{ top: swearMenu.top, left: swearMenu.left }}
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={swearCount <= 0}
                  onClick={() => {
                    setSwearCount((count) => Math.max(0, count - 1));
                    setSwearMenu(null);
                  }}
                >
                  −1
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (window.confirm("Reset the #@$!& tally to 0?")) {
                      setSwearCount(0);
                      setSwearMenu(null);
                    }
                  }}
                >
                  Reset
                </button>
              </div>
            ) : null}
          </div>
          {voiceOn || !activeMic.fallback ? (
            <span
              className="av-mic-indicator"
              data-active={voiceOn ? "true" : "false"}
              data-kind={activeMic.kind}
              title={activeMic.name}
              aria-label={`Active microphone: ${activeMic.name}`}
            >
              <MicGlyph kind={activeMic.kind} />
              <span className="av-mic-indicator-text">
                <span className="av-mic-prefix">Mic: </span>
                {activeMic.displayName}
              </span>
            </span>
          ) : null}
          <button
            type="button"
            className="av-voice-btn"
            aria-pressed={voiceOn}
            onClick={toggleVoice}
            style={{
              minHeight: 36,
              padding: "4px 12px",
              borderRadius: 8,
              border: `2px solid ${voiceOn ? "#DC2626" : theme.border.default}`,
              background: voiceOn ? "#DC262622" : theme.bg.subtle,
              color: theme.text.primary,
              fontWeight: voiceOn ? 800 : 600,
              fontSize: 13,
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: theme.font.family,
            }}
          >
            {voiceOn ? "● Voice: On" : "Voice: Off"}
          </button>
          </div>
          <Button
            label={
              lastLineupAction === "positions"
                ? "Undo"
                : lastEntry
                  ? `Undo (${lastEntry.playerLabel} ${STAT_LABELS[lastEntry.stat]})`
                  : "Undo"
            }
            variant="primary"
            disabled={!lastEntry && lastLineupAction !== "positions"}
            onClick={undoLast}
          />
        </div>
        <div
          className="av-no-print av-voice-status"
          role="status"
          style={{
            marginTop: 4,
            textAlign: "right",
            fontSize: theme.font.caption.fontSize,
            color: theme.text.secondary,
            fontFamily: theme.font.mono,
            wordBreak: "break-word",
          }}
        >
          {voiceStatus}
          {voiceMicPerm ? ` · ${voiceMicPerm}` : ""}
        </div>
        </div>
        {voiceOn ? (
          <div
            className="av-no-print av-voice-hint"
            style={{
              marginTop: 6,
              textAlign: "right",
              color: theme.text.secondary,
              fontSize: theme.font.caption.fontSize,
            }}
          >
            Listening. Say a player, a category, and a number, like “Mikaela receive 3”, “Bailey block plus one”, “Khloe kill”, or “number 4 dig”. Receive and block need a number. It keeps listening after each stat. Tap buttons still work.
          </div>
        ) : null}
        {voiceToast ? (
          <div
            className="av-no-print av-voice-toast"
            role="status"
            style={{
              position: "fixed",
              bottom: 14,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 2000,
              padding: "8px 16px",
              borderRadius: 999,
              background:
                voiceTone === "ok" ? "#16A34A" : voiceTone === "warn" ? "#B45309" : "#374151",
              color: "#FFFFFF",
              opacity: voiceTone === "info" ? 0.8 : 1,
              fontSize: 14,
              fontWeight: 700,
              maxWidth: "90vw",
              textAlign: "center",
              pointerEvents: "none",
              fontFamily: theme.font.family,
            }}
          >
            {voiceToast}
          </div>
        ) : null}

        <div className="av-rotation-bar av-no-print">
          <button
            type="button"
            className="av-rotate-btn"
            onClick={advanceRotation}
            aria-label="Advance rotation"
          >
            Rotate
          </button>
          <button
            type="button"
            className="av-reset-pos-btn"
            onClick={resetPositions}
            aria-label="Reset Positions"
          >
            Reset Positions
          </button>
          <span className="av-rotation-serve">
            {servingPlayer
              ? `Serve: ${formatOnCourtName(servingPlayer.name)} · Pos 1`
              : "Set rotation positions 1–6"}
          </span>
          <label className="av-libero-pick">
            Libero
            <select
              aria-label="Designated libero"
              value={rotation.liberoId ?? ""}
              onChange={(event) => chooseLibero(event.target.value)}
            >
              <option value="">None</option>
              {players.map((player: Player) => {
                const code = normalizePositionCode(player.positionCode);
                return (
                  <option key={player.id} value={player.id}>
                    {player.number ? `#${player.number} ` : ""}
                    {player.name}
                    {code ? ` · ${code}` : ""}
                  </option>
                );
              })}
            </select>
          </label>
          {designatedLibero ? (
            <span className="av-libero-status">
              {liberoOnCourt
                ? `L ${formatOnCourtName(designatedLibero.name)}${
                    liberoReplaced ? ` for ${formatOnCourtName(liberoReplaced.name)}` : ""
                  }`
                : `L ${formatOnCourtName(designatedLibero.name)} on bench${
                    liberoReplaced ? ` · covers ${formatOnCourtName(liberoReplaced.name)}` : ""
                  }`}
            </span>
          ) : (
            <span className="av-libero-status">No libero designated</span>
          )}
          {canBringLiberoIn ? (
            <button type="button" className="av-libero-btn" onClick={sendLiberoIn}>
              Libero In
            </button>
          ) : null}
          {canTakeLiberoOut ? (
            <button type="button" className="av-libero-btn" onClick={sendLiberoOut}>
              Libero Out
            </button>
          ) : null}
        </div>

        {designatedLibero ? (
          <div className="av-libero-slot av-no-print">
            <div className="av-libero-slot-label">Libero</div>
            {(() => {
              const player = designatedLibero;
              const line = getPlayerLineForView(player.id, activeView);
              const ta = totalAttempts(line);
              const pct = formatHitPct(line.kills, line.errors, ta);
              const pctTone = hitPctTone(line.kills, line.errors, ta);
              const pctColor =
                pctTone === "success"
                  ? theme.text.success
                  : pctTone === "danger"
                    ? theme.text.danger
                    : theme.text.primary;
              return (
                <div
                  className="av-board-row av-libero-row"
                  style={{
                    ...boardRowStyle,
                    background: `${colorFor(player.id)}1F`,
                    borderLeft: `6px solid ${colorFor(player.id)}`,
                    borderRadius: theme.radius.md,
                    marginBottom: 4,
                  }}
                >
                  <div className="av-lineup-id">
                    <div className="av-lineup-name">
                    <div
                      className="av-player-label"
                      style={{
                        fontWeight: theme.weight.semibold,
                        color: theme.text.primary,
                        fontSize: theme.font.body2.fontSize,
                      }}
                    >
                      <span className="av-libero-badge" title="Libero">
                        L
                      </span>
                      <PlayerIdentity
                        number={player.number}
                        name={formatOnCourtName(player.name)}
                        colorIndex={rosterColorIndex(players, player.id)}
                      />
                    </div>
                    {normalizePositionCode(player.positionCode) ? (
                      <div className="av-pos-code">{normalizePositionCode(player.positionCode)}</div>
                    ) : null}
                    </div>
                    <div className="av-lineup-actions">
                      <span className="av-libero-for">
                        {liberoOnCourt && liberoReplaced
                          ? `for ${formatOnCourtName(liberoReplaced.name)}`
                          : liberoReplaced
                            ? `covers ${formatOnCourtName(liberoReplaced.name)}`
                            : liberoOnCourt
                              ? "in play"
                              : "on bench"}
                      </span>
                    </div>
                  </div>
                  <div className="av-category-cell">{renderCategoryButton(player, "attack", line)}</div>
                  <div className="av-category-cell" style={{ borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>
                    {renderCategoryButton(player, "defense", line)}
                  </div>
                  <div className="av-category-cell" style={{ borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>
                    {renderCategoryButton(player, "receive", line)}
                  </div>
                  <div className="av-category-cell" style={{ borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>
                    {renderCategoryButton(player, "serve", line)}
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div
                      style={{
                        fontFamily: theme.font.mono,
                        fontWeight: theme.weight.semibold,
                        color: pctColor,
                        fontSize: theme.font.body2.fontSize,
                      }}
                    >
                      {pct}
                    </div>
                    <div
                      style={{
                        fontFamily: theme.font.mono,
                        color: theme.text.tertiary,
                        fontSize: theme.font.caption.fontSize,
                      }}
                    >
                      {ta} TA
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : null}

        <div className="av-print-scroll av-board-scroll av-no-print" style={{ overflowX: "auto", marginTop: 6 }}>
          <div className="av-board av-volley-board" style={{ minWidth: 760 }}>
            <div
              className="av-board-row av-board-header"
              style={{
                ...boardRowStyle,
                padding: "6px 6px",
                borderBottom: `1px solid ${theme.border.default}`,
                color: theme.text.secondary,
                fontSize: theme.font.label.fontSize,
                fontWeight: theme.weight.semibold,
              }}
            >
              <div className="av-board-header-side">In Game ({onCourtPlayers.length}/{MAX_ON_COURT})</div>
              {renderBoardColHead("attack")}
              {renderBoardColHead("defense")}
              {renderBoardColHead("receive")}
              {renderBoardColHead("serve")}
              <div className="av-board-header-side" style={{ textAlign: "right" }}>Hit %</div>
            </div>

            {onCourtPlayers.map((player: Player) => {
              const line = getPlayerLineForView(player.id, activeView);
              const ta = totalAttempts(line);
              const pct = formatHitPct(line.kills, line.errors, ta);
              const pctTone = hitPctTone(line.kills, line.errors, ta);
              const pctColor =
                pctTone === "success"
                  ? theme.text.success
                  : pctTone === "danger"
                    ? theme.text.danger
                    : theme.text.primary;
              const isSelectedOut = subbingOutId === player.id;
              const awaitingReplace = Boolean(subbingInPlayer);
              const courtPosition = positionOf(rotation, player.id);
              const coveredByLibero = rotation.liberoActive && rotation.liberoReplacedId === player.id;

              return (
                <div
                  key={player.id}
                  className="av-board-row"
                  style={{
                    ...boardRowStyle,
                    background: isSelectedOut
                      ? theme.fill.accentSubtle
                      : `${colorFor(player.id)}1F`,
                    borderLeft: `6px solid ${colorFor(player.id)}`,
                    borderRadius: theme.radius.md,
                    marginBottom: 4,
                  }}
                >
                  <div className="av-lineup-id">
                    <div className="av-lineup-name">
                    <div
                      className="av-player-label"
                      style={{
                        fontWeight: theme.weight.semibold,
                        color: theme.text.primary,
                        fontSize: theme.font.body2.fontSize,
                      }}
                    >
                      {courtPosition ? (
                        <button
                          type="button"
                          className={`av-rot-pos${courtPosition === 1 ? " av-rot-pos-serve" : ""}`}
                          onClick={() => changePlayerPosition(player.id)}
                          aria-label={`${formatOnCourtName(player.name)} position ${courtPosition}${
                            courtPosition === 1 ? ", serving" : ""
                          }. Tap to change starting rotation.`}
                          title={courtPosition === 1 ? "Position 1, serving" : `Position ${courtPosition}`}
                        >
                          {courtPosition}
                        </button>
                      ) : null}
                      <PlayerIdentity
                        number={player.number}
                        name={formatOnCourtName(player.name)}
                        colorIndex={rosterColorIndex(players, player.id)}
                      />
                    </div>
                    {normalizePositionCode(player.positionCode) ? (
                      <div className="av-pos-code">{normalizePositionCode(player.positionCode)}</div>
                    ) : null}
                    </div>
                    <div className="av-lineup-actions">
                      {coveredByLibero ? (
                        <span className="av-libero-for">libero covering</span>
                      ) : null}
                      <button
                        type="button"
                        className={awaitingReplace ? undefined : "av-sub-out-btn"}
                        data-active={isSelectedOut ? "true" : undefined}
                        onClick={() => handleOnCourtSubClick(player.id)}
                        style={awaitingReplace ? inlineActionStyle(true) : undefined}
                      >
                        {awaitingReplace
                          ? "Replace"
                          : isSelectedOut
                            ? "Subbing Out"
                            : "Sub Out"}
                      </button>
                    </div>
                  </div>

                  <div className="av-category-cell">
                    {renderCategoryButton(player, "attack", line)}
                  </div>

                  <div className="av-category-cell" style={{ borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>
                    {renderCategoryButton(player, "defense", line)}
                  </div>

                  <div className="av-category-cell" style={{ borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>
                    {renderCategoryButton(player, "receive", line)}
                  </div>

                  <div className="av-category-cell" style={{ borderLeft: `1px solid ${theme.border.subtle}`, paddingLeft: 8 }}>
                    {renderCategoryButton(player, "serve", line)}
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div
                      style={{
                        fontFamily: theme.font.mono,
                        fontWeight: theme.weight.semibold,
                        color: pctColor,
                        fontSize: theme.font.body2.fontSize,
                      }}
                    >
                      {pct}
                    </div>
                    <div
                      style={{
                        fontFamily: theme.font.mono,
                        color: theme.text.tertiary,
                        fontSize: theme.font.caption.fontSize,
                      }}
                    >
                      {ta} TA
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Section>
      </div>

      <Section
        heading={`Bench (${benchPlayers.length})`}
        caption={
          subbingOutPlayer
            ? `Tap Swap In on a bench player to replace ${playerTag(subbingOutPlayer)}.`
            : subbingInPlayer
              ? `${playerTag(subbingInPlayer)} selected — tap Replace on an on-court player above.`
              : courtIsFull
                ? "Court is full (6/6). Tap Sub In on a bench player or Sub Out on an active player to make a 1-for-1 swap."
                : `Open spot on court (${onCourtPlayers.length}/${MAX_ON_COURT}). Tap Move In to put a bench player on the court.`
        }
      >
        <div style={{ display: "grid", gap: 8 }}>
          {benchPlayers.map((benchPlayer: Player) => {
            const line = getPlayerLineForView(benchPlayer.id, activeView);
            const ta = totalAttempts(line);
            const pct = formatHitPct(line.kills, line.errors, ta);
            const isSelectedIn = subbingInId === benchPlayer.id;
            const awaitingSwapIn = Boolean(subbingOutPlayer);

            return (
              <div
                key={benchPlayer.id}
                style={{
                  ...benchRowStyle(isSelectedIn || awaitingSwapIn),
                  borderLeft: `6px solid ${colorFor(benchPlayer.id)}`,
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6, marginBottom: 6 }}>
                  <div
                    className="av-player-label"
                    style={{
                      fontWeight: theme.weight.semibold,
                      color: theme.text.primary,
                      fontSize: theme.font.body1.fontSize,
                    }}
                  >
                    <PlayerIdentity
                      number={benchPlayer.number}
                      name={benchPlayer.name}
                      colorIndex={rosterColorIndex(players, benchPlayer.id)}
                    />
                    {rotation.liberoId === benchPlayer.id ? (
                      <span className="av-libero-badge" title="Libero">
                        L
                      </span>
                    ) : null}
                  </div>
                  {normalizePositionCode(benchPlayer.positionCode) ? (
                    <div className="av-pos-code">{normalizePositionCode(benchPlayer.positionCode)}</div>
                  ) : null}
                  {rotation.liberoId === benchPlayer.id && liberoReplaced ? (
                    <div className="av-libero-for">covers {formatOnCourtName(liberoReplaced.name)}</div>
                  ) : null}
                  <Button
                    label={
                      awaitingSwapIn
                        ? `Swap In for #${subbingOutPlayer?.number || subbingOutPlayer?.name}`
                        : !courtIsFull
                          ? "Move In"
                          : isSelectedIn
                            ? "Selected — Pick Player Above"
                            : "Sub In"
                    }
                    variant={awaitingSwapIn || isSelectedIn ? "primary" : "quiet"}
                    onClick={() => handleBenchSubClick(benchPlayer.id)}
                  />
                  </div>
                  <div
                    style={{
                      color: theme.text.tertiary,
                      fontSize: theme.font.caption.fontSize,
                      fontFamily: theme.font.mono,
                    }}
                  >
                    K:{line.kills} E:{line.errors} TA:{ta} ({pct}) · Ast:{line.assists} · D:{line.digs} B:{formatBlockDelta(line)} ({line.blocks}/{line.blockAssists}/{line.blockErrors}) · Pass:{formatPassRating(line)} ({receiveAttempts(line)}){line.sr > 0 ? ` · unrated ${line.sr}` : ""} · In:{line.serveInPlay} Ace:{line.aces} SE:{line.serveErrors}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section
        heading={`Box Score — ${SET_LABELS[activeView]}`}
        caption="Includes every player on the roster (on court and bench). Save PDF downloads a stat sheet to this device."
        actions={
          <div className="av-no-print av-sheet-actions">
            <Button
              label="Save PDF"
              variant="primary"
              onClick={saveVolleyballPdf}
            />
            <label className="av-file-btn">
              Import
              <input
                type="file"
                accept=".csv,text/csv,.json"
                aria-label="Import stats CSV"
                onChange={onImportFile}
              />
            </label>
            <label className="av-file-btn">
              From recording
              <input
                type="file"
                accept="audio/*,.m4a,.mp3,.wav,.aac,.webm"
                aria-label="Import a voice recording"
                onChange={onRecordingFile}
              />
            </label>
            {hasImportBackup ? (
              <Button label="Undo import" variant="quiet" onClick={restoreImportBackup} />
            ) : null}
          </div>
        }
      >
        {recordingNote ? (
          <p className="av-recording-note av-toast" role="status">
            {recordingNote}{" "}
            {recordingDetail ? (
              <button
                type="button"
                className="av-copy-error"
                onClick={() => {
                  const text = recordingDetail;
                  if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(text);
                    return;
                  }
                  const area = document.createElement("textarea");
                  area.value = text;
                  document.body.appendChild(area);
                  area.select();
                  document.execCommand("copy");
                  area.remove();
                }}
              >
                Copy error details
              </button>
            ) : null}
          </p>
        ) : null}
        <div className="av-no-print">
          <Table
            columns={[
              "#",
              "Player",
              "K",
              "E",
              "TA",
              "Hit %",
              "Ast",
              "Dig",
              "BLK",
              "BA",
              "BE",
              "BLK Tot",
              "BLK +/-",
              "SR3",
              "SR2",
              "SR1",
              "SRE",
              "Rec Att",
              "Pass Rtg",
              "In",
              "Ace",
              "SE",
              "Srv %",
            ]}
            align={[
              "start",
              "start",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
              "end",
            ]}
            rows={boxScoreRows}
            headerClassName={(_column, index) => {
              if (index >= 2 && index <= 6) return "av-box-head av-box-head-attack";
              if (index >= 7 && index <= 12) return "av-box-head av-box-head-defense";
              if (index >= 13 && index <= 18) return "av-box-head av-box-head-receive";
              if (index >= 19 && index <= 22) return "av-box-head av-box-head-serve";
              return undefined;
            }}
          />
        </div>
        {pdfNote ? <p className="settings-ok" role="status">{pdfNote}</p> : null}
      </Section>

      <Section
        heading={`Setter → Hitter — ${SET_LABELS[activeView]}`}
        caption="An Assist logged immediately before a different player's Kill in the same set counts as one connection."
      >
        <ConnectionsList
          items={connectionItems}
          emptyHint="Log an Assist right before a Kill to pair Setter → Hitter automatically."
        />
      </Section>

      <Section
        heading="How to Take Stats Without Confusion"
        caption="One tap per play. Never double-count an attempt."
      >
        <Rows
          rows={[
            {
              lead: "Attack",
              title: "Attack outcomes (auto-updates Total Attempts & Hit %)",
              detail:
                "Tap Attack, then Kill for an immediate point, In-Play when the opponent digs and the rally continues, Assist when a set or pass leads directly to a teammate kill, or Error for out/net/blocked. Every Kill, In-Play, or Error counts +1 Total Attempt automatically.",
            },
            {
              lead: "Ast",
              title: "Assist (set or pass that leads directly to a kill)",
              detail:
                "Tap on the setter or passer when their ball results in a teammate's kill. Does not count as an attack attempt.",
            },
            {
              lead: "Dig",
              title: "Defensive save of an opponent attack",
              detail:
                "Count a dig on opponent spikes or tips kept off the floor — not on serve receive or free balls.",
            },
            {
              lead: "Defense / Net",
              title: "Dig, stuff block, block assist, or block error",
              detail:
                "Tap Defense / Net, then Dig for a save of an opponent attack, +1 Block for a stuff that scores, +0.5 Block Assist when two players block the same ball, or −1 Block Error for a block into the net or out of bounds. Total blocks = BLK + 0.5×BA. BLK +/- = total blocks minus block errors.",
            },
            {
              lead: "Serve Receive",
              title: "Rated serve receive and receive error",
              detail:
                "Tap Serve Receive, then 3 (perfect, setter has all options), 2 (good, limited options), 1 (poor, only a high ball), or SRE for a 0-point attempt: shank, overpass out, or ace against the pass. Pass rating = (3×SR3 + 2×SR2 + 1×SR1) ÷ (SR3 + SR2 + SR1 + SRE).",
            },
            {
              lead: "Serving",
              title: "Serve In-Play, Service Ace & Serve Error",
              detail:
                "Tap Serving, then Ace for a serve that scores immediately, Serve In when the serve is received and play continues, or Serve Error for a serve into the net, out of bounds, or foot fault. Serve % = (Ace + In) ÷ (Ace + In + SE).",
            },
            {
              lead: "Sub",
              title: "Strict 6-player 1-for-1 substitution",
              detail:
                "Tap Sub Out on the player leaving and Swap In on the bench player entering (or tap Sub In on the bench player first, then Replace above). Stats stay saved on both players.",
            },
          ]}
        />
      </Section>

      <Section
        heading="Roster & Match Setup"
        caption={`Edit jersey numbers and names before first serve. Maximum ${MAX_ON_COURT} players can be on court at once.`}
        collapsible
        defaultOpen={false}
      >
        <div style={{ marginBottom: 16, maxWidth: 420 }}>
          <Input
            label="Match label"
            value={matchLabel}
            onChange={(val: string) => setMatchLabel(val)}
            placeholder="e.g., Varsity vs. West Ranch — Dec 12"
          />
        </div>

        <Text>On Court ({onCourtPlayers.length} / {MAX_ON_COURT})</Text>
        {onCourtPlayers.map((p: Player) => (
          <div key={p.id} className="av-roster-row" style={rosterRowStyle}>
            <Input
              label="Jersey #"
              value={p.number}
              onChange={(val: string) => updatePlayer(p.id, "number", val)}
              placeholder="#"
            />
            <div className="av-roster-name">
              <Input
                label="Player name"
                value={p.name}
                onChange={(val: string) => updatePlayer(p.id, "name", val)}
                placeholder="Name or position"
              />
              {normalizePositionCode(p.positionCode) ? (
                <div className="av-pos-code">{normalizePositionCode(p.positionCode)}</div>
              ) : null}
            </div>
            <PositionCodeField
              playerId={p.id}
              value={normalizePositionCode(p.positionCode)}
              onChange={(val: string) => updatePlayer(p.id, "positionCode", val)}
            />
            <Button
              label="To Bench"
              variant="quiet"
              onClick={() => movePlayerLineupStatus(p.id, false)}
            />
            <Button
              label="Remove"
              variant="quiet"
              disabled={players.length <= 1}
              onClick={() => removePlayer(p.id)}
            />
          </div>
        ))}

        <div style={{ marginTop: 14 }}>
          <Text>Bench ({benchPlayers.length})</Text>
        </div>
        {benchPlayers.map((p: Player) => (
          <div key={p.id} className="av-roster-row" style={rosterRowStyle}>
            <Input
              label="Jersey #"
              value={p.number}
              onChange={(val: string) => updatePlayer(p.id, "number", val)}
              placeholder="#"
            />
            <div className="av-roster-name">
              <Input
                label="Player name"
                value={p.name}
                onChange={(val: string) => updatePlayer(p.id, "name", val)}
                placeholder="Name or position"
              />
              {normalizePositionCode(p.positionCode) ? (
                <div className="av-pos-code">{normalizePositionCode(p.positionCode)}</div>
              ) : null}
            </div>
            <PositionCodeField
              playerId={p.id}
              value={normalizePositionCode(p.positionCode)}
              onChange={(val: string) => updatePlayer(p.id, "positionCode", val)}
            />
            <Button
              label={courtIsFull ? "Court Full" : "To Court"}
              variant="quiet"
              disabled={courtIsFull}
              onClick={() => movePlayerLineupStatus(p.id, true)}
            />
            <Button
              label="Remove"
              variant="quiet"
              disabled={players.length <= 1}
              onClick={() => removePlayer(p.id)}
            />
          </div>
        ))}

        <div
          style={{
            ...rosterRowStyle,
            marginTop: 14,
            paddingTop: 12,
            borderTop: `1px solid ${theme.border.subtle}`,
          }}
        >
          <Input
            label="Add #"
            value={newNumber}
            onChange={(val: string) => setNewNumber(val)}
            placeholder="12"
          />
          <Input
            label="Add player name"
            value={newName}
            onChange={(val: string) => setNewName(val)}
            placeholder="New player name"
          />
          <Button
            label="Add to Bench"
            variant="primary"
            icon="plus"
            onClick={() => addPlayer(false)}
          />
          <Button
            label="Add to Court"
            variant="quiet"
            disabled={courtIsFull}
            onClick={() => addPlayer(true)}
          />
        </div>
      </Section>

      <Section
        heading="Export Match CSV"
        caption="Pages do not save entries after you close or refresh them — copy the CSV below after the match to keep your numbers."
        collapsible
        defaultOpen={false}
        actions={
          <div className="av-sheet-actions">
            <Button
              label={copied ? "Copied CSV" : "Copy CSV"}
              variant="primary"
              onClick={copyCsv}
            />
            <label className="av-file-btn">
              Import
              <input
                type="file"
                accept=".csv,text/csv,.json"
                aria-label="Import stats CSV"
                onChange={onImportFile}
              />
            </label>
            <label className="av-file-btn">
              From recording
              <input
                type="file"
                accept="audio/*,.m4a,.mp3,.wav,.aac,.webm"
                aria-label="Import a voice recording"
                onChange={onRecordingFile}
              />
            </label>
            {hasImportBackup ? (
              <Button label="Undo import" variant="quiet" onClick={restoreImportBackup} />
            ) : null}
          </div>
        }
      >
        <CodeBlock language="csv">{csvText}</CodeBlock>
      </Section>
      {importPlan ? (
        <div className="av-modal-back" role="presentation">
          <div
            className="av-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-title"
          >
            <h2 id="import-title">Import stats?</h2>
            <p>
              {importPlan.sets.length === 0
                ? "Nothing matched the roster."
                : `Loads ${importPlan.matched.length} player ${importPlan.matched.length === 1 ? "line" : "lines"} into ${importPlan.sets
                    .map((setId: ImportSetId) => SET_LABELS[setId])
                    .join(", ")}.`}
            </p>
            {importPlan.matched.length > 0 ? (
              <p>
                Totals in the file: {importPlan.totals.kills} kills, {importPlan.totals.errors} attack errors,{" "}
                {importPlan.totals.blocks} blocks, {importPlan.totals.blockAssists} block assists, {importPlan.totals.blockErrors} block errors,{" "}
                {importPlan.totals.aces} aces. Derived columns are recalculated.
              </p>
            ) : null}
            {importPlan.matched.length > 0 ? (
              <ul className="av-import-list">
                {importPlan.matched.slice(0, 8).map((row) => (
                  <li key={`${row.setId}-${row.playerId}`}>
                    {SET_LABELS[row.setId]} · #{row.number} {row.name}
                  </li>
                ))}
                {importPlan.matched.length > 8 ? <li>and {importPlan.matched.length - 8} more</li> : null}
              </ul>
            ) : null}
            {importPlan.sets.some((setId: ImportSetId) => hasSetStats(setId)) ? (
              <p className="av-import-warn">
                {importPlan.sets
                  .filter((setId: ImportSetId) => hasSetStats(setId))
                  .map((setId: ImportSetId) => SET_LABELS[setId])
                  .join(", ")}{" "}
                already {importPlan.sets.filter((setId: ImportSetId) => hasSetStats(setId)).length === 1 ? "has" : "have"} stats.
                Replace overwrites those players in the listed sets.
              </p>
            ) : null}
            {importPlan.issues.length > 0 ? (
              <div>
                <p>Not imported:</p>
                <ul className="av-import-list">
                  {importPlan.issues.map((issue) => (
                    <li key={`${issue.row}-${issue.message}`}>
                      Row {issue.row}: {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="av-sheet-actions">
              <Button
                label={
                  importPlan.sets.some((setId: ImportSetId) => hasSetStats(setId)) ? "Replace" : "Import"
                }
                variant="primary"
                disabled={importPlan.matched.length === 0}
                onClick={applyImport}
              />
              <Button label="Cancel" variant="quiet" onClick={() => setImportPlan(null)} />
            </div>
          </div>
        </div>
      ) : null}
      {recordingReview ? (
        <div className="av-modal-back" role="presentation">
          <div className="av-modal" role="dialog" aria-modal="true" aria-labelledby="recording-title">
            <h2 id="recording-title">Review recording</h2>
            <p>
              Model {(recordingReview.modelBytes / (1024 * 1024)).toFixed(1)} MB · transcribed in{" "}
              {recordingReview.seconds.toFixed(1)}s
            </p>
            <p className="av-recording-transcript">{recordingReview.transcript || "No words recognized."}</p>
            <label className="field">
              <span>Target set</span>
              <select
                value={recordingReview.targetSet}
                onChange={(event) =>
                  setRecordingReview({
                    ...recordingReview,
                    targetSet: event.target.value as SetId,
                  })
                }
              >
                {SET_IDS.map((setId: SetId) => (
                  <option key={setId} value={setId}>
                    {SET_LABELS[setId]}
                  </option>
                ))}
              </select>
            </label>
            {recordingReview.calls.length === 0 ? <p>No stat calls were recognized.</p> : null}
            <ul className="av-import-list">
              {recordingReview.calls.map((call) => (
                <li key={call.id} className="av-review-call">
                  <label>
                    <input
                      type="checkbox"
                      checked={call.checked}
                      onChange={(event) =>
                        setRecordingReview({
                          ...recordingReview,
                          calls: recordingReview.calls.map((item) =>
                            item.id === call.id ? { ...item, checked: event.target.checked } : item
                          ),
                        })
                      }
                    />
                    {clock(call.start)}
                  </label>
                  <select
                    aria-label="Player"
                    value={call.playerId}
                    onChange={(event) =>
                      setRecordingReview({
                        ...recordingReview,
                        calls: recordingReview.calls.map((item) =>
                          item.id === call.id ? { ...item, playerId: event.target.value } : item
                        ),
                      })
                    }
                  >
                    {players.map((player: Player) => (
                      <option key={player.id} value={player.id}>
                        #{player.number} {player.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Stat"
                    value={call.stat}
                    onChange={(event) =>
                      setRecordingReview({
                        ...recordingReview,
                        calls: recordingReview.calls.map((item) =>
                          item.id === call.id ? { ...item, stat: event.target.value as StatKey } : item
                        ),
                      })
                    }
                  >
                    {(Object.keys(STAT_LABELS) as StatKey[]).map((stat) => (
                      <option key={stat} value={stat}>
                        {STAT_LABELS[stat]}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
            {recordingReview.skipped.length > 0 ? (
              <div>
                <p>Skipped:</p>
                <ul className="av-import-list">
                  {recordingReview.skipped.map((skip) => (
                    <li key={`${skip.start}-${skip.text}`}>
                      {clock(skip.start)} {skip.text}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="av-sheet-actions">
              <Button
                label="Apply"
                variant="primary"
                disabled={!recordingReview.calls.some((call) => call.checked) && recordingReview.swears <= 0}
                onClick={applyRecording}
              />
              <Button label="Cancel" variant="quiet" onClick={() => setRecordingReview(null)} />
            </div>
          </div>
        </div>
      ) : null}
      {statMenu && !isMatchView
        ? (() => {
            const player = players.find((p: Player) => p.id === statMenu.playerId);
            if (!player) return null;
            const line = getPlayerLineForView(player.id, activeView);
            const options = STAT_MENUS[statMenu.kind].options;
            const menuClass = `av-stat-menu av-stat-menu-${statMenu.kind}`;
            const menuLabel = `${STAT_MENUS[statMenu.kind].label} for ${player.name}`;
            return (
              <div
                className={menuClass}
                role="menu"
                aria-label={menuLabel}
                style={{ top: statMenu.top, left: statMenu.left }}
              >
                <div className="av-stat-menu-head">{STAT_MENUS[statMenu.kind].label}</div>
                {options.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    role="menuitem"
                    className={`av-sr-option av-sr-option-${statOptionTone(option.key)}`}
                    onClick={() => {
                      recordTap(player, option.key);
                      setStatMenu(null);
                    }}
                  >
                    <span>{option.label}</span>
                    <span>{line[option.key]}</span>
                  </button>
                ))}
              </div>
            );
          })()
        : null}
      {subOutPlayer ? (
        <div className="av-modal-back" role="presentation" onClick={() => setSubOutModalId(null)}>
          <div
            className="av-modal av-sub-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sub-out-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="sub-out-title">Choose a sub</h2>
            <p>
              Sub out{" "}
              <PlayerIdentity
                number={subOutPlayer.number}
                name={subOutPlayer.name}
                colorIndex={rosterColorIndex(players, subOutPlayer.id)}
              />
              . Pick who comes in.
            </p>
            <ul className="sub-list">
              {benchPlayers.map((benchPlayer: Player) => (
                <li key={benchPlayer.id}>
                  <span className="av-sub-libero-id">
                    <PlayerIdentity
                      number={benchPlayer.number}
                      name={benchPlayer.name}
                      colorIndex={rosterColorIndex(players, benchPlayer.id)}
                    />
                    {normalizePositionCode(benchPlayer.positionCode) ? (
                      <span className="av-pos-code">{normalizePositionCode(benchPlayer.positionCode)}</span>
                    ) : null}
                    {rotation.liberoId === benchPlayer.id ? (
                      <span className="av-libero-badge" title="Libero">
                        L
                      </span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      performSwap(subOutPlayer.id, benchPlayer.id);
                      setSubOutModalId(null);
                    }}
                  >
                    Sub In
                  </button>
                </li>
              ))}
            </ul>
            <div className="av-sheet-actions">
              <button
                type="button"
                className="btn btn-quiet av-sub-out-confirm"
                onClick={() => {
                  setSubbingInId(null);
                  setSubbingOutId(subOutPlayer.id);
                  setSubOutModalId(null);
                }}
              >
                Just Sub Out
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setSubOutModalId(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
      </>
      )}
    </Page>
  );
}

export {
  STORAGE_KEY,
  DEFAULT_PLAYERS,
  SET_COLORS,
  PLAYER_COLORS,
  ERROR_ALIAS_PHRASES,
  VOICE_NICKNAMES,
  parseVoice,
  volleyballConnections,
  resetSheet,
  sanitizeScores,
  createEmptyScores,
  bumpSetScore,
  setsWon,
  hasRecordedScore,
  formatMatchScoreLine,
  setWinProbability,
  matchWinProbability,
  opponentWinProbability,
  dualWinProbabilityLabel,
  applyCallsToStats,
  voiceReceivePrompt,
  voiceNeedNumber,
  voiceHeardLine,
  formatBlockDelta,
  formatBlockTotal,
  sanitizeLine,
  sanitizeHistory,
  formatHitPct,
  formatPassRating,
  receiveAttempts,
  receivePoints,
  formatServePct,
  hitPctTone,
  totalAttempts,
  formatOnCourtName,
  migrateSavedPlayers,
};
