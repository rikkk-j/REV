import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { effectiveLimit } from "../query.js";
import type {
  Checkpoint,
  EventPageResult,
  EventQuery,
  EventStore,
  EventType,
  Gap,
  IndexedEvent,
} from "../types.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS events (
  id              TEXT PRIMARY KEY,
  type            TEXT NOT NULL,
  ledger          INTEGER NOT NULL,
  ledger_closed_at TEXT NOT NULL,
  tx_hash         TEXT NOT NULL,
  tx_index        INTEGER NOT NULL,
  op_index        INTEGER NOT NULL,
  contract_id     TEXT,
  topic0          TEXT,
  topics          TEXT NOT NULL,
  value           TEXT NOT NULL,
  decoded_topics  TEXT NOT NULL,
  decoded_value   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_contract_idx ON events (contract_id, id);
CREATE INDEX IF NOT EXISTS events_ledger_idx ON events (ledger);
CREATE INDEX IF NOT EXISTS events_topic0_idx ON events (topic0, id);

CREATE TABLE IF NOT EXISTS checkpoints (
  stream     TEXT PRIMARY KEY,
  cursor     TEXT NOT NULL,
  ledger     INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gaps (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  stream      TEXT NOT NULL,
  from_ledger INTEGER NOT NULL,
  to_ledger   INTEGER NOT NULL,
  detected_at TEXT NOT NULL
);
`;

type Row = Record<string, string | number | null | bigint | Uint8Array>;

function rowToEvent(row: Row): IndexedEvent {
  return {
    id: String(row["id"]),
    type: String(row["type"]) as EventType,
    ledger: Number(row["ledger"]),
    ledgerClosedAt: String(row["ledger_closed_at"]),
    txHash: String(row["tx_hash"]),
    transactionIndex: Number(row["tx_index"]),
    operationIndex: Number(row["op_index"]),
    contractId: row["contract_id"] === null ? null : String(row["contract_id"]),
    topics: JSON.parse(String(row["topics"])) as string[],
    value: String(row["value"]),
    decodedTopics: JSON.parse(String(row["decoded_topics"])) as unknown[],
    decodedValue: JSON.parse(String(row["decoded_value"])) as unknown,
  };
}

/**
 * SQLite-backed store using Node's built-in `node:sqlite` (no native addon to
 * compile). Pass `":memory:"` for an ephemeral database.
 */
export class SqliteStore implements EventStore {
  private db: DatabaseSync | null = null;

  constructor(private readonly path: string) {}

  private get conn(): DatabaseSync {
    if (!this.db) throw new Error("SqliteStore is not initialised: call init() first");
    return this.db;
  }

  async init(): Promise<void> {
    if (this.db) return;
    this.db = new DatabaseSync(this.path);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.db.exec(SCHEMA);
  }

  async commit(batch: { events: IndexedEvent[]; checkpoint: Checkpoint }): Promise<number> {
    const db = this.conn;
    const insert = db.prepare(
      `INSERT OR IGNORE INTO events
       (id, type, ledger, ledger_closed_at, tx_hash, tx_index, op_index, contract_id,
        topic0, topics, value, decoded_topics, decoded_value)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const upsertCheckpoint = db.prepare(
      `INSERT INTO checkpoints (stream, cursor, ledger, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(stream) DO UPDATE SET
         cursor = excluded.cursor, ledger = excluded.ledger, updated_at = excluded.updated_at`,
    );

    let inserted = 0;
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const e of batch.events) {
        const first = e.decodedTopics[0];
        const res = insert.run(
          e.id,
          e.type,
          e.ledger,
          e.ledgerClosedAt,
          e.txHash,
          e.transactionIndex,
          e.operationIndex,
          e.contractId,
          typeof first === "string" ? first : null,
          JSON.stringify(e.topics),
          e.value,
          JSON.stringify(e.decodedTopics),
          JSON.stringify(e.decodedValue ?? null),
        );
        inserted += Number(res.changes);
      }
      upsertCheckpoint.run(
        batch.checkpoint.stream,
        batch.checkpoint.cursor,
        batch.checkpoint.ledger,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return inserted;
  }

  async getCheckpoint(stream: string): Promise<Checkpoint | null> {
    const row = this.conn
      .prepare("SELECT stream, cursor, ledger FROM checkpoints WHERE stream = ?")
      .get(stream) as Row | undefined;
    if (!row) return null;
    return {
      stream: String(row["stream"]),
      cursor: String(row["cursor"]),
      ledger: Number(row["ledger"]),
    };
  }

  async clearCheckpoint(stream: string): Promise<void> {
    this.conn.prepare("DELETE FROM checkpoints WHERE stream = ?").run(stream);
  }

  async recordGap(gap: Omit<Gap, "id" | "detectedAt">): Promise<void> {
    this.conn
      .prepare("INSERT INTO gaps (stream, from_ledger, to_ledger, detected_at) VALUES (?, ?, ?, ?)")
      .run(gap.stream, gap.fromLedger, gap.toLedger, new Date().toISOString());
  }

  async listGaps(stream?: string): Promise<Gap[]> {
    const rows = (
      stream === undefined
        ? this.conn.prepare("SELECT * FROM gaps ORDER BY id").all()
        : this.conn.prepare("SELECT * FROM gaps WHERE stream = ? ORDER BY id").all(stream)
    ) as Row[];
    return rows.map((r) => ({
      id: Number(r["id"]),
      stream: String(r["stream"]),
      fromLedger: Number(r["from_ledger"]),
      toLedger: Number(r["to_ledger"]),
      detectedAt: String(r["detected_at"]),
    }));
  }

  async query(query: EventQuery): Promise<EventPageResult> {
    const limit = effectiveLimit(query.limit);
    const where: string[] = [];
    const params: SQLInputValue[] = [];

    if (query.contractId !== undefined) {
      where.push("contract_id = ?");
      params.push(query.contractId);
    }
    if (query.type !== undefined) {
      where.push("type = ?");
      params.push(query.type);
    }
    if (query.topic0 !== undefined) {
      where.push("topic0 = ?");
      params.push(query.topic0);
    }
    if (query.fromLedger !== undefined) {
      where.push("ledger >= ?");
      params.push(query.fromLedger);
    }
    if (query.toLedger !== undefined) {
      where.push("ledger <= ?");
      params.push(query.toLedger);
    }
    if (query.after !== undefined) {
      where.push("id > ?");
      params.push(query.after);
    }

    const sql = `SELECT * FROM events ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
                 ORDER BY id ASC LIMIT ?`;
    const rows = this.conn.prepare(sql).all(...params, limit + 1) as Row[];
    const page = rows.slice(0, limit).map(rowToEvent);
    const last = page[page.length - 1];
    return { events: page, nextCursor: rows.length > limit && last ? last.id : null };
  }

  async close(): Promise<void> {
    this.db?.close();
    this.db = null;
  }
}
