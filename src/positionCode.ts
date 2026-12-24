export const STANDARD_POSITION_CODES = ["L", "S", "OH", "MB", "OPP", "DS"] as const;

export function normalizePositionCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
}

export function isStandardPositionCode(code: string): boolean {
  return (STANDARD_POSITION_CODES as readonly string[]).includes(code);
}
