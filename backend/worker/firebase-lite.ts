// @ts-nocheck
/**
 * Workers-compatible stand-in for the subset of firebase-admin used by this backend.
 * wrangler.jsonc aliases firebase-admin/{app,auth,firestore,storage} to this file, so the
 * application code is unchanged. Talks to Google's REST APIs with a service-account token.
 * Vercel / local Node continue to use the real firebase-admin.
 */
import { SignJWT, importPKCS8, jwtVerify, createRemoteJWKSet, errors as joseErrors } from 'jose';

// ---------------------------------------------------------------- config / token
let config = { projectId: '', clientEmail: '', privateKey: '', bucket: '' };

export function cert(sa) {
  return sa;
}
export function initializeApp(opts) {
  const sa = opts.credential;
  config = {
    projectId: sa.projectId,
    clientEmail: sa.clientEmail,
    privateKey: sa.privateKey,
    bucket: opts.storageBucket || `${sa.projectId}.firebasestorage.app`,
  };
  return { name: '[DEFAULT]' };
}
let initialised = null;
export function getApps() {
  return config.projectId ? [{ name: '[DEFAULT]' }] : [];
}
export function getApp() {
  return { name: '[DEFAULT]' };
}

const SCOPES = [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/datastore',
  'https://www.googleapis.com/auth/devstorage.full_control',
].join(' ');
let cached = { token: '', exp: 0 };

async function accessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cached.token && cached.exp - 60 > now) return cached.token;
  const key = await importPKCS8(config.privateKey, 'RS256');
  const assertion = await new SignJWT({ scope: SCOPES })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(config.clientEmail)
    .setSubject(config.clientEmail)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status})`);
  const json = await res.json();
  cached = { token: json.access_token, exp: now + (json.expires_in ?? 3600) };
  return cached.token;
}

async function gfetch(url, init = {}) {
  const token = await accessToken();
  return fetch(url, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers || {}) } });
}

// ---------------------------------------------------------------- errors
export const GrpcStatus = {
  OK: 0, CANCELLED: 1, UNKNOWN: 2, INVALID_ARGUMENT: 3, DEADLINE_EXCEEDED: 4, NOT_FOUND: 5,
  ALREADY_EXISTS: 6, PERMISSION_DENIED: 7, RESOURCE_EXHAUSTED: 8, FAILED_PRECONDITION: 9,
  ABORTED: 10, OUT_OF_RANGE: 11, UNIMPLEMENTED: 12, INTERNAL: 13, UNAVAILABLE: 14,
  DATA_LOSS: 15, UNAUTHENTICATED: 16,
};

async function firestoreError(res) {
  let body = {};
  try { body = await res.json(); } catch { /* ignore */ }
  const e = Array.isArray(body) ? body[0]?.error : body.error;
  const err = new Error(e?.message || `Firestore request failed (${res.status})`);
  err.code = GrpcStatus[e?.status] ?? GrpcStatus.UNKNOWN;
  return err;
}

// ---------------------------------------------------------------- Timestamp / FieldValue
export class Timestamp {
  constructor(seconds, nanoseconds) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  static fromMillis(ms) {
    const s = Math.floor(ms / 1000);
    return new Timestamp(s, Math.round((ms - s * 1000) * 1e6));
  }
  static fromDate(d) { return Timestamp.fromMillis(d.getTime()); }
  static now() { return Timestamp.fromMillis(Date.now()); }
  toMillis() { return this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6); }
  toDate() { return new Date(this.toMillis()); }
  toJSON() { return { _seconds: this.seconds, _nanoseconds: this.nanoseconds }; }
}

const SERVER_TS = { __sentinel: 'serverTimestamp' };
export const FieldValue = { serverTimestamp: () => SERVER_TS };

// ---------------------------------------------------------------- value codec
function encode(v) {
  if (v === null) return { nullValue: null };
  if (v instanceof Timestamp) return { timestampValue: v.toDate().toISOString() };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.filter((x) => x !== undefined).map(encode) } };
  switch (typeof v) {
    case 'boolean': return { booleanValue: v };
    case 'string': return { stringValue: v };
    case 'number': return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    case 'object': return { mapValue: { fields: encodeFields(v).fields } };
    default: throw new Error(`Unsupported Firestore value: ${typeof v}`);
  }
}

// Returns { fields, transforms } where transforms are server-timestamp field paths.
function encodeFields(obj, prefix = '') {
  const fields = {};
  const transforms = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    const path = prefix ? `${prefix}.${fpSeg(k)}` : fpSeg(k);
    if (v === SERVER_TS) { transforms.push(path); continue; }
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Timestamp) && !(v instanceof Date)) {
      const inner = encodeFields(v, path);
      fields[k] = { mapValue: { fields: inner.fields } };
      transforms.push(...inner.transforms);
    } else {
      fields[k] = encode(v);
    }
  }
  return { fields, transforms };
}
const fpSeg = (k) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : `\`${k.replace(/`/g, '\\`')}\``);

