import { indexPack, trustPack, type OpeningPack, type PackIndex } from '@chess-open/core';

import caroKann from '@/assets/packs/caro-kann.json';
import london from '@/assets/packs/london.json';
import slav from '@/assets/packs/slav.json';

/**
 * Packs shipped inside the app (ТЗ §11: MVP packs are embedded; downloadable
 * packs come later). Each pack is indexed once, on first use.
 */
const SOURCES: Record<string, unknown> = { london, 'caro-kann': caroKann, slav };

export const PACK_IDS = Object.keys(SOURCES);

const cache = new Map<string, PackIndex | null>();

export function getPack(id: string): PackIndex | null {
  if (cache.has(id)) return cache.get(id)!;
  const source = SOURCES[id];
  let result: PackIndex | null = null;
  if (source) {
    // Validated by the build pipeline (`npm run pack:build`); full validation here
    // replays every move and froze phones for seconds on start.
    const pack = trustPack(source);
    if (pack) result = indexPack(pack);
    else console.warn(`Pack ${id} has an unknown format`);
  }
  cache.set(id, result);
  return result;
}

/** Title and side of a pack without indexing it (cheap; for cards and lists). */
export function packMeta(id: string): OpeningPack['meta'] | null {
  return trustPack(SOURCES[id])?.meta ?? null;
}
