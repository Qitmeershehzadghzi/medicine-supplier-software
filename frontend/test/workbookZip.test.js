import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { openWorkbookZip } from '../src/utils/workbookZip.js';

function makeZip(text, advertisedSize = Buffer.byteLength(text)) {
  const name = Buffer.from('xl/workbook.xml');
  const payload = deflateRawSync(text);
  const local = Buffer.alloc(30);
  const central = Buffer.alloc(46);
  const end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(payload.length, 20);
  central.writeUInt32LE(advertisedSize, 24);
  central.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(local.length + name.length + payload.length, 16);
  return Buffer.concat([local, name, payload, central, name, end]);
}

test('reads deflated workbook XML and leaves missing entries absent', async () => {
  const value = '<workbook><sheet name="Stock"/></workbook>';
  const read = openWorkbookZip(makeZip(value));
  assert.equal(await read('xl/workbook.xml'), value);
  assert.equal(await read('xl/sharedStrings.xml'), null);
});

test('rejects a truncated archive and refuses data beyond its declared size', async () => {
  assert.throws(() => openWorkbookZip(Buffer.from('fake')), /invalid/);
  const read = openWorkbookZip(makeZip('<workbook/>', 2));
  await assert.rejects(read('xl/workbook.xml'), /invalid/);
});
