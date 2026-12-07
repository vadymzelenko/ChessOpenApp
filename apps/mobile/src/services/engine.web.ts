import { createEngine } from './engineCore';

/** Site base path, read from the bundle URL (works under GitHub Pages' /<repo>/). */
function basePath(): string {
  const src = [...document.scripts].map((s) => s.src).find((s) => s.includes('/_expo/'));
  return src ? new URL(src).pathname.split('/_expo/')[0]! : '';
}

let worker: Worker | null = null;

/**
 * Stockfish 19 (lite WASM, single thread — no special headers needed) in a
 * Web Worker, started on first use.
 */
export const engine = createEngine({
  post: (command) => worker?.postMessage(command),
  subscribe: (onLine) => {
    worker = new Worker(`${basePath()}/engine/stockfish-19-lite-single.js`);
    worker.onmessage = (e: MessageEvent<string>) => onLine(String(e.data));
  },
});

export const engineAvailable =
  typeof window !== 'undefined' &&
  typeof Worker !== 'undefined' &&
  typeof WebAssembly !== 'undefined';
