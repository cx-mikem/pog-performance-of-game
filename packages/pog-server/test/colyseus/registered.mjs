// A game that never mentions POG-server, started with `--import performance-of-game/server/register`.
import { createRequire } from "node:module";
import { join } from "node:path";
import { attachColyseus, Pog } from "../../../pog-client/dist/index.js";

const [dir, sdkName, port] = process.argv.slice(2);
const require = createRequire(join(dir, "x.js"));
const { Server, Room } = require("@colyseus/core");
const { WebSocketTransport } = require("@colyseus/ws-transport");
const { Client } = require(sdkName);

class Arena extends Room { onCreate() { this.setSimulationInterval(() => {}, 50); } }
const server = new Server({ transport: new WebSocketTransport(), greet: false });
server.define("arena", Arena);
await server.listen(Number(port));
const room = await new Client(`ws://localhost:${port}`).joinOrCreate("arena");
const pog = new Pog();
pog.visible = true;
attachColyseus(room, pog);
await new Promise((r) => setTimeout(r, 2600));
const expected = process.env.NODE_ENV === "production" ? "waiting" : "live";
const ok = pog.server.status() === expected;
console.log(`${ok ? "ok  " : "FAIL"} loaded with --import, NODE_ENV=${process.env.NODE_ENV ?? ""}: ${pog.server.status()}`);
process.exit(ok ? 0 : 1);
