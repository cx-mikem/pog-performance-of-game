import { patchMethod } from "../core/patch";
import type { PogSink } from "../core/Telemetry";
import { byteSize } from "./byteSize";
import { attachServer, type ServerRoomLike } from "./serverMonitor";

export interface ColyseusRoomLike {
  send: (type: any, message?: any) => void;
  /** Colyseus signal: call to register, `.remove(cb)` to unregister. */
  onLeave: ((cb: (code: number) => void) => unknown) & { remove?: (cb: (code: number) => void) => void };
  onMessage?: ServerRoomLike["onMessage"];
  connection?: unknown;
}

/**
 * Colyseus telemetry:
 *  - messages out, counted per type, by wrapping `room.send`;
 *  - bytes in and out, read from the room's WebSocket, so they are the real
 *    encoded sizes and nothing is serialised a second time;
 *  - the server tab, while the overlay is open, if the server runs POG-server.
 *
 * There is deliberately no `onMessage("*")` hook: Colyseus sends only messages
 * without a handler of their own there, so it would count the wrong set, and
 * it would silence the SDK's "unregistered message" warning.
 */
export function attachColyseus(room: ColyseusRoomLike, pog: PogSink): () => void {
  const cleanups = [
    patchMethod(room, "send", (send, isActive) => function (this: unknown, type: any, ...rest: any[]) {
      if (isActive()) pog.countMessage("out", type);
      return (send as (...a: any[]) => void).call(room, type, ...rest);
    }),
  ];

  const transport = (room.connection as { transport?: { ws?: WebSocket; webSocket?: WebSocket } } | undefined)?.transport;
  const ws = transport?.ws ?? transport?.webSocket;
  if (ws) {
    const onMessage = (e: MessageEvent): void => pog.trackBytes("in", byteSize(e.data));
    ws.addEventListener("message", onMessage);
    cleanups.push(() => ws.removeEventListener("message", onMessage));
    cleanups.push(patchMethod(ws, "send", (send, isActive) => (data) => {
      if (isActive()) pog.trackBytes("out", byteSize(data));
      send.call(ws, data);
    }));
  }

  const onLeave = (code: number): void => pog.markEvent("colyseus:leave", { code });
  room.onLeave(onLeave);
  cleanups.push(() => room.onLeave.remove?.(onLeave));

  if (pog.server && room.onMessage) {
    cleanups.push(attachServer(room as ServerRoomLike, pog.server, () => pog.isVisible === true));
  }

  return () => { for (const fn of cleanups.splice(0)) fn(); };
}
