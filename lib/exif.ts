/**
 * JPEG fotoğrafın çekim tarihini (EXIF DateTimeOriginal, yoksa DateTime) okur: "YYYY-MM-DD".
 * Yalnızca ilk 128 KB okunur; HEIC/PNG gibi biçimlerde ya da EXIF yoksa null döner.
 */
export async function readPhotoDate(file: Blob): Promise<string | null> {
  try {
    const buf = await file.slice(0, 128 * 1024).arrayBuffer();
    const v = new DataView(buf);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off + 4 < v.byteLength) {
      const marker = v.getUint16(off);
      const size = v.getUint16(off + 2);
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null;
      off += 2 + size;
    }
  } catch {
    // okunamadı
  }
  return null;
}

function parseTiff(v: DataView, start: number): string | null {
  const le = v.getUint16(start) === 0x4949;
  const u16 = (o: number) => v.getUint16(start + o, le);
  const u32 = (o: number) => v.getUint32(start + o, le);
  const ascii = (o: number, n: number) => {
    let s = "";
    for (let i = 0; i < n && start + o + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(start + o + i));
    return s;
  };
  const readIfd = (ifd: number) => {
    const tags = new Map<number, number>();
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (start + e + 12 > v.byteLength) break;
      tags.set(u16(e), e);
    }
    return tags;
  };
  const dateAt = (entry: number) => {
    const s = ascii(u32(entry + 8), 19); // "YYYY:MM:DD HH:MM:SS"
    const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(s);
    return m && m[1] !== "0000" ? `${m[1]}-${m[2]}-${m[3]}` : null;
  };
  const ifd0 = readIfd(u32(4));
  const exifPtr = ifd0.get(0x8769);
  if (exifPtr != null) {
    const exif = readIfd(u32(exifPtr + 8));
    const orig = exif.get(0x9003) ?? exif.get(0x9004);
    if (orig != null) {
      const d = dateAt(orig);
      if (d) return d;
    }
  }
  const dt = ifd0.get(0x0132);
  return dt != null ? dateAt(dt) : null;
}