function decode(v) {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return Timestamp.fromDate(new Date(v.timestampValue));
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('referenceValue' in v) return v.referenceValue;
  if ('geoPointValue' in v) return v.geoPointValue;
  if ('bytesValue' in v) return v.bytesValue;
  return null;
}
const decodeFields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));

// ---------------------------------------------------------------- Firestore
const base = () => `projects/${config.projectId}/databases/(default)/documents`;
const API = () => `https://firestore.googleapis.com/v1/${base()}`;

class DocumentSnapshot {
  constructor(ref, fields) {
    this.ref = ref;
    this.id = ref.id;
    this.exists = fields !== undefined;
    this._d = fields !== undefined ? decodeFields(fields) : undefined;
  }
  data() { return this._d; }
}
class QuerySnapshot {
  constructor(docs) { this.docs = docs; this.empty = docs.length === 0; this.size = docs.length; }
}

function newId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function buildWrite(ref, kind, data, opts) {
  const name = `${base()}/${ref.path}`;
  if (kind === 'delete') {
    return { delete: name, ...(opts?.exists ? { currentDocument: { exists: true } } : {}) };
  }
  const { fields, transforms } = encodeFields(data);
  const w = { update: { name, fields } };
  if (kind === 'update') {
    w.updateMask = { fieldPaths: Object.keys(data).filter((k) => data[k] !== undefined && data[k] !== SERVER_TS).map(fpSeg) };
    w.currentDocument = { exists: true };
  } else if (kind === 'create') {
    w.currentDocument = { exists: false };
  }
  if (transforms.length) {
    w.updateTransforms = transforms.map((fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' }));
  }
  return w;
}

async function commit(writes, transaction) {
  const res = await gfetch(`${API()}:commit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ writes, ...(transaction ? { transaction } : {}) }),
  });
  if (!res.ok) throw await firestoreError(res);
}

class DocumentReference {
  constructor(collectionId, id) {
    this.collectionId = collectionId;
    this.id = id;
    this.path = `${collectionId}/${id}`;
  }
  async _get(transaction) {
    const qs = transaction ? `?transaction=${encodeURIComponent(transaction)}` : '';
    const res = await gfetch(`${API()}/${this.collectionId}/${encodeURIComponent(this.id)}${qs}`);
    if (res.status === 404) return new DocumentSnapshot(this, undefined);
    if (!res.ok) throw await firestoreError(res);
    return new DocumentSnapshot(this, (await res.json()).fields || {});
  }
  get() { return this._get(); }
  create(data) { return commit([buildWrite(this, 'create', data)]); }
  set(data) { return commit([buildWrite(this, 'set', data)]); }
  update(data) { return commit([buildWrite(this, 'update', data)]); }
  delete(opts) { return commit([buildWrite(this, 'delete', null, opts)]); }
}
// Document names must be URL-safe in `name`; ids used here are simple tokens (uuid / uid / autoid).

class Query {
  constructor(collectionId, state = {}) {
    this.collectionId = collectionId;
    this.s = { wheres: [], orders: [], ...state };
  }
  _with(patch) { return new Query(this.collectionId, { ...this.s, ...patch }); }
  where(field, op, value) { return this._with({ wheres: [...this.s.wheres, { field, op, value }] }); }
  orderBy(field, dir = 'asc') { return this._with({ orders: [...this.s.orders, { field, dir }] }); }
  offset(n) { return this._with({ offset: n }); }
  limit(n) { return this._with({ limit: n }); }
  _structured() {
    const OPS = { '==': 'EQUAL', '!=': 'NOT_EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL', 'in': 'IN', 'array-contains': 'ARRAY_CONTAINS' };
    const filters = this.s.wheres.map((w) => ({
      fieldFilter: { field: { fieldPath: w.field }, op: OPS[w.op], value: encode(w.value) },
    }));
    const q = { from: [{ collectionId: this.collectionId }] };
    if (filters.length === 1) q.where = filters[0];
    else if (filters.length > 1) q.where = { compositeFilter: { op: 'AND', filters } };
    if (this.s.orders.length) {
      q.orderBy = this.s.orders.map((o) => ({ field: { fieldPath: o.field }, direction: o.dir === 'desc' ? 'DESCENDING' : 'ASCENDING' }));
    }
    if (this.s.offset) q.offset = this.s.offset;
    if (this.s.limit !== undefined) q.limit = this.s.limit;
    return q;
  }
  async get() {
    const res = await gfetch(`${API()}:runQuery`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ structuredQuery: this._structured() }),
    });
    if (!res.ok) throw await firestoreError(res);
    const rows = await res.json();
    const docs = rows.filter((r) => r.document).map((r) => {
      const id = r.document.name.split('/').pop();
      return new DocumentSnapshot(new DocumentReference(this.collectionId, id), r.document.fields || {});
    });
    return new QuerySnapshot(docs);
  }
  count() {
    const self = this;
    return {
      async get() {
        const res = await gfetch(`${API()}:runAggregationQuery`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            structuredAggregationQuery: { structuredQuery: self._structured(), aggregations: [{ count: {}, alias: 'count' }] },
          }),
        });
        if (!res.ok) throw await firestoreError(res);
        const rows = await res.json();
        const n = Number(rows[0]?.result?.aggregateFields?.count?.integerValue ?? 0);
        return { data: () => ({ count: n }) };
      },
    };
  }
}

class CollectionReference extends Query {
  doc(id) { return new DocumentReference(this.collectionId, id ?? newId()); }
}

class Transaction {
  constructor(id) { this.id = id; this.writes = []; }
  get(ref) { return ref._get(this.id); }
  set(ref, data) { this.writes.push(buildWrite(ref, 'set', data)); return this; }
  create(ref, data) { this.writes.push(buildWrite(ref, 'create', data)); return this; }
  update(ref, data) { this.writes.push(buildWrite(ref, 'update', data)); return this; }
  delete(ref, opts) { this.writes.push(buildWrite(ref, 'delete', null, opts)); return this; }
}

class Firestore {
  collection(id) { return new CollectionReference(id); }
  async runTransaction(fn, attempts = 5) {
    let lastErr;
    for (let i = 0; i < attempts; i++) {
      const res = await gfetch(`${API()}:beginTransaction`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ options: { readWrite: {} } }),
      });
      if (!res.ok) throw await firestoreError(res);
      const { transaction } = await res.json();
      const tx = new Transaction(transaction);
      try {
        const result = await fn(tx);
        if (tx.writes.length) await commit(tx.writes, transaction);
        else await gfetch(`${API()}:rollback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transaction }) });
        return result;
      } catch (err) {
        lastErr = err;
        if (err?.code === GrpcStatus.ABORTED) continue; // contention: retry
        await gfetch(`${API()}:rollback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transaction }) }).catch(() => {});
        throw err;
      }
    }
    throw lastErr;
  }
}
export function getFirestore() { return new Firestore(); }

// ---------------------------------------------------------------- Auth
const IDT = () => `https://identitytoolkit.googleapis.com/v1/projects/${config.projectId}`;
const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

async function idtCall(path, body) {
  const res = await gfetch(`${IDT()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(json?.error?.message || '');
    const key = msg.split(' ')[0];
    const MAP = {
      EMAIL_EXISTS: 'auth/email-already-exists',
      INVALID_EMAIL: 'auth/invalid-email',
      WEAK_PASSWORD: 'auth/invalid-password',
      PASSWORD_LOGIN_DISABLED: 'auth/configuration-not-found',
      CONFIGURATION_NOT_FOUND: 'auth/configuration-not-found',
      USER_NOT_FOUND: 'auth/user-not-found',
      INVALID_PHOTO_URL: 'auth/invalid-photo-url',
    };
    const err = new Error(msg || `Identity Toolkit error (${res.status})`);
    err.code = MAP[key] || (key.startsWith('PASSWORD') ? 'auth/invalid-password' : 'auth/internal-error');
    throw err;
  }
  return json;
}

class Auth {
  async verifyIdToken(token, checkRevoked = false) {
    let payload;
    try {
      ({ payload } = await jwtVerify(token, JWKS, {
        issuer: `https://securetoken.google.com/${config.projectId}`,
        audience: config.projectId,
        algorithms: ['RS256'],
      }));
    } catch (e) {
      const err = new Error(e?.message || 'Invalid token');
      err.code = e instanceof joseErrors.JWTExpired ? 'auth/id-token-expired' : 'auth/invalid-id-token';
      throw err;
    }
    if (!payload.sub) {
      const err = new Error('Token has no subject');
      err.code = 'auth/invalid-id-token';
      throw err;
    }
    if (checkRevoked) {
      const r = await idtCall('/accounts:lookup', { localId: [payload.sub] });
      const user = r.users?.[0];
      if (!user) { const e = new Error('User not found'); e.code = 'auth/user-not-found'; throw e; }
      if (user.disabled) { const e = new Error('User disabled'); e.code = 'auth/user-disabled'; throw e; }
      const validSince = Number(user.validSince || 0);
      if (validSince && Number(payload.auth_time ?? 0) < validSince) {
        const e = new Error('Token revoked'); e.code = 'auth/id-token-revoked'; throw e;
      }
    }
    return { ...payload, uid: payload.sub };
  }
  async createUser(p) {
    const r = await idtCall('/accounts', {
      email: p.email, password: p.password, displayName: p.displayName,
      ...(p.photoURL ? { photoUrl: p.photoURL } : {}),
    });
    return { uid: r.localId, email: p.email };
  }
  async deleteUser(uid) { await idtCall('/accounts:delete', { localId: uid }); }
  async revokeRefreshTokens(uid) {
    await idtCall('/accounts:update', { localId: uid, validSince: String(Math.floor(Date.now() / 1000)) });
  }
}
export function getAuth() { return new Auth(); }

