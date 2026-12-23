export interface PhotoMeta {
  /** Çekildiği gün: "YYYY-MM-DD". */
  date?: string;
  /** Çekildiği yer. */
  lat?: number;
  lng?: number;
}

/** JPEG fotoğrafın çekim tarihi (bkz. readPhotoMeta). */
export async function readPhotoDate(file: Blob): Promise<string | null> {
  return (await readPhotoMeta(file)).date ?? null;
}

/**
 * JPEG fotoğrafın çekim tarihini (EXIF DateTimeOriginal, yoksa DateTime) ve GPS konumunu okur. Dosya cihazdan çıkmaz.
 * Yalnızca ilk 128 KB okunur; HEIC/PNG gibi biçimlerde ya da EXIF yoksa boş döner.
 */
export async function readPhotoMeta(file: Blob): Promise<PhotoMeta> {
  try {
    const buf = await file.slice(0, 128 * 1024).arrayBuffer();
    const v = new DataView(buf);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return {};
    let off = 2;
    while (off + 4 < v.byteLength) {
      const marker = v.getUint16(off);
      const size = v.getUint16(off + 2);
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return {};
      off += 2 + size;
    }
  } catch {
    // okunamadı
  }
  return {};
}

function parseTiff(v: DataView, start: number): PhotoMeta {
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
  const gps = readGps();
  return { ...gps, date: readDate() ?? undefined };

  function readGps(): { lat?: number; lng?: number } {
    const ptr = ifd0.get(0x8825);
    if (ptr == null) return {};
    try {
      const tags = readIfd(u32(ptr + 8));
      // Derece, dakika, saniye: her biri pay/payda (RATIONAL).
      const degrees = (ref?: number, val?: number) => {
        if (ref == null || val == null) return NaN;
        const o = u32(val + 8);
        const [d, m, s] = [0, 1, 2].map((i) => u32(o + i * 8) / (u32(o + i * 8 + 4) || 1));
        const deg = d + m / 60 + s / 3600;
        return "SW".includes(ascii(ref + 8, 1)) ? -deg : deg;
      };
      const lat = degrees(tags.get(1), tags.get(2));
      const lng = degrees(tags.get(3), tags.get(4));
      // Konumu silinmiş fotoğraflarda alan 0,0 kalabiliyor.
      if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (lat === 0 && lng === 0)) return {};
      return { lat, lng };
    } catch {
      return {};
    }
  }

  function readDate(): string | null {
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
}
