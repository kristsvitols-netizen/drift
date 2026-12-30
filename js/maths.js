// Small helpers and repeatable noise shared by the tracks.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const sm = (x, a, b) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const rnd = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
export const fbm = (x, y, o = 4) => { let a = 0.5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= 0.5; const q = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 7.3; x = q + 3.1; } return s / n; };
