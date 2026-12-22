# POG-server

**Not built yet.** This folder holds the plan, so the two products have clear edges from the start.

POG-server is to a [Colyseus](https://colyseus.io) server what [POG-client](../pog-client) is to the browser: it answers "is the server keeping
up, and if not, which room and which part of it?"

## Where the line is

| Question | Product |
| --- | --- |
| Is the frame late, and is it update or rendering? | POG-client |
| How many bytes and messages does *this* player send and receive? | POG-client |
| How far is a predicted position from the server's? | POG-client |
| Is the simulation tick within its budget? | POG-server |
| What does each room cost, and how large are its state patches? | POG-server |
| Is the process itself healthy (event-loop delay, memory)? | POG-server |

POG-client runs in one player's browser and POG-server in the server process. They share no runtime state.

## Proposed first version

A proposal, open to change:

- **Per room:** tick time against its budget (mean, p95, worst), clients, patch size and patch rate, messages in by type,
  time spent in each message handler.
- **Per process:** event-loop delay, memory, garbage-collection pauses, number of rooms.
- **Output:** a snapshot as JSON over an endpoint the game protects itself, and the same session-export idea as POG-client.
- **Rule:** no per-tick allocation, and nothing collected when it is switched off.

POG-client's metric core (`packages/pog-client/src/core`: series, buckets, ring buffers) does not depend on a browser and is the
starting point. It becomes a shared package when POG-server needs it, not before.

Ideas and needs: open an [issue](https://github.com/cx-mikem/pog-performance-of-game/issues).
