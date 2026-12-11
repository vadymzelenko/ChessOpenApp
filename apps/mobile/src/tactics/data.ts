import { decodeTactics, type Tactic, type TacticsFile } from '@chess-open/core';

import raw from '@/assets/tactics.json';

let cache: Tactic[] | null = null;

/** Real-game tasks (Lichess puzzle database, CC0), decoded on first use. */
export function allTactics(): Tactic[] {
  cache ??= decodeTactics(raw as TacticsFile);
  return cache;
}

let byId: Map<string, Tactic> | null = null;
export function tacticById(id: string): Tactic | undefined {
  byId ??= new Map(allTactics().map((t) => [t.id, t]));
  return byId.get(id);
}
