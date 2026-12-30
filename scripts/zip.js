/* Writes a plain zip file with no compression, so the same files always give the same bytes. */
'use strict';

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* files: [{ name, bytes }], date: 'YYYY-MM-DD'. Names use forward slashes and plain letters. */
module.exports = function zip(files, date) {
  const [y, m, d] = date.split('-').map(Number);
  const day = ((y - 1980) << 9) | (m << 5) | d;
  const bodies = [];
  const index = [];
  let at = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x0800, 6);
    head.writeUInt16LE(day, 12);
    head.writeUInt32LE(crc32(file.bytes), 14);
    head.writeUInt32LE(file.bytes.length, 18);
    head.writeUInt32LE(file.bytes.length, 22);
    head.writeUInt16LE(name.length, 26);
    bodies.push(head, name, file.bytes);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    head.copy(entry, 6, 4, 28);
    entry.writeUInt32LE(at, 42);
    index.push(entry, name);
    at += head.length + name.length + file.bytes.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...bodies, list, end]);
};
