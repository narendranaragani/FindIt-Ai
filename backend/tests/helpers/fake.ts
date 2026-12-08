import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { vi } from 'vitest';

/* ------------------------------------------------------------------ */
/* Minimal in-memory Firestore (only the API surface the backend uses) */
/* ------------------------------------------------------------------ */

const ALREADY_EXISTS = 6;
const NOT_FOUND = 5;

type Doc = Record<string, unknown>;

function isServerTimestamp(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { isEqual?: unknown }).isEqual === 'function' &&
    (value as { isEqual: (o: unknown) => boolean }).isEqual(FieldValue.serverTimestamp())
  );
}

function resolve(value: unknown): unknown {
  if (isServerTimestamp(value)) return Timestamp.now();
  if (Array.isArray(value)) return value.map(resolve);
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v)]));
  }
  return value;
}

function firestoreError(code: number, message: string): Error {
  return Object.assign(new Error(message), { code });
}

class FakeSnapshot {
  constructor(
    readonly id: string,
    private readonly value: Doc | undefined
  ) {}
  get exists(): boolean {
    return this.value !== undefined;
  }
  data(): Doc | undefined {
    return this.value ? (resolve(this.value) as Doc) : undefined;
  }
}

class FakeDocRef {
  constructor(
    private readonly db: FakeFirestore,
    readonly collectionName: string,
    readonly id: string
  ) {}
  private table(): Map<string, Doc> {
    return this.db.table(this.collectionName);
  }
  async get(): Promise<FakeSnapshot> {
    return new FakeSnapshot(this.id, this.table().get(this.id));
  }
  async create(data: Doc): Promise<void> {
    if (this.table().has(this.id)) throw firestoreError(ALREADY_EXISTS, 'already exists');
    this.table().set(this.id, resolve(data) as Doc);
  }
  async set(data: Doc): Promise<void> {
    this.table().set(this.id, resolve(data) as Doc);
  }
  async update(fields: Doc): Promise<void> {
    const current = this.table().get(this.id);
    if (!current) throw firestoreError(NOT_FOUND, 'not found');
    this.table().set(this.id, { ...current, ...(resolve(fields) as Doc) });
  }
  async delete(): Promise<void> {
    if (!this.table().delete(this.id)) throw firestoreError(NOT_FOUND, 'not found');
  }
}

class FakeQuery {
  constructor(
    protected readonly db: FakeFirestore,
    protected readonly collectionName: string,
    private readonly filters: Array<[string, unknown]> = [],
    private readonly order: [string, 'asc' | 'desc'] | null = null,
    private readonly skip = 0,
    private readonly max: number | null = null
  ) {}
  where(field: string, op: string, value: unknown): FakeQuery {
    if (op !== '==') throw new Error(`Fake Firestore supports only '==' (got ${op})`);
    return new FakeQuery(this.db, this.collectionName, [...this.filters, [field, value]], this.order, this.skip, this.max);
  }
  orderBy(field: string, dir: 'asc' | 'desc' = 'asc'): FakeQuery {
    return new FakeQuery(this.db, this.collectionName, this.filters, [field, dir], this.skip, this.max);
  }
  offset(n: number): FakeQuery {
    return new FakeQuery(this.db, this.collectionName, this.filters, this.order, n, this.max);
  }
  limit(n: number): FakeQuery {
    return new FakeQuery(this.db, this.collectionName, this.filters, this.order, this.skip, n);
  }
  private run(): Array<[string, Doc]> {
    let rows = [...this.db.table(this.collectionName).entries()].filter(([, doc]) =>
      this.filters.every(([field, value]) => doc[field] === value)
    );
    if (this.order) {
      const [field, dir] = this.order;
      const key = (doc: Doc): number => {
        const v = doc[field];
        return v instanceof Timestamp ? v.toMillis() : Number(v);
      };
      rows = rows.sort(([, a], [, b]) => (dir === 'desc' ? key(b) - key(a) : key(a) - key(b)));
    }
    rows = rows.slice(this.skip);
    return this.max === null ? rows : rows.slice(0, this.max);
  }
  async get(): Promise<{ docs: FakeSnapshot[]; empty: boolean; size: number }> {
    const docs = this.run().map(([id, doc]) => new FakeSnapshot(id, doc));
    return { docs, empty: docs.length === 0, size: docs.length };
  }
  count(): { get: () => Promise<{ data: () => { count: number } }> } {
    return { get: async () => ({ data: () => ({ count: this.run().length }) }) };
  }
}

class FakeCollection extends FakeQuery {
  doc(id?: string): FakeDocRef {
    return new FakeDocRef(this.db, this.collectionName, id ?? `auto_${this.db.nextId()}`);
  }
}

class FakeTransaction {
  private readonly writes: Array<() => Promise<void>> = [];
  async get(ref: FakeDocRef): Promise<FakeSnapshot> {
    return ref.get();
  }
  update(ref: FakeDocRef, fields: Doc): this {
    this.writes.push(() => ref.update(fields));
    return this;
  }
  set(ref: FakeDocRef, data: Doc): this {
    this.writes.push(() => ref.set(data));
    return this;
  }
  create(ref: FakeDocRef, data: Doc): this {
    this.writes.push(() => ref.create(data));
    return this;
  }
  async commit(): Promise<void> {
    for (const write of this.writes) await write();
  }
}

export class FakeFirestore {
  private tables = new Map<string, Map<string, Doc>>();
  private counter = 0;
  private lock: Promise<unknown> = Promise.resolve();

  table(name: string): Map<string, Doc> {
    let table = this.tables.get(name);
    if (!table) {
      table = new Map();
      this.tables.set(name, table);
    }
    return table;
  }
  nextId(): string {
    this.counter += 1;
    return String(this.counter).padStart(6, '0');
  }
  collection(name: string): FakeCollection {
    return new FakeCollection(this, name);
  }
  /** Transactions run one at a time and only commit if the callback succeeds. */
  runTransaction<T>(fn: (tx: FakeTransaction) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const tx = new FakeTransaction();
      const result = await fn(tx);
      await tx.commit();
      return result;
    };
    const next = this.lock.then(run, run);
    this.lock = next.catch(() => undefined);
    return next;
  }
  reset(): void {
    this.tables.clear();
    this.counter = 0;
  }
  /** Raw access for assertions about what is persisted. */
  dump(collection: string): Array<Doc & { id: string }> {
    return [...this.table(collection).entries()].map(([id, doc]) => ({ ...doc, id }));
  }
}

export const db = new FakeFirestore();

/* ------------------------------ Storage ------------------------------ */

export const storageFiles = new Map<string, { buffer: Buffer; size?: number }>();

export const storage = {
  bucket: () => ({
    file: (path: string) => ({
      exists: async (): Promise<[boolean]> => [storageFiles.has(path)],
      getMetadata: async (): Promise<[{ size: number }]> => {
        const file = storageFiles.get(path)!;
        return [{ size: file.size ?? file.buffer.length }];
      },
      download: async (): Promise<[Buffer]> => [storageFiles.get(path)!.buffer],
    }),
  }),
};

/* ------------------------------- Gemini ------------------------------ */

export const generateContent = vi.fn();
export const geminiClient = { models: { generateContent } };
