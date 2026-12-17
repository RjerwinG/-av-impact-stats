export const CLUB_STORAGE_KEY = "impact-stats-club-v1";
export const MATCH_HISTORY_KEY = "impact-stats-match-history-v1";

export interface ClubProfile {
  clubName: string;
  primaryColor: string;
  secondaryColor: string;
  logoDataUrl: string | null;
  updatedAt: string;
}

export interface BrandPreset {
  name: string;
  primary: string;
  secondary: string;
}

export const DEFAULT_CLUB: ClubProfile = {
  clubName: "Home Club",
  primaryColor: "#E36A12",
  secondaryColor: "#10243F",
  logoDataUrl: null,
  updatedAt: "",
};

export const BRAND_PRESETS: BrandPreset[] = [
  { name: "Impact", primary: "#E36A12", secondary: "#10243F" },
  { name: "Ocean", primary: "#0E7490", secondary: "#0F172A" },
  { name: "Forest", primary: "#15803D", secondary: "#14532D" },
  { name: "Royal", primary: "#6D28D9", secondary: "#1E1B4B" },
  { name: "Cardinal", primary: "#B91C1C", secondary: "#1F2937" },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

export function matchLabelFor(clubName: string): string {
  const name = clubName.trim() || DEFAULT_CLUB.clubName;
  return `${name} vs. Opponent`;
}

export function isAutoMatchLabel(label: string): boolean {
  return label === "AV Impact vs. Opponent" || /^.+ vs\. Opponent$/.test(label);
}

export function monogram(clubName: string): string {
  const parts = clubName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function sanitizeClub(raw: unknown): ClubProfile {
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const name = typeof record.clubName === "string" ? record.clubName : DEFAULT_CLUB.clubName;
  const primary = typeof record.primaryColor === "string" && HEX.test(record.primaryColor)
    ? record.primaryColor
    : DEFAULT_CLUB.primaryColor;
  const secondary = typeof record.secondaryColor === "string" && HEX.test(record.secondaryColor)
    ? record.secondaryColor
    : DEFAULT_CLUB.secondaryColor;
  const logo = typeof record.logoDataUrl === "string" && record.logoDataUrl.startsWith("data:image/")
    ? record.logoDataUrl
    : null;
  const updatedAt = typeof record.updatedAt === "string" ? record.updatedAt : "";
  return { clubName: name, primaryColor: primary, secondaryColor: secondary, logoDataUrl: logo, updatedAt };
}

export function loadClub(storage: Pick<Storage, "getItem"> | null): ClubProfile {
  if (!storage) return { ...DEFAULT_CLUB };
  try {
    const raw = storage.getItem(CLUB_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CLUB };
    return sanitizeClub(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CLUB };
  }
}

export function saveClub(storage: Pick<Storage, "setItem"> | null, profile: ClubProfile): void {
  if (!storage) return;
  try {
    storage.setItem(CLUB_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // the in-memory profile is still shown
  }
}

export interface HistoryNote {
  id: string;
  label: string;
  importedAt: string;
  playerCount: number;
  matchCount: number;
}

export function loadMatchHistory(storage: Pick<Storage, "getItem"> | null): HistoryNote[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(MATCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.label === "string") as HistoryNote[];
  } catch {
    return [];
  }
}

export function saveMatchHistory(storage: Pick<Storage, "setItem"> | null, notes: HistoryNote[]): void {
  if (!storage) return;
  try {
    storage.setItem(MATCH_HISTORY_KEY, JSON.stringify(notes.slice(-20)));
  } catch {
    // history is optional
  }
}

export function subOutChoice(benchCount: number): "modal" | "direct" {
  return benchCount > 0 ? "modal" : "direct";
}
