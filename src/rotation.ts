export const ROTATION_POSITIONS = [1, 2, 3, 4, 5, 6] as const;
export type RotationPosition = (typeof ROTATION_POSITIONS)[number];

export interface RotationPlayer {
  id: string;
  onCourt: boolean;
}

export interface RotationState {
  /** Starting-six player ids. Index 0 is position 1, the serving position. */
  order: string[];
  liberoId: string | null;
  /** Player the libero is covering, kept across rotations. */
  liberoReplacedId: string | null;
  /** True while the libero is in play above the starting six. */
  liberoActive: boolean;
}

export function isRotationPosition(value: unknown): value is RotationPosition {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5 || value === 6;
}

export function isBackRow(position: number): boolean {
  return position === 1 || position === 5 || position === 6;
}

export function isFrontRow(position: number): boolean {
  return position === 2 || position === 3 || position === 4;
}

export function isLiberoHoldPosition(position: number): boolean {
  return position === 5 || position === 6;
}

export function emptyRotation(): RotationState {
  return { order: [], liberoId: null, liberoReplacedId: null, liberoActive: false };
}

export function defaultRotation(players: RotationPlayer[]): RotationState {
  return sanitizeRotation(null, players);
}

function onCourtIds(players: RotationPlayer[]): string[] {
  return players.filter((player) => player.onCourt).map((player) => player.id);
}

function playerById(players: RotationPlayer[], id: string | null): RotationPlayer | undefined {
  if (!id) return undefined;
  return players.find((player) => player.id === id);
}

export function sanitizeRotation(raw: unknown, players: RotationPlayer[]): RotationState {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const known = new Set(players.map((player) => player.id));
  const liberoId =
    typeof rec.liberoId === "string" && known.has(rec.liberoId) ? rec.liberoId : null;
  let liberoReplacedId =
    typeof rec.liberoReplacedId === "string" && known.has(rec.liberoReplacedId)
      ? rec.liberoReplacedId
      : null;
  if (liberoReplacedId === liberoId) liberoReplacedId = null;

  const rawOrder = Array.isArray(rec.order) ? rec.order : [];
  const migratedOrder = rawOrder.map((item) => {
    if (typeof item !== "string") return item;
    if (liberoId && item === liberoId && liberoReplacedId) return liberoReplacedId;
    return item;
  });

  const skipCoveringLibero = Boolean(liberoId && liberoReplacedId);
  const court = onCourtIds(players).filter((id) => !(skipCoveringLibero && id === liberoId));
  const preferred = [
    ...migratedOrder.filter((item): item is string => typeof item === "string" && known.has(item)),
    ...court,
  ];
  const seen = new Set<string>();
  const order: string[] = [];
  for (const id of preferred) {
    if (seen.has(id) || (skipCoveringLibero && id === liberoId)) continue;
    seen.add(id);
    order.push(id);
    if (order.length >= 6) break;
  }

  if (liberoReplacedId && !order.includes(liberoReplacedId)) {
    liberoReplacedId = null;
  }

  let liberoActive = rec.liberoActive === true;
  if (rec.liberoActive == null && liberoId && liberoReplacedId) {
    const libero = playerById(players, liberoId);
    const replaced = playerById(players, liberoReplacedId);
    liberoActive = Boolean(libero?.onCourt && replaced && !replaced.onCourt);
  }
  if (!liberoId || !liberoReplacedId) liberoActive = false;
  if (liberoActive && liberoReplacedId) {
    const pos = order.indexOf(liberoReplacedId) + 1;
    if (!isLiberoHoldPosition(pos)) liberoActive = false;
  }

  return { order, liberoId, liberoReplacedId, liberoActive };
}

export function positionOf(state: RotationState, playerId: string): RotationPosition | null {
  const index = state.order.indexOf(playerId);
  if (index < 0 || index > 5) return null;
  return (index + 1) as RotationPosition;
}

export function playerAt(state: RotationState, position: RotationPosition): string | null {
  return state.order[position - 1] ?? null;
}

