import { createEngine } from './engineCore';

/**
 * Native: Stockfish runs inside a hidden WebView (<EngineHost/>), because the
 * app's JS engine cannot run WebAssembly. Commands sent before the WebView is
 * ready wait in a queue.
 */
let post: ((command: string) => void) | null = null;
const pending: string[] = [];
let listener: ((line: string) => void) | null = null;
let requested = false;
const watchers = new Set<() => void>();

export const engineBridge = {
  /** The WebView started the engine; flush queued commands. */
  attach(send: (command: string) => void) {
    post = send;
    for (const c of pending.splice(0)) send(c);
  },
  detach() {
    post = null;
  },
  line(line: string) {
    listener?.(line);
  },
  /** <EngineHost/> renders the WebView only once something needs the engine. */
  isRequested: () => requested,
  subscribe(cb: () => void) {
    watchers.add(cb);
    return () => watchers.delete(cb);
  },
};

export const engine = createEngine({
  post: (command) => (post ? post(command) : pending.push(command)),
  subscribe: (onLine) => {
    listener = onLine;
    requested = true;
    watchers.forEach((w) => w());
  },
});

export const engineAvailable = true;
