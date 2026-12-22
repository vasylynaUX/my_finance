// Мінімальний ZIP без стиснення: досить, щоб віддати файли одним архівом без сторонньої бібліотеки.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export type ZipFile = { name: string; data: Uint8Array };

export function zip(files: ZipFile[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const items = files.map((f) => ({ name: enc.encode(f.name), data: f.data, crc: crc32(f.data), at: 0 }));
  const size = items.reduce((s, f) => s + 30 + 46 + f.name.length * 2 + f.data.length, 22);
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  let p = 0;
  // Спільна частина обох заголовків: версія, UTF-8 у назвах, без стиснення, дата 1980-01-01, CRC і розміри.
  const meta = (f: (typeof items)[number]) => {
    v.setUint16(p, 20, true); v.setUint16(p + 2, 0x0800, true); v.setUint16(p + 4, 0, true);
    v.setUint16(p + 6, 0, true); v.setUint16(p + 8, 0x21, true); v.setUint32(p + 10, f.crc, true);
    v.setUint32(p + 14, f.data.length, true); v.setUint32(p + 18, f.data.length, true); v.setUint16(p + 22, f.name.length, true);
    p += 24;
  };
  for (const f of items) {
    f.at = p;
    v.setUint32(p, 0x04034b50, true); p += 4;
    meta(f); p += 2;
    out.set(f.name, p); p += f.name.length;
    out.set(f.data, p); p += f.data.length;
  }
  const dir = p;
  for (const f of items) {
    v.setUint32(p, 0x02014b50, true); v.setUint16(p + 4, 20, true); p += 6;
    meta(f); p += 12;
    v.setUint32(p, f.at, true); p += 4;
    out.set(f.name, p); p += f.name.length;
  }
  v.setUint32(p, 0x06054b50, true);
  v.setUint16(p + 8, items.length, true); v.setUint16(p + 10, items.length, true);
  v.setUint32(p + 12, p - dir, true); v.setUint32(p + 16, dir, true);
  return out;
}
