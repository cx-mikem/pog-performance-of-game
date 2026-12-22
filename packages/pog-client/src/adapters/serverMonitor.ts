import {
  POG_MESSAGE, POG_PROTOCOL_VERSION, WATCH_FRAME, WATCH_RENEW_MS, type ServerSnapshot,
} from "../../../pog-server/src/protocol";
import type { ServerInspector } from "../inspectors/ServerInspector";

export interface ServerRoomLike {
  onMessage: (type: any, cb: (message: any) => void) => unknown;
  connection?: unknown;
}

const CHECK_MS = 500;

/**
 * Ask the room's server for its numbers while `isWatched()` is true, and hand
 * them to `server`. Asking is repeated, so it survives a reconnect; the server
 * stops sending soon after the asking stops.
 */
export function attachServer(room: ServerRoomLike, server: ServerInspector, isWatched: () => boolean): () => void {
  let attached = true;
  let nextAsk = 0;
  const off = room.onMessage(POG_MESSAGE, (s: ServerSnapshot) => {
    if (attached && s?.v === POG_PROTOCOL_VERSION) server.ingest(s);
  });
  const check = (): void => {
    if (!isWatched()) {
      nextAsk = 0;
      return;
    }
    const now = performance.now();
    if (now < nextAsk) return;
    // Read each time: a reconnected room has a new connection.
    const connection = room.connection as { isOpen?: boolean; send?: (data: Uint8Array) => void } | undefined;
    if (!connection?.send || connection.isOpen === false) return;
    nextAsk = now + WATCH_RENEW_MS;
    server.asked(now);
    try {
      connection.send(WATCH_FRAME);
    } catch { /* closing: ask again on the next connection */ }
  };
  check();
  const timer = setInterval(check, CHECK_MS);
  return () => {
    attached = false;
    clearInterval(timer);
    if (typeof off === "function") off();
    server.clear();
  };
}
