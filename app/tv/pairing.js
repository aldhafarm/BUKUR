// ربط الجوال بالتلفاز — دوال نقية (test/tv-settings.test.mjs).
// معرّف الربط: ١٦ بايتاً عشوائياً (١٢٨ بت) بترميز base64url = ٢٢ حرفاً؛ يُعرض في رمز QR ولا يُكتب يدوياً.
// الرمز القصير: ٦ أحرف من ٣٢ حرفاً لا تلتبس (بلا I وO و0 و1)، صالح ١٠ دقائق، يدلّ على المعرّف.

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_TTL_MS = 10 * 60 * 1000;
export const PAIR_RE = /^[A-Za-z0-9_-]{22}$/;
export const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

const B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** معرّف ربط من ١٦ بايتاً عشوائياً. */
export function pairIdFrom(bytes) {
  if (!bytes || bytes.length !== 16) throw new Error('pairId needs 16 random bytes');
  let bits = 0, n = 0, out = '';
  for (const b of bytes) { n = (n << 8) | b; bits += 8; while (bits >= 6) { bits -= 6; out += B64URL[(n >> bits) & 63]; } n &= (1 << bits) - 1; }
  if (bits) out += B64URL[(n << (6 - bits)) & 63];
  return out; // ٢٢ حرفاً
}

/** رمز قصير من ٦ بايتات عشوائية (٢٥٦ ÷ ٣٢ = ٨ بالضبط، فلا انحياز). */
export function codeFrom(bytes) {
  if (!bytes || bytes.length !== 6) throw new Error('code needs 6 random bytes');
  return Array.from(bytes, (b) => CODE_ALPHABET[b % 32]).join('');
}

/** يوحّد ما يكتبه المستخدم: أحرف كبيرة، بلا مسافات أو شرطات. */
export const normalizeCode = (s) => String(s || '').toUpperCase().replace(/[\s-]/g, '');

/** رابط صفحة الجوال لمعرّف ربط. */
export const remoteUrl = (base, pairId) => `${base}#${pairId}`;

