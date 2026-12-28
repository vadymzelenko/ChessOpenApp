import { parseUciInfo, type UciInfo } from '@chess-open/core';

/** How the scheduler talks to a Stockfish process (Web Worker or WebView). */
export interface EngineTransport {
  post: (command: string) => void;
  subscribe: (onLine: (line: string) => void) => void;
}

interface Job {
  fen: string;
  depth: number;
  multipv: number;
  onInfo: (info: UciInfo) => void;
  onDone?: (bestmove: string | null) => void;
}

export interface Engine {
  /**
   * Analyse `fen` to `depth`. `onInfo` gets every finished depth of every
   * line; `onDone` the best move. Returns a function that cancels the search.
   */
  analyse: (
    fen: string,
    opts: {
      depth: number;
      multipv?: number;
      onInfo: (info: UciInfo) => void;
      onDone?: (bestmove: string | null) => void;
    },
  ) => () => void;
}

/**
 * One engine, one search at a time: a new request stops the running search
 * and starts once its `bestmove` arrives (lines of a stopped search are ignored).
 */
export function createEngine(transport: EngineTransport): Engine {
  let started = false;
  let running = false;
  let active: Job | null = null;
  let queued: Job | null = null;
  let multipv = 1;

  const start = (job: Job) => {
    running = true;
    active = job;
    if (job.multipv !== multipv) {
      multipv = job.multipv;
      transport.post(`setoption name MultiPV value ${multipv}`);
    }
    transport.post(`position fen ${job.fen}`);
    transport.post(`go depth ${job.depth}`);
  };
  const boot = () => {
    if (started) return;
    started = true;
    transport.subscribe((line) => {
      if (line.startsWith('bestmove')) {
        const done = active;
        running = false;
        active = null;
        done?.onDone?.(line.split(' ')[1] ?? null);
        const next = queued;
        queued = null;
        if (next) start(next);
        return;
      }
      if (!active) return;
      const info = parseUciInfo(line);
      if (info && info.pv.length) active.onInfo(info);
    });
    transport.post('uci');
    transport.post('setoption name Hash value 32');
    transport.post('isready');
  };

  return {
    analyse(fen, { depth, multipv: mpv = 1, onInfo, onDone }) {
      boot();
      const job: Job = { fen, depth, multipv: mpv, onInfo, onDone };
      if (running) {
        if (active) transport.post('stop');
        active = null;
        queued?.onDone?.(null);
        queued = job;
      } else start(job);
      return () => {
        if (queued === job) queued = null;
        if (active === job) {
          active = null;
          transport.post('stop');
        }
      };
    },
  };
}

/** Promise helper: the final evaluation of a position (best line, last depth). */
export function evaluate(engine: Engine, fen: string, depth: number): Promise<UciInfo | null> {
  return new Promise((resolve) => {
    let last: UciInfo | null = null;
    engine.analyse(fen, {
      depth,
      onInfo: (info) => {
        if (info.multipv === 1) last = info;
      },
      onDone: () => resolve(last),
    });
  });
}

/** Promise helper: the top `multipv` lines at the final depth, best first. */
export function evaluateLines(
  engine: Engine,
  fen: string,
  depth: number,
  multipv: number,
): Promise<UciInfo[]> {
  return new Promise((resolve) => {
    const lines = new Map<number, UciInfo>();
    engine.analyse(fen, {
      depth,
      multipv,
      onInfo: (info) => {
        // Keep the deepest result of every line.
        const prev = lines.get(info.multipv);
        if (!prev || info.depth >= prev.depth) lines.set(info.multipv, info);
      },
      onDone: () => resolve([...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, i]) => i)),
    });
  });
}
