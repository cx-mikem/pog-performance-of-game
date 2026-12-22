# POS: Performance Of Server

**Not built yet.** This folder holds the plan, so the two products have clear edges from the start.

POS is to a [Colyseus](https://colyseus.io) server what [POG](../pog) is to the browser: it answers "is the server keeping
up, and if not, which room and which part of it?"

## Where the line is

| Question | Product |
| --- | --- |
| Is the frame late, and is it update or rendering? | POG |
| How many bytes and messages does *this* player send and receive? | POG |
| How far is a predicted position from the server's? | POG |
| Is the simulation tick within its budget? | POS |
| What does each room cost, and how large are its state patches? | POS |
| Is the process itself healthy (event-loop delay, memory)? | POS |

POG runs in one player's browser and POS in the server process. They share no runtime state.

## Proposed first version

A proposal, open to change:

- **Per room:** tick time against its budget (mean, p95, worst), clients, patch size and patch rate, messages in by type,
  time spent in each message handler.
- **Per process:** event-loop delay, memory, garbage-collection pauses, number of rooms.
- **Output:** a snapshot as JSON over an endpoint the game protects itself, and the same session-export idea as POG.
- **Rule:** no per-tick allocation, and nothing collected when it is switched off.

POG's metric core (`packages/pog/src/core`: series, buckets, ring buffers) does not depend on a browser and is the
starting point. It becomes a shared package when POS needs it, not before.

Ideas and needs: open an [issue](https://github.com/cx-mikem/pog-performance-of-game/issues).
