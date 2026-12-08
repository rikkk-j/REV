import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isEventType } from "./filters.js";
import type { EventQuery, EventStore } from "./types.js";

export interface ApiOptions {
  /** Optional bearer token. When set, every route except `/health` requires it. */
  apiToken?: string;
}

class BadRequest extends Error {}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
  });
  res.end(payload);
}

function intParam(params: URLSearchParams, name: string): number | undefined {
  const raw = params.get(name);
  if (raw === null || raw === "") return undefined;
  if (!/^\d+$/.test(raw)) throw new BadRequest(`"${name}" must be a non-negative integer`);
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) throw new BadRequest(`"${name}" is out of range`);
  return n;
}

/** Translate URL query parameters into an {@link EventQuery}. Exported for tests. */
export function parseEventQuery(params: URLSearchParams): EventQuery {
  const query: EventQuery = {};
  const contractId = params.get("contractId");
  if (contractId) query.contractId = contractId;
  const type = params.get("type");
  if (type) {
    if (!isEventType(type)) throw new BadRequest(`"type" must be contract or system`);
    query.type = type;
  }
  const topic0 = params.get("topic0");
  if (topic0) query.topic0 = topic0;
  const after = params.get("after");
  if (after) query.after = after;
  const fromLedger = intParam(params, "fromLedger");
  if (fromLedger !== undefined) query.fromLedger = fromLedger;
  const toLedger = intParam(params, "toLedger");
  if (toLedger !== undefined) query.toLedger = toLedger;
  const limit = intParam(params, "limit");
  if (limit !== undefined) query.limit = limit;
  return query;
}

function authorized(req: IncomingMessage, token: string | undefined): boolean {
  if (!token) return true;
  return req.headers.authorization === `Bearer ${token}`;
}

/**
 * Read-only REST API over an {@link EventStore}.
 *
 * - `GET /health`
 * - `GET /events?contractId=&type=&topic0=&fromLedger=&toLedger=&limit=&after=`
 * - `GET /gaps?stream=`
 *
 * Call `.listen(port, host)` on the returned server. Bind to 127.0.0.1 unless
 * you put it behind a reverse proxy.
 */
export function createApiServer(store: EventStore, options: ApiOptions = {}): Server {
  return createServer((req, res) => {
    void handle(req, res).catch((err: unknown) => {
      if (err instanceof BadRequest) return sendJson(res, 400, { error: err.message });
      sendJson(res, 500, { error: "internal error" });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== "GET") {
      res.setHeader("allow", "GET");
      return sendJson(res, 405, { error: "method not allowed" });
    }
    const url = new URL(req.url ?? "/", "http://localhost");

    if (url.pathname === "/health") return sendJson(res, 200, { status: "ok" });

    if (!authorized(req, options.apiToken)) {
      return sendJson(res, 401, { error: "missing or invalid bearer token" });
    }

    if (url.pathname === "/events") {
      return sendJson(res, 200, await store.query(parseEventQuery(url.searchParams)));
    }
    if (url.pathname === "/gaps") {
      const stream = url.searchParams.get("stream") ?? undefined;
      return sendJson(res, 200, { gaps: await store.listGaps(stream) });
    }
    return sendJson(res, 404, { error: "not found" });
  }
}
