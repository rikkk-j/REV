import { effectiveLimit, matchesQuery } from "../query.js";
import type {
  Checkpoint,
  EventPageResult,
  EventQuery,
  EventStore,
  Gap,
  IndexedEvent,
} from "../types.js";

/** Non-persistent store, intended for tests and quick experiments. */
export class MemoryStore implements EventStore {
  private events = new Map<string, IndexedEvent>();
  private checkpoints = new Map<string, Checkpoint>();
  private gaps: Gap[] = [];
  private nextGapId = 1;

  async init(): Promise<void> {}

  async commit(batch: { events: IndexedEvent[]; checkpoint: Checkpoint }): Promise<number> {
    let inserted = 0;
    for (const e of batch.events) {
      if (!this.events.has(e.id)) {
        this.events.set(e.id, structuredClone(e));
        inserted++;
      }
    }
    this.checkpoints.set(batch.checkpoint.stream, { ...batch.checkpoint });
    return inserted;
  }

  async getCheckpoint(stream: string): Promise<Checkpoint | null> {
    const cp = this.checkpoints.get(stream);
    return cp ? { ...cp } : null;
  }

  async clearCheckpoint(stream: string): Promise<void> {
    this.checkpoints.delete(stream);
  }

  async recordGap(gap: Omit<Gap, "id" | "detectedAt">): Promise<void> {
    this.gaps.push({ ...gap, id: this.nextGapId++, detectedAt: new Date().toISOString() });
  }

  async listGaps(stream?: string): Promise<Gap[]> {
    return this.gaps
      .filter((g) => stream === undefined || g.stream === stream)
      .map((g) => ({ ...g }));
  }

  async query(query: EventQuery): Promise<EventPageResult> {
    const limit = effectiveLimit(query.limit);
    const matched = [...this.events.values()]
      .filter((e) => matchesQuery(e, query))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const page = matched.slice(0, limit);
    const last = page[page.length - 1];
    return {
      events: page.map((e) => structuredClone(e)),
      nextCursor: matched.length > limit && last ? last.id : null,
    };
  }

  async close(): Promise<void> {}
}
