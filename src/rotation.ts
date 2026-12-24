export const ROTATION_POSITIONS = [1, 2, 3, 4, 5, 6] as const;
export type RotationPosition = (typeof ROTATION_POSITIONS)[number];

export interface RotationPlayer {
  id: string;
  onCourt: boolean;
}

export interface RotationState {
  /** On-court player ids. Index 0 is position 1, the serving position. */
  order: string[];
  liberoId: string | null;
  /** Player the libero is covering, kept across rotations. */
  liberoReplacedId: string | null;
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
  return { order: [], liberoId: null, liberoReplacedId: null };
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
  const court = onCourtIds(players);
  const courtSet = new Set(court);
  const seen = new Set<string>();
  const order: string[] = [];

  if (Array.isArray(rec.order)) {
    for (const item of rec.order) {
      if (typeof item !== "string" || !courtSet.has(item) || seen.has(item)) continue;
      seen.add(item);
      order.push(item);
    }
  }
  for (const id of court) {
    if (!seen.has(id)) order.push(id);
  }

  const liberoId =
    typeof rec.liberoId === "string" && known.has(rec.liberoId) ? rec.liberoId : null;
  let liberoReplacedId =
    typeof rec.liberoReplacedId === "string" && known.has(rec.liberoReplacedId)
      ? rec.liberoReplacedId
      : null;
  if (liberoReplacedId === liberoId) liberoReplacedId = null;
  if (liberoId && courtSet.has(liberoId) && liberoReplacedId && courtSet.has(liberoReplacedId)) {
    liberoReplacedId = null;
  }
  if (liberoId && !courtSet.has(liberoId) && liberoReplacedId && !courtSet.has(liberoReplacedId)) {
    liberoReplacedId = null;
  }

  return { order, liberoId, liberoReplacedId };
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
  if (!liberoId) return { ...state, liberoId: null, liberoReplacedId: null };
  if (state.liberoId === liberoId) return state;
  return { ...state, liberoId, liberoReplacedId: null };
}

function withCourtFlags(
  players: RotationPlayer[],
  onCourt: Set<string>
): RotationPlayer[] {
  return players.map((player) =>
    player.onCourt === onCourt.has(player.id) ? player : { ...player, onCourt: onCourt.has(player.id) }
  );
}

function applyOrder(
  players: RotationPlayer[],
  order: string[]
): RotationPlayer[] {
  return withCourtFlags(players, new Set(order));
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

  const rotation = sanitizeRotation(
    { order, liberoId: state.liberoId, liberoReplacedId },
    nextPlayers
  );
  return { rotation, players: applyOrder(nextPlayers, rotation.order) };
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
    { order: state.order, liberoId: state.liberoId, liberoReplacedId },
    nextPlayers
  );
  return { rotation, players: applyOrder(nextPlayers, rotation.order) };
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

function swapLibero(
  state: RotationState,
  players: RotationPlayer[],
  targetId: string
): { rotation: RotationState; players: RotationPlayer[] } {
  const liberoId = state.liberoId;
  if (!liberoId) return { rotation: state, players };
  return replaceInRotation(
    { ...state, liberoReplacedId: targetId },
    players,
    targetId,
    liberoId
  );
}

export function liberoTargetId(state: RotationState): string | null {
  if (!state.liberoId) return null;
  if (state.order.includes(state.liberoId)) return null;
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
  const libero = playerById(players, state.liberoId);
  if (!libero || libero.onCourt) return { rotation: state, players };
  const target = targetId ?? liberoTargetId(state);
  if (!target) return { rotation: state, players };
  const pos = positionOf(state, target);
  if (!pos || !isLiberoHoldPosition(pos)) return { rotation: state, players };
  return swapLibero(state, players, target);
}

export function takeLiberoOut(
  state: RotationState,
  players: RotationPlayer[]
): { rotation: RotationState; players: RotationPlayer[] } {
  const liberoId = state.liberoId;
  const replacedId = state.liberoReplacedId;
  if (!liberoId || !replacedId) return { rotation: state, players };
  if (!state.order.includes(liberoId)) return { rotation: state, players };
  const replaced = playerById(players, replacedId);
  if (!replaced || replaced.onCourt) return { rotation: state, players };
  return replaceInRotation(state, players, liberoId, replacedId);
}

function applyLiberoRotationRules(
  state: RotationState,
  players: RotationPlayer[]
): { rotation: RotationState; players: RotationPlayer[] } {
  const liberoId = state.liberoId;
  if (!liberoId) return { rotation: state, players };

  const liberoPos = positionOf(state, liberoId);
  if (liberoPos && (liberoPos === 1 || isFrontRow(liberoPos))) {
    if (state.liberoReplacedId) {
      return takeLiberoOut(state, players);
    }
    return { rotation: state, players };
  }

  if (!state.order.includes(liberoId) && state.liberoReplacedId) {
    const replacedPos = positionOf(state, state.liberoReplacedId);
    if (replacedPos && isLiberoHoldPosition(replacedPos)) {
      return bringLiberoIn(state, players, state.liberoReplacedId);
    }
  }

  return { rotation: state, players };
}

export function rotateOnce(
  state: RotationState,
  players: RotationPlayer[]
): { rotation: RotationState; players: RotationPlayer[] } {
  if (state.order.length < 2) return { rotation: state, players };
  const order = [...state.order.slice(1), state.order[0]];
  const rotated = sanitizeRotation(
    { order, liberoId: state.liberoId, liberoReplacedId: state.liberoReplacedId },
    players
  );
  return applyLiberoRotationRules(rotated, applyOrder(players, rotated.order));
}

export function sortedOnCourtIds(state: RotationState, players: RotationPlayer[]): string[] {
  const court = onCourtIds(players);
  const ordered = state.order.filter((id) => court.includes(id));
  for (const id of court) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered;
}
