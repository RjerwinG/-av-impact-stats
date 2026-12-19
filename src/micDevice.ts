export const FALLBACK_SYSTEM_MIC = "System Mic";
export const FALLBACK_DEFAULT_MIC = "Default Mic";

export type MicKind = "headset" | "builtin" | "unknown";

export interface MicDeviceLike {
  deviceId?: string;
  kind?: string;
  label?: string;
  groupId?: string;
}

export interface ResolvedMic {
  name: string;
  displayName: string;
  kind: MicKind;
  fallback: boolean;
  deviceId: string | null;
}

const VIRTUAL_IDS = new Set(["default", "communications"]);
const HEADSET_RE =
  /\b(airpods?|headset|headphones?|earbuds?|earpods?|buds|bluetooth|hands[- ]?free|beats|wh-1000|galaxy buds|pixel buds)\b/i;
const BUILTIN_RE =
  /\b(built[- ]?in|internal|macbook|iphone microphone|ipad microphone|android)\b/i;

function asInputs(devices: readonly MicDeviceLike[] | null | undefined): MicDeviceLike[] {
  if (!Array.isArray(devices)) return [];
  return devices.filter((device) => device && device.kind === "audioinput");
}

function rawLabel(device: MicDeviceLike | undefined): string {
  return (device?.label ?? "").replace(/\s+/g, " ").trim();
}

function deviceIdOf(device: MicDeviceLike | undefined): string {
  return (device?.deviceId ?? "").trim();
}

function isVirtualDevice(device: MicDeviceLike): boolean {
  const id = deviceIdOf(device);
  if (VIRTUAL_IDS.has(id)) return true;
  return /^(default|communications)\b/i.test(rawLabel(device));
}

function fallbackMic(name: string): ResolvedMic {
  return {
    name,
    displayName: name,
    kind: "unknown",
    fallback: true,
    deviceId: null,
  };
}

function resolvedMic(name: string, deviceId: string | null): ResolvedMic {
  return {
    name,
    displayName: shortenMicName(name),
    kind: classifyMicKind(name),
    fallback: false,
    deviceId,
  };
}

export function cleanMicLabel(label: string): string {
  let text = label.replace(/\s+/g, " ").trim();
  text = text.replace(/^(default|communications)\s*[-–—:]\s*/i, "");
  text = text.replace(/\s*\(([0-9a-f]{4}:[0-9a-f]{4})\)\s*$/i, "");
  text = text.replace(/\s*\((built[- ]?in|internal)\)\s*$/i, "");
  return text.trim();
}

export function classifyMicKind(label: string): MicKind {
  const text = label.trim();
  if (!text) return "unknown";
  if (HEADSET_RE.test(text)) return "headset";
  if (BUILTIN_RE.test(text)) return "builtin";
  return "unknown";
}

export function shortenMicName(name: string, max = 22): string {
  const trimmed = name.replace(/\s+/g, " ").trim();
  if (!trimmed) return FALLBACK_SYSTEM_MIC;
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

export function formatMicIndicator(mic: Pick<ResolvedMic, "displayName" | "name">): string {
  const name = (mic.displayName || mic.name || FALLBACK_SYSTEM_MIC).trim() || FALLBACK_SYSTEM_MIC;
  return `Mic: ${name}`;
}

export function micLabelsHidden(devices: readonly MicDeviceLike[] | null | undefined): boolean {
  const inputs = asInputs(devices);
  if (inputs.length === 0) return true;
  return inputs.every((device) => !rawLabel(device));
}

export function stopMediaTracks(
  stream: { getTracks?: () => Array<{ stop: () => void }> } | null | undefined
): void {
  if (!stream || typeof stream.getTracks !== "function") return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // already stopped
    }
  }
}

function usableName(label: string): string | null {
  const cleaned = cleanMicLabel(label);
  if (!cleaned) return null;
  if (/^(default|communications)$/i.test(cleaned)) return null;
  return cleaned;
}

function matchByGroup(
  inputs: MicDeviceLike[],
  groupId: string | undefined
): MicDeviceLike | undefined {
  if (!groupId) return undefined;
  return inputs.find(
    (device) =>
      !VIRTUAL_IDS.has(deviceIdOf(device)) &&
      device.groupId === groupId &&
      Boolean(usableName(rawLabel(device)))
  );
}

function resolveFromDevice(device: MicDeviceLike, inputs: MicDeviceLike[]): ResolvedMic | null {
  const direct = usableName(rawLabel(device));
  if (direct) return resolvedMic(direct, deviceIdOf(device) || null);
  const grouped = matchByGroup(inputs, device.groupId);
  if (!grouped) return null;
  const name = usableName(rawLabel(grouped));
  if (!name) return null;
  return resolvedMic(name, deviceIdOf(grouped) || deviceIdOf(device) || null);
}

export function resolveActiveMic(
  devices: readonly MicDeviceLike[] | null | undefined
): ResolvedMic {
  const inputs = asInputs(devices);
  if (inputs.length === 0) return fallbackMic(FALLBACK_SYSTEM_MIC);

  const defaultDev =
    inputs.find((device) => deviceIdOf(device) === "default") ??
    inputs.find((device) => /^default\b/i.test(rawLabel(device)));

  if (defaultDev) {
    const resolved = resolveFromDevice(defaultDev, inputs);
    if (resolved) return resolved;
  }

  const firstLabeledReal = inputs.find(
    (device) => !isVirtualDevice(device) && Boolean(usableName(rawLabel(device)))
  );
  if (firstLabeledReal) {
    const resolved = resolveFromDevice(firstLabeledReal, inputs);
    if (resolved) return resolved;
  }

  const firstLabeled = inputs.find((device) => Boolean(usableName(rawLabel(device))));
  if (firstLabeled) {
    const resolved = resolveFromDevice(firstLabeled, inputs);
    if (resolved) return resolved;
  }

  return fallbackMic(defaultDev ? FALLBACK_DEFAULT_MIC : FALLBACK_SYSTEM_MIC);
}