// ---------------------------------------------------------------- Storage
const GCS = 'https://storage.googleapis.com';

function storageError(res, text) {
  const err = new Error(text || `Storage request failed (${res.status})`);
  err.code = res.status;
  return err;
}

class StorageFile {
  constructor(bucket, name) { this.bucket = bucket; this.name = name; }
  get _obj() { return `${GCS}/storage/v1/b/${this.bucket}/o/${encodeURIComponent(this.name)}`; }
  async save(buffer, opts = {}) {
    const meta = JSON.stringify({
      name: this.name,
      contentType: opts.metadata?.contentType,
      metadata: opts.metadata?.metadata,
    });
    const enc = new TextEncoder();
    const boundary = `b${crypto.randomUUID()}`;
    const head = enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${opts.metadata?.contentType || 'application/octet-stream'}\r\n\r\n`);
    const tail = enc.encode(`\r\n--${boundary}--`);
    const body = new Uint8Array(head.length + buffer.length + tail.length);
    body.set(head, 0); body.set(buffer, head.length); body.set(tail, head.length + buffer.length);
    const res = await gfetch(`${GCS}/upload/storage/v1/b/${this.bucket}/o?uploadType=multipart`, {
      method: 'POST',
      headers: { 'content-type': `multipart/related; boundary=${boundary}` },
      body,
    });
    if (!res.ok) throw storageError(res, (await res.json().catch(() => ({})))?.error?.message);
  }
  async exists() {
    const res = await gfetch(this._obj);
    if (res.status === 404) {
      const j = await res.json().catch(() => ({}));
      if (/bucket/i.test(j?.error?.message || '')) throw storageError(res, j.error.message);
      return [false];
    }
    if (!res.ok) throw storageError(res);
    return [true];
  }
  async getMetadata() {
    const res = await gfetch(this._obj);
    if (!res.ok) throw storageError(res, (await res.json().catch(() => ({})))?.error?.message);
    return [await res.json()];
  }
  async download() {
    const res = await gfetch(`${this._obj}?alt=media`);
    if (!res.ok) throw storageError(res);
    return [Buffer.from(await res.arrayBuffer())];
  }
  async delete(opts = {}) {
    const res = await gfetch(this._obj, { method: 'DELETE' });
    if (res.status === 404 && opts.ignoreNotFound) return;
    if (!res.ok) throw storageError(res, (await res.json().catch(() => ({})))?.error?.message);
  }
}
class Bucket {
  constructor(name) { this.name = name; }
  file(path) { return new StorageFile(this.name, path); }
}
export function getStorage() {
  return { bucket: (name) => new Bucket(name || config.bucket) };
}
export async function getDownloadURL(file) {
  const [meta] = await file.getMetadata();
  const token = String(meta.metadata?.firebaseStorageDownloadTokens || '').split(',')[0];
  return `https://firebasestorage.googleapis.com/v0/b/${file.bucket}/o/${encodeURIComponent(file.name)}?alt=media${token ? `&token=${token}` : ''}`;
}
