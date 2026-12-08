// Minimal iconv-lite replacement for Workers (the real one breaks under the bundler).
// Supports the UTF-8 / latin1 / ascii charsets that body-parser needs.
const norm = (e) => String(e || 'utf-8').toLowerCase().replace(/[^a-z0-9]/g, '');
const MAP = { utf8: 'utf-8', utf16le: 'utf-16le', latin1: 'latin1', iso88591: 'latin1', ascii: 'ascii', usascii: 'ascii' };

export function encodingExists(enc) {
  return norm(enc) in MAP;
}
export function decode(buf, enc) {
  const e = MAP[norm(enc)];
  if (!e) throw new Error(`Encoding not recognized: '${enc}'`);
  const bytes = buf instanceof Uint8Array ? buf : new TextEncoder().encode(String(buf));
  return new TextDecoder(e === 'ascii' ? 'latin1' : e).decode(bytes);
}
export function encode(str, enc) {
  const e = MAP[norm(enc)];
  if (!e) throw new Error(`Encoding not recognized: '${enc}'`);
  return Buffer.from(String(str), e === 'utf-8' ? 'utf8' : e);
}
export function getDecoder(enc) {
  const e = MAP[norm(enc)];
  if (!e) throw new Error(`Encoding not recognized: '${enc}'`);
  const d = new TextDecoder(e === 'ascii' ? 'latin1' : e);
  return { write: (b) => d.decode(b, { stream: true }), end: () => d.decode() || undefined };
}
export default { encodingExists, decode, encode, getDecoder };
