/** Colyseus frame codes. The top three bits of the first byte are flags. */
export const CODE_MASK = 0x1f;
const ROOM_DATA = 13, ROOM_STATE = 14, ROOM_STATE_PATCH = 15, ROOM_DATA_BYTES = 17, ROOM_RESPONSE = 22;
export const ROOM_INPUT_RELIABLE = 19, ROOM_INPUT_UNRELIABLE = 20;

/** What an outgoing frame is: the message type, or a name in brackets for Colyseus' own frames. */
export function frameType(data: Uint8Array): string {
  switch (data[0] & CODE_MASK) {
    case ROOM_DATA:
    case ROOM_DATA_BYTES: return messageType(data);
    case ROOM_STATE_PATCH: return "(state patch)";
    case ROOM_STATE: return "(full state)";
    case ROOM_RESPONSE: return "(request reply)";
    default: return "(protocol)";
  }
}

/** The type follows the code as a msgpack string or number. */
function messageType(data: Uint8Array): string {
  const head = data[1];
  if (head < 0x80) return String(head);
  if (head === 0xcc) return String(data[2]);
  if (head === 0xcd) return String(data[2] | (data[3] << 8));
  let at = 2, length = 0;
  if ((head & 0xe0) === 0xa0) length = head & 0x1f;
  else if (head === 0xd9) length = data[at++];
  else return "(unreadable type)";
  return Buffer.from(data.buffer, data.byteOffset + at, length).toString("utf8");
}
