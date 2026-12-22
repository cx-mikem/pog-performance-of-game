import { monitorEventLoopDelay, performance, PerformanceObserver, type EventLoopUtilization } from "node:perf_hooks";
import type { ServerSnapshot } from "./protocol";

const RESOLUTION_MS = 10;
const MB = 1024 * 1024;

/** The process the rooms live in. Measures from construction until `stop`. */
export class ProcessStats {
  private readonly delay = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
  private readonly gc = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) this.gcMs += entry.duration;
  });
  private gcMs = 0;
  private loop: EventLoopUtilization = performance.eventLoopUtilization();
  private cpu = process.cpuUsage();

  constructor() {
    this.delay.enable();
    this.gc.observe({ entryTypes: ["gc"] });
  }

  stop(): void {
    this.delay.disable();
    this.gc.disconnect();
  }

  /** The numbers since the last call. */
  sample(windowMs: number): Omit<ServerSnapshot["process"], "rooms" | "clients"> {
    const loop = performance.eventLoopUtilization();
    const cpu = process.cpuUsage();
    const memory = process.memoryUsage();
    const out = {
      pid: process.pid,
      uptimeS: Math.round(process.uptime()),
      loopPct: performance.eventLoopUtilization(loop, this.loop).utilization * 100,
      // The histogram holds the time between its own timers, which is the resolution when nothing is late.
      stallMs: Math.max(0, this.delay.max / 1e6 - RESOLUTION_MS),
      cpuPct: ((cpu.user + cpu.system - this.cpu.user - this.cpu.system) / 1000 / windowMs) * 100,
      gcMs: (this.gcMs * 1000) / windowMs,
      heapMb: memory.heapUsed / MB,
      rssMb: memory.rss / MB,
    };
    this.loop = loop;
    this.cpu = cpu;
    this.gcMs = 0;
    this.delay.reset();
    return out;
  }
}
