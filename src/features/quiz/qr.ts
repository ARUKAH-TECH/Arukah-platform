// A small QR code maker for one size only: version 5, error level L, byte mode.
// It holds up to 106 letters, which is plenty for an acceptance letter's address.

const SIZE = 37;
const DATA = 108;
const EC = 26;

const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function errorCodes(data: number[]) {
  let gen = [1];
  for (let i = 0; i < EC; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    gen.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    gen = next;
  }
  const rem = [...data, ...new Array<number>(EC).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const f = rem[i];
    if (f) gen.forEach((g, j) => (rem[i + j] ^= mul(g, f)));
  }
  return rem.slice(data.length);
}

/** Rows of true (dark) and false (light) squares. */
export function qrMatrix(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  if (bytes.length > 106) throw new Error("Text is too long for this QR code.");
  const bits: number[] = [];
  const put = (v: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, DATA * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let i = 0; data.length < DATA; i++) data.push(i % 2 ? 0x11 : 0xec);
  const all = [...data, ...errorCodes(data)];

  const m: (boolean | null)[][] = Array.from({ length: SIZE }, () => new Array<boolean | null>(SIZE).fill(null));
  const finder = (r: number, c: number) => {
    for (let i = -1; i <= 7; i++)
      for (let j = -1; j <= 7; j++) {
        if (r + i < 0 || c + j < 0 || r + i >= SIZE || c + j >= SIZE) continue;
        const inside = i >= 0 && i <= 6 && j >= 0 && j <= 6;
        const ring = i === 0 || i === 6 || j === 0 || j === 6;
        const core = i >= 2 && i <= 4 && j >= 2 && j <= 4;
        m[r + i][c + j] = inside && (ring || core);
      }
  };
  finder(0, 0);
  finder(0, SIZE - 7);
  finder(SIZE - 7, 0);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) m[30 + i][30 + j] = Math.max(Math.abs(i), Math.abs(j)) !== 1;
  for (let i = 8; i < SIZE - 8; i++) {
    m[6][i] = i % 2 === 0;
    m[i][6] = i % 2 === 0;
  }
  // Format information: error level L with mask 0.
  const format = 0b111011111000100;
  for (let i = 0; i < 15; i++) {
    const dark = ((format >> i) & 1) === 1;
    if (i < 6) m[i][8] = dark;
    else if (i < 8) m[i + 1][8] = dark;
    else m[SIZE - 15 + i][8] = dark;
    if (i < 8) m[8][SIZE - 1 - i] = dark;
    else if (i === 8) m[8][7] = dark;
    else m[8][14 - i] = dark;
  }
  m[SIZE - 8][8] = true;

  let k = 0;
  let up = true;
  for (let col = SIZE - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let n = 0; n < SIZE; n++) {
      const row = up ? SIZE - 1 - n : n;
      for (const c of [col, col - 1]) {
        if (m[row][c] !== null) continue;
        const bit = k < all.length * 8 ? (all[k >> 3] >> (7 - (k & 7))) & 1 : 0;
        k++;
        m[row][c] = (bit === 1) !== ((row + c) % 2 === 0);
      }
    }
    up = !up;
  }
  return m.map((r) => r.map(Boolean));
}
