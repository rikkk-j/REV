#!/usr/bin/env node
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { createApiServer } from "./api.js";
import { parseCli, USAGE } from "./cli-args.js";
import { Indexer } from "./indexer.js";
import { createJsonLogger } from "./logger.js";
import { createRpcSource } from "./rpc.js";
import { SqliteStore } from "./store/sqlite.js";

async function main(argv: string[]): Promise<number> {
  const config = parseCli(argv, process.env);

  if (config.command === "help") {
    process.stdout.write(USAGE);
    return 0;
  }

  const store = new SqliteStore(config.dbPath);
  await store.init();

  try {
    if (config.command === "query") {
      process.stdout.write(`${JSON.stringify(await store.query(config.query), null, 2)}\n`);
      return 0;
    }

    if (config.command === "gaps") {
      process.stdout.write(`${JSON.stringify(await store.listGaps(config.stream), null, 2)}\n`);
      return 0;
    }

    const logger = createJsonLogger(config.logLevel);
    const indexer = new Indexer({
      source: createRpcSource(config.rpcUrl),
      store,
      filters: config.filters,
      stream: config.stream,
      logger,
      ...(config.startLedger !== undefined ? { startLedger: config.startLedger } : {}),
      ...(config.pageSize !== undefined ? { pageSize: config.pageSize } : {}),
      ...(config.pollIntervalMs !== undefined ? { pollIntervalMs: config.pollIntervalMs } : {}),
    });

    const server =
      config.servePort !== undefined
        ? createApiServer(store, config.apiToken ? { apiToken: config.apiToken } : {})
        : null;
    if (server && config.servePort !== undefined) {
      server.listen(config.servePort, config.host);
      await once(server, "listening");
      const addr = server.address() as AddressInfo;
      logger.info("api listening", { host: addr.address, port: addr.port });
    }

    const shutdown = (): void => {
      logger.info("shutting down");
      indexer.stop();
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);

    await indexer.start();
    if (server) {
      server.close();
      await once(server, "close");
    }
    return 0;
  } finally {
    await store.close();
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    process.stderr.write(`error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  },
);
