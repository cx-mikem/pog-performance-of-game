import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { monitorColyseus } from "./monitorColyseus";

/**
 * Loads POG-server into a game server without touching its code:
 *   NODE_OPTIONS="--import performance-of-game/server/register" npm start
 * It takes the Colyseus the game itself uses, found from the folder the server
 * starts in, and lets clients in by the default rule: nobody in production.
 */
const fromGame = createRequire(join(process.cwd(), "noop.js"));
const find = (): string | null => {
  for (const name of ["@colyseus/core", "colyseus"]) {
    try {
      return fromGame.resolve(name);
    } catch { /* try the next one */ }
  }
  return null;
};
const path = find();
// Tools the command starts first (npm, tsx) load this too. Only a folder with Colyseus is a game.
if (path) {
  const colyseus = await import(pathToFileURL(path).href);
  const Room = colyseus.Room ?? colyseus.default?.Room;
  if (Room) monitorColyseus(Room);
}
