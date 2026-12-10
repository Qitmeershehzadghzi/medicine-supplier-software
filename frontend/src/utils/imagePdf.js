const encoder = new TextEncoder();

// A PDF page containing one JPEG. JPEG bytes are embedded directly so their
// original resolution is retained, including the browser's text shaping.
export function packPdf(pages, { width = 595.28, height = 841.89 } = {}) {
  if (!pages.length) throw new Error('A PDF requires at least one page.');
  const parts = [];
  const offsets = [0];
  let bytes = 0;
  function append(value) {
    const chunk = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(chunk);
    bytes += chunk.length;
  }
  function object(id, content) {
    offsets[id] = bytes;
    append(id + ' 0 obj\n');
    for (const part of content) append(part);
    append('\nendobj\n');
  }
  function stream(attributes, data) {
    return ['<< ' + attributes + ' /Length ' + data.length + ' >>\nstream\n', data, '\nendstream'];
  }

  append('%PDF-1.4\n');
  append(Uint8Array.of(37, 226, 227, 207, 211, 10));
  object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  const kids = pages.map((_, index) => (3 + index * 3) + ' 0 R').join(' ');
  object(2, ['<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids + '] >>']);
  pages.forEach((page, index) => {
    const id = 3 + index * 3;
    object(id, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + width + ' ' + height +
      '] /Resources << /XObject << /InvoicePage ' + (id + 1) + ' 0 R >> >> /Contents ' + (id + 2) + ' 0 R >>']);
    object(id + 1, stream('/Type /XObject /Subtype /Image /Width ' + page.width + ' /Height ' +
      page.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode', page.jpeg));
    object(id + 2, stream('', encoder.encode('q\n' + width + ' 0 0 ' + height + ' 0 0 cm\n/InvoicePage Do\nQ\n')));
  });

  const xref = bytes;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}
