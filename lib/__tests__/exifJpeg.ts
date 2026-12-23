/** Testler için yalnızca EXIF başlığı olan küçük JPEG (little endian): GPS ve DateTime. */
export function exifJpeg(lat: number | null, lng: number | null, date?: string): Uint8Array<ArrayBuffer> {
  const tiff = new DataView(new ArrayBuffer(256));
  const u16 = (o: number, v: number) => tiff.setUint16(o, v, true);
  const u32 = (o: number, v: number) => tiff.setUint32(o, v, true);
  const text = (o: number, s: string) => [...s].forEach((c, i) => tiff.setUint8(o + i, c.charCodeAt(0)));
  const entry = (o: number, tag: number, type: number, count: number, value: number) => {
    u16(o, tag);
    u16(o + 2, type);
    u32(o + 4, count);
    u32(o + 8, value);
  };
  const dms = (o: number, v: number) => {
    const a = Math.abs(v);
    const d = Math.floor(a);
    const m = Math.floor((a - d) * 60);
    const s = Math.round(((a - d) * 60 - m) * 60 * 1000);
    [d, 1, m, 1, s, 1000].forEach((x, i) => u32(o + i * 4, x));
  };
  text(0, "II");
  u16(2, 42);
  u32(4, 8);
  const tags: [number, number, number, number][] = [];
  if (date) {
    text(160, date);
    tags.push([0x0132, 2, 20, 160]);
  }
  if (lat != null && lng != null) {
    tags.push([0x8825, 4, 1, 40]);
    u16(40, 4);
    entry(42, 1, 2, 2, (lat < 0 ? "S" : "N").charCodeAt(0));
    entry(54, 2, 5, 3, 100);
    entry(66, 3, 2, 2, (lng < 0 ? "W" : "E").charCodeAt(0));
    entry(78, 4, 5, 3, 124);
    dms(100, lat);
    dms(124, lng);
  }
  u16(8, tags.length);
  tags.forEach((t, i) => entry(10 + i * 12, ...t));
  const out = new Uint8Array(4 + 2 + 6 + 256 + 2);
  const size = 2 + 6 + 256;
  out.set([0xff, 0xd8, 0xff, 0xe1, size >> 8, size & 255, 0x45, 0x78, 0x69, 0x66, 0, 0]);
  out.set(new Uint8Array(tiff.buffer), 12);
  out.set([0xff, 0xd9], 268);
  return out;
}
