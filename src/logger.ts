import type { Logger } from "./types.js";

/** Logger that discards everything. */
export const silentLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
};

/** One JSON object per line on stdout/stderr, easy to ship to a log aggregator. */
export function createJsonLogger(level: "debug" | "info" | "warn" | "error" = "info"): Logger {
  const order = { debug: 0, info: 1, warn: 2, error: 3 } as const;
  const emit =
    (lvl: keyof typeof order) =>
    (msg: string, meta?: Record<string, unknown>): void => {
      if (order[lvl] < order[level]) return;
      const line = JSON.stringify({ time: new Date().toISOString(), level: lvl, msg, ...meta });
      (lvl === "error" || lvl === "warn" ? process.stderr : process.stdout).write(`${line}\n`);
    };
  return { debug: emit("debug"), info: emit("info"), warn: emit("warn"), error: emit("error") };
}
