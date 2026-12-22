import { patchMethod } from "../core/patch";
import type { PogSink } from "../core/Telemetry";
import { byteSize } from "./byteSize";

export interface WebSocketAdapterOptions {
  /** Name the channel a message belongs to, in both directions. Default: everything is "ws". */
  channelOf?: (data: any) => string;
}

export function attachWebSocket(ws: WebSocket, pog: PogSink, opts: WebSocketAdapterOptions = {}): () => void {
  const channelOf = opts.channelOf ?? (() => "ws");
  const onMessage = (e: MessageEvent): void => pog.recordMessage("in", channelOf(e.data), byteSize(e.data), e.data);
  const onOpen = (): void => pog.markEvent("ws:open");
  const onClose = (e: CloseEvent): void => pog.markEvent("ws:close", { code: e.code, reason: e.reason });
  const onError = (): void => pog.markEvent("ws:error");

  ws.addEventListener("message", onMessage);
  ws.addEventListener("open", onOpen);
  ws.addEventListener("close", onClose);
  ws.addEventListener("error", onError);
  const restoreSend = patchMethod(ws, "send", (send, isActive) => (data) => {
    if (isActive()) pog.recordMessage("out", channelOf(data), byteSize(data), data);
    send.call(ws, data);
  });

  return () => {
    ws.removeEventListener("message", onMessage);
    ws.removeEventListener("open", onOpen);
    ws.removeEventListener("close", onClose);
    ws.removeEventListener("error", onError);
    restoreSend();
  };
}
