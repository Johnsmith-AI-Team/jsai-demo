import { maxPackage } from "./media";
const enc = new TextEncoder(),
  dec = new TextDecoder("utf-8", { fatal: true });
const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc(bytes: Uint8Array) {
  let n = 0xffffffff;
  for (const b of bytes) n = (n >>> 8) ^ crcTable[(n ^ b) & 255]!;
  return (n ^ 0xffffffff) >>> 0;
}
function header(size: number, magic: number) {
  const h = new DataView(new ArrayBuffer(size));
  h.setUint32(0, magic, true);
  return h;
}
export function zip(files: Map<string, Uint8Array<ArrayBuffer>>) {
  const local: BlobPart[] = [],
    central: BlobPart[] = [];
  let offset = 0,
    total = 0;
  for (const [path, data] of files) {
    const name = enc.encode(path),
      sum = crc(data),
      h = header(30, 0x04034b50),
      c = header(46, 0x02014b50);
    h.setUint16(4, 20, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    for (const [v, delta] of [
      [h, 0],
      [c, 2],
    ] as const) {
      v.setUint16(6 + delta, 0x800, true);
      v.setUint16(12 + delta, 33, true);
      v.setUint32(14 + delta, sum, true);
      v.setUint32(18 + delta, data.length, true);
      v.setUint32(22 + delta, data.length, true);
      v.setUint16(26 + delta, name.length, true);
    }
    c.setUint32(42, offset, true);
    local.push(h.buffer, name, data);
    central.push(c.buffer, name);
    offset += 30 + name.length + data.length;
    total += 46 + name.length;
  }
  const end = header(22, 0x06054b50);
  end.setUint16(8, files.size, true);
  end.setUint16(10, files.size, true);
  end.setUint32(12, total, true);
  end.setUint32(16, offset, true);
  if (offset + total + 22 > maxPackage) throw Error("packageSize");
  return new Blob([...local, ...central, end.buffer], {
    type: "application/zip",
  });
}
export const safePath = (s: string) =>
  s === "template.json" ||
  s === "assets/" ||
  (/^assets\/(?:[\p{L}\p{N}_ -]+\/)*[\p{L}\p{N}_ .-]+\.(?:png|jpe?g|webp|mp4)$/iu.test(
    s,
  ) &&
    !s.includes(".."));
export async function unzip(file: Blob) {
  if (file.size > maxPackage || file.size < 22) throw Error("packageSize");
  const buf = await file.arrayBuffer(),
    bytes = new Uint8Array(buf),
    v = new DataView(buf),
    u16 = (p: number) => v.getUint16(p, true),
    u32 = (p: number) => v.getUint32(p, true);
  let end = file.size - 22;
  while (end >= Math.max(0, file.size - 65557) && u32(end) !== 0x06054b50)
    end--;
  if (
    end < 0 ||
    u32(end) !== 0x06054b50 ||
    u16(end + 4) ||
    u16(end + 6) ||
    u16(end + 10) > 256 ||
    end + 22 + u16(end + 20) !== file.size
  )
    throw Error("zipError");
  let pos = u32(end + 16),
    total = 0;
  const directory = pos,
    files = new Map<string, Blob>();
  if (pos + u32(end + 12) !== end) throw Error("zipError");
  for (let i = 0; i < u16(end + 10); i++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) throw Error("zipError");
    const method = u16(pos + 10),
      compressed = u32(pos + 20),
      size = u32(pos + 24),
      nameLen = u16(pos + 28),
      name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen)),
      off = u32(pos + 42);
    if (!safePath(name) || files.has(name)) throw Error("unsafePath");
    const limit =
      name === "template.json"
        ? 2 * 1024 ** 2
        : name.endsWith(".mp4")
          ? 50 * 1024 ** 2
          : 10 * 1024 ** 2;
    total += size;
    if (
      size > limit ||
      total > maxPackage ||
      size > Math.max(1024 ** 2, compressed * 200)
    )
      throw Error("packageSize");
    if (
      off + 30 > directory ||
      u32(off) !== 0x04034b50 ||
      u16(pos + 8) & 1 ||
      u16(off + 8) !== method ||
      ![0, 8].includes(method)
    )
      throw Error("zipError");
    const start = off + 30 + u16(off + 26) + u16(off + 28);
    if (
      start + compressed > directory ||
      dec.decode(bytes.subarray(off + 30, off + 30 + u16(off + 26))) !== name
    )
      throw Error("zipError");
    let blob = file.slice(start, start + compressed);
    if (method === 8) {
      const reader = blob
        .stream()
        .pipeThrough(new DecompressionStream("deflate-raw"))
        .getReader();
      const parts: BlobPart[] = [];
      let count = 0;
      for (;;) {
        const r = await reader.read();
        if (r.done) break;
        count += r.value.length;
        if (count > size) {
          await reader.cancel();
          throw Error("packageSize");
        }
        parts.push(new Uint8Array(r.value));
      }
      blob = new Blob(parts);
    }
    if (
      blob.size !== size ||
      crc(new Uint8Array(await blob.arrayBuffer())) !== u32(pos + 16)
    )
      throw Error("zipError");
    files.set(name, blob);
    pos += 46 + nameLen + u16(pos + 30) + u16(pos + 32);
  }
  if (pos !== end || !files.has("template.json")) throw Error("zipError");
  return files;
}