export function servingPlayerId(state: RotationState): string | null {
  return state.order[0] ?? null;
}

export function setPlayerPosition(
  state: RotationState,
  playerId: string,
  position: RotationPosition
): RotationState {
  const from = state.order.indexOf(playerId);
  const to = position - 1;
  if (from < 0 || to < 0 || to >= state.order.length || from === to) return state;
  const order = [...state.order];
  const swap = order[to];
  order[to] = playerId;
  order[from] = swap;
  return { ...state, order };
}

export function cyclePlayerPosition(state: RotationState, playerId: string): RotationState {
  const current = positionOf(state, playerId);
  if (!current || state.order.length === 0) return state;
  const next = ((current % state.order.length) + 1) as RotationPosition;
  return setPlayerPosition(state, playerId, next);
}

export function designateLibero(state: RotationState, liberoId: string | null): RotationState {
  if (!liberoId) return { ...state, liberoId: null, liberoReplacedId: null, liberoActive: false };
  if (state.liberoId === liberoId) return state;
  return { ...state, liberoId, liberoReplacedId: null, liberoActive: false };
}

export function startingSixPlayers<T extends RotationPlayer>(state: RotationState, players: T[]): T[] {
  const byId = new Map(players.map((player) => [player.id, player]));
  return state.order.map((id) => byId.get(id)).filter((player): player is T => Boolean(player));
}

export function syncStartingSix<T extends RotationPlayer>(state: RotationState, players: T[]): T[] {
  const six = new Set(state.order);
  return players.map((player) =>
    player.onCourt === six.has(player.id) ? player : { ...player, onCourt: six.has(player.id) }
  );
}

export function replaceInRotation(
  state: RotationState,
  players: RotationPlayer[],
  outId: string,
  inId: string
): { rotation: RotationState; players: RotationPlayer[] } {
  const nextPlayers = players.map((player) => {
    if (player.id === outId) return { ...player, onCourt: false };
    if (player.id === inId) return { ...player, onCourt: true };
    return player;
  });
  const slot = state.order.indexOf(outId);
  let order = [...state.order];
  if (slot >= 0) order[slot] = inId;
  else if (!order.includes(inId)) order.push(inId);
  order = order.filter((id, index) => order.indexOf(id) === index);

  let liberoReplacedId = state.liberoReplacedId;
  if (state.liberoId && inId === state.liberoId) {
    liberoReplacedId = outId;
  } else if (state.liberoId && outId === state.liberoId) {
    if (inId !== state.liberoReplacedId) {
      liberoReplacedId = state.liberoReplacedId;
    }
  } else if (outId === state.liberoReplacedId) {
    liberoReplacedId = null;
  }

  if (state.liberoReplacedId && outId === state.liberoReplacedId) {
    liberoReplacedId = inId === state.liberoId ? null : inId;
  }
  const rotation = sanitizeRotation(
    { order, liberoId: state.liberoId, liberoReplacedId, liberoActive: state.liberoActive },
    nextPlayers
  );
  return { rotation, players: syncStartingSix(rotation, nextPlayers) };
}

export function moveCourtStatus(
  state: RotationState,
  players: RotationPlayer[],
  playerId: string,
  toCourt: boolean
): { rotation: RotationState; players: RotationPlayer[] } {
  const nextPlayers = players.map((player) =>
    player.id === playerId ? { ...player, onCourt: toCourt } : player
  );
  let liberoReplacedId = state.liberoReplacedId;
  if (!toCourt && playerId === state.liberoId) {
    liberoReplacedId = state.liberoReplacedId;
  }
  if (toCourt && playerId === state.liberoReplacedId && state.liberoId && state.order.includes(state.liberoId)) {
    liberoReplacedId = null;
  }
  const rotation = sanitizeRotation(
    {
      order: state.order,
      liberoId: state.liberoId,
      liberoReplacedId,
      liberoActive: state.liberoActive,
    },
    nextPlayers
  );
  return { rotation, players: syncStartingSix(rotation, nextPlayers) };
}

