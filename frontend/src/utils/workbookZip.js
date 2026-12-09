const maxXmlBytes = 4 * 1024 * 1024;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const invalid = () => new Error('The XLSX file is invalid or exceeds the worksheet size limit.');

export function openWorkbookZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = offset => view.getUint16(offset, true);
  const u32 = offset => view.getUint32(offset, true);

  let end = bytes.length - 22;
  for (; end >= Math.max(0, bytes.length - 65557); end -= 1) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break;
  }
  if (end < Math.max(0, bytes.length - 65557) || u16(end + 4) || u16(end + 6)) throw invalid();
  const entries = u16(end + 10);
  let offset = u32(end + 16);
  if (entries > 512 || u16(end + 8) !== entries || offset + u32(end + 12) !== end) throw invalid();
  const files = new Map();
  for (let index = 0; index < entries; index += 1) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) throw invalid();
    const length = u16(offset + 28);
    const next = offset + 46 + length + u16(offset + 30) + u16(offset + 32);
    if (next > end) throw invalid();
    const name = utf8.decode(bytes.subarray(offset + 46, offset + 46 + length));
    if (files.has(name)) throw invalid();
    files.set(name, {
      flags: u16(offset + 8), method: u16(offset + 10), compressed: u32(offset + 20),
      size: u32(offset + 24), start: u32(offset + 42)
    });
    offset = next;
  }

  return async function read(name) {
    const file = files.get(name);
    if (!file) return null;
    if (file.size > maxXmlBytes || file.start + 30 > end || file.flags & 1 ||
        ![0, 8].includes(file.method) || u32(file.start) !== 0x04034b50) throw invalid();
    const data = file.start + 30 + u16(file.start + 26) + u16(file.start + 28);
    if (data + file.compressed > end) throw invalid();
    const contents = bytes.subarray(data, data + file.compressed);
    if (file.method === 0) {
      if (contents.length !== file.size) throw invalid();
      return utf8.decode(contents);
    }
    const reader = new Blob([contents]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const result = new Uint8Array(file.size);
    let written = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (written + value.length > result.length) throw invalid();
        result.set(value, written);
        written += value.length;
      }
    } finally { await reader.cancel(); }
    if (written !== result.length) throw invalid();
    return utf8.decode(result);
  };
}
