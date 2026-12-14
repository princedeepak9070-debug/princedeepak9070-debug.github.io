// Small EXIF reader for JPEG photos (no library): GPS position, date and camera/phone model.
// Reads the APP1 "Exif" block and walks the TIFF directories IFD0, Exif IFD and GPS IFD.

export async function readExif(file) {
  const buf = await file.arrayBuffer();
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return { type: "not-jpeg" };
  let p = 2;
  while (p + 4 < v.byteLength) {
    const marker = v.getUint16(p), size = v.getUint16(p + 2);
    if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return parseTiff(v, p + 10); // "Exif"
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;                            // start of image data
    p += 2 + size;
  }
  return { type: "jpeg" };
}

function parseTiff(v, start) {
  const little = v.getUint16(start) === 0x4949;
  const u16 = o => v.getUint16(start + o, little), u32 = o => v.getUint32(start + o, little);
  const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

  function value(entry) {
    const type = u16(entry + 2), count = u32(entry + 4), bytes = SIZE[type] * count;
    const off = bytes > 4 ? u32(entry + 8) : entry + 8;
    if (type === 2) { let s = ""; for (let i = 0; i < count - 1; i++) s += String.fromCharCode(v.getUint8(start + off + i)); return s.trim(); }
    if (type === 3) return count === 1 ? u16(off) : Array.from({ length: count }, (_, i) => u16(off + 2 * i));
    if (type === 4) return count === 1 ? u32(off) : Array.from({ length: count }, (_, i) => u32(off + 4 * i));
    if (type === 5) return Array.from({ length: count }, (_, i) => u32(off + 8 * i) / (u32(off + 8 * i + 4) || 1));
    return null;
  }
  function dir(off) {
    const out = {}; const n = u16(off);
    for (let i = 0; i < n; i++) { const e = off + 2 + i * 12; try { out[u16(e)] = value(e); } catch { /* skip broken tag */ } }
    return out;
  }

  const ifd0 = dir(u32(4));
  const exif = ifd0[0x8769] ? dir(ifd0[0x8769]) : {};
  const gps = ifd0[0x8825] ? dir(ifd0[0x8825]) : {};
  const res = { type: "jpeg", hasExif: true, make: ifd0[0x010f] || "", model: ifd0[0x0110] || "", date: exif[0x9003] || ifd0[0x0132] || "" };
  if (Array.isArray(gps[2]) && Array.isArray(gps[4])) {
    const dms = a => a[0] + a[1] / 60 + a[2] / 3600;
    let lat = dms(gps[2]), lon = dms(gps[4]);
    if (gps[1] === "S") lat = -lat;
    if (gps[3] === "W") lon = -lon;
    if (isFinite(lat) && isFinite(lon) && (lat || lon)) res.gps = { lat, lon };
  }
  return res;
}

// Distance in metres between two GPS points (haversine)
export function metres(a, b) {
  const R = 6371000, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// A clean copy: drawing the photo on a canvas and saving it again drops all metadata
export async function cleanCopy(file) {
  const bmp = await createImageBitmap(file);
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  c.getContext("2d").drawImage(bmp, 0, 0);
  return new Promise(res => c.toBlob(res, "image/jpeg", 0.92));
}