export function removePlayerFromRotation(
  state: RotationState,
  players: RotationPlayer[],
  playerId: string
): RotationState {
  const remaining = players.filter((player) => player.id !== playerId);
  return sanitizeRotation(
    {
      order: state.order.filter((id) => id !== playerId),
      liberoId: state.liberoId === playerId ? null : state.liberoId,
      liberoReplacedId: state.liberoReplacedId === playerId ? null : state.liberoReplacedId,
    },
    remaining
  );
}

export function liberoTargetId(state: RotationState): string | null {
  if (!state.liberoId || state.liberoActive) return null;
  if (state.liberoReplacedId) {
    const pos = positionOf(state, state.liberoReplacedId);
    if (pos && isLiberoHoldPosition(pos)) return state.liberoReplacedId;
  }
  for (const position of [5, 6] as RotationPosition[]) {
    const id = playerAt(state, position);
    if (id && id !== state.liberoId) return id;
  }
  return null;
}

export function bringLiberoIn(
  state: RotationState,
  players: RotationPlayer[],
  targetId?: string | null
): { rotation: RotationState; players: RotationPlayer[] } {
  if (!state.liberoId || state.liberoActive) return { rotation: state, players };
  const target = targetId ?? liberoTargetId(state);
  if (!target) return { rotation: state, players };
  const pos = positionOf(state, target);
  if (!pos || !isLiberoHoldPosition(pos)) return { rotation: state, players };
  const rotation = sanitizeRotation(
    {
      ...state,
      liberoReplacedId: target,
      liberoActive: true,
    },
    players
  );
  return { rotation, players: syncStartingSix(rotation, players) };
}

export function takeLiberoOut(
  state: RotationState,
  players: RotationPlayer[]
): { rotation: RotationState; players: RotationPlayer[] } {
  if (!state.liberoId || !state.liberoActive) return { rotation: state, players };
  const rotation = sanitizeRotation(
    { ...state, liberoActive: false },
    players
  );
  return { rotation, players: syncStartingSix(rotation, players) };
}

function applyLiberoRotationRules(state: RotationState): RotationState {
  if (!state.liberoId || !state.liberoReplacedId) {
    return { ...state, liberoActive: false };
  }
  const replacedPos = positionOf(state, state.liberoReplacedId);
  const liberoActive = Boolean(replacedPos && isLiberoHoldPosition(replacedPos));
  return { ...state, liberoActive };
}

export function rotateOnce(
  state: RotationState,
  players: RotationPlayer[]
): { rotation: RotationState; players: RotationPlayer[] } {
  if (state.order.length < 2) return { rotation: state, players };
  const order = [...state.order.slice(1), state.order[0]];
  const rotated = applyLiberoRotationRules(
    sanitizeRotation(
      {
        order,
        liberoId: state.liberoId,
        liberoReplacedId: state.liberoReplacedId,
        liberoActive: state.liberoActive,
      },
      players
    )
  );
  return { rotation: rotated, players: syncStartingSix(rotated, players) };
}

export function sortedOnCourtIds(state: RotationState, players: RotationPlayer[]): string[] {
  return startingSixPlayers(state, players).map((player) => player.id);
}

export function restoreStartingLineup<T extends RotationPlayer>(
  start: RotationState,
  players: T[]
): { rotation: RotationState; players: T[] } {
  const rotation = sanitizeRotation(start, players);
  return { rotation, players: syncStartingSix(rotation, players) };
}

export function sanitizeStartingRotations(
  raw: unknown,
  players: RotationPlayer[],
  fallback: RotationState
): Record<"set1" | "set2" | "set3" | "set4" | "set5", RotationState> {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const sets = ["set1", "set2", "set3", "set4", "set5"] as const;
  const next = {} as Record<(typeof sets)[number], RotationState>;
  for (const setId of sets) {
    next[setId] = rec[setId] ? sanitizeRotation(rec[setId], players) : sanitizeRotation(fallback, players);
  }
  return next;
}
