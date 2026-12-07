import { openWorkbookZip } from './workbookZip.js';

function xml(text) {
  if (!text || /<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('A required XLSX worksheet could not be read.');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagNameNS('*', 'parsererror').length) throw new Error('The XLSX worksheet contains invalid XML.');
  return doc;
}

const elements = (node, name) => Array.from(node.getElementsByTagNameNS('*', name));
const child = (node, name) => Array.from(node.children).find(element => element.localName === name);
const textValue = node => [...node.children].map(element => {
  if (element.localName === 't') return element.textContent;
  return element.localName === 'r' ? child(element, 't')?.textContent || '' : '';
}).join('');
const toCsv = row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(',');

function worksheetPath(relationship) {
  if (!relationship || relationship.getAttribute('TargetMode') === 'External' ||
      !relationship.getAttribute('Type')?.endsWith('/worksheet')) throw new Error('The first XLSX tab must be a worksheet.');
  const target = relationship.getAttribute('Target') || '';
  const path = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
  if (!/^xl\/worksheets\/[\w.-]+\.xml$/.test(path)) throw new Error('The XLSX worksheet location is unsupported.');
  return path;
}

export async function workbookToCsv(bytes) {
  const read = openWorkbookZip(bytes);
  const book = xml(await read('xl/workbook.xml'));
  const first = elements(book, 'sheet')[0];
  const linkId = first && [...first.attributes].find(attr => attr.localName === 'id')?.value;
  const links = xml(await read('xl/_rels/workbook.xml.rels'));
  const link = elements(links, 'Relationship').find(item => item.getAttribute('Id') === linkId);
  const sheet = xml(await read(worksheetPath(link)));
  const shared = await read('xl/sharedStrings.xml');
  const strings = shared ? elements(xml(shared), 'si').map(textValue) : [];
  const uses1904 = ['1', 'true'].includes(elements(book, 'workbookPr')[0]?.getAttribute('date1904'));
  const rows = [];
  let expiryColumn = -1;
  let width = 0;
  let serializedLength = 0;

  for (const row of elements(sheet, 'row')) {
    const rowNumber = Number(row.getAttribute('r')) || rows.length + 1;
    if (rowNumber <= rows.length || rowNumber > 10000) throw new Error('Keep import data near the top of the worksheet.');
    const cells = [];
    for (const cell of [...row.children].filter(element => element.localName === 'c')) {
      const address = /^([A-Z]{1,3})\d+$/.exec(cell.getAttribute('r') || '');
      const index = address ? [...address[1]].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1 : cells.length;
      if (index >= 64) throw new Error('Keep the worksheet columns within the import template.');
      const type = cell.getAttribute('t');
      if (child(cell, 'f') || type === 'e') throw new Error('Replace formulas and cell errors with values before importing. Worksheet row ' + rowNumber + '.');
      const raw = child(cell, 'v')?.textContent ?? '';
      let value = raw;
      if (type === 's') {
        value = /^\d+$/.test(raw) ? strings[Number(raw)] : undefined;
        if (value === undefined) throw new Error('An XLSX shared cell value could not be read.');
      } else if (type === 'inlineStr') {
        const inline = child(cell, 'is');
        value = inline ? textValue(inline) : '';
      } else if (index === expiryColumn && type === 'd') {
        value = raw.slice(0, 10);
      } else if (index === expiryColumn && uses1904 && (!type || type === 'n') && /^\d+(?:\.\d+)?$/.test(raw)) {
        value = String(Number(raw) + 1462);
      }
      cells[index] = value;
    }
    while (cells.length && !cells.at(-1)) cells.pop();
    if (rowNumber === 1) {
      width = cells.length;
      expiryColumn = cells.indexOf('expiryDate');
    }
    while (rows.length < rowNumber - 1) rows.push('');
    const csvRow = cells.some(Boolean) ? toCsv(Array.from({ length: Math.max(width, cells.length) }, (_, i) => cells[i] ?? '')) : '';
    rows.push(csvRow);
    serializedLength += csvRow.length;
    if (serializedLength + rows.length > 1_000_000) throw new Error('The worksheet exceeds the import size limit.');
  }
  return rows.join('\n');
}
