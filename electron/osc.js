// Codificador y decodificador puro de paquetes OSC 1.0 (Open Sound Control)
// Compatible con consolas Behringer X AIR (XR18 / X18 / XR16 / XR12 / MR18)

function pad4(len) {
  return (4 - (len % 4)) % 4;
}

function encodeString(str) {
  const strBuf = Buffer.from(String(str), 'utf8');
  const padLen = 1 + pad4(strBuf.length + 1);
  return Buffer.concat([strBuf, Buffer.alloc(padLen)]);
}

function encodeOSC(address, args = []) {
  const parts = [encodeString(address)];
  let typeTags = ',';
  const argBuffers = [];

  for (const arg of args) {
    if (arg && typeof arg === 'object' && 'type' in arg && 'value' in arg) {
      typeTags += arg.type;
      if (arg.type === 'i') {
        const b = Buffer.alloc(4);
        b.writeInt32BE(Math.round(arg.value), 0);
        argBuffers.push(b);
      } else if (arg.type === 'f') {
        const b = Buffer.alloc(4);
        b.writeFloatBE(Number(arg.value), 0);
        argBuffers.push(b);
      } else if (arg.type === 's') {
        argBuffers.push(encodeString(arg.value));
      } else if (arg.type === 'b') {
        const data = Buffer.isBuffer(arg.value) ? arg.value : Buffer.from(arg.value);
        const lenBuf = Buffer.alloc(4);
        lenBuf.writeInt32BE(data.length, 0);
        const padBuf = Buffer.alloc(pad4(data.length));
        argBuffers.push(Buffer.concat([lenBuf, data, padBuf]));
      }
    } else if (typeof arg === 'string') {
      typeTags += 's';
      argBuffers.push(encodeString(arg));
    } else if (typeof arg === 'number') {
      if (Number.isInteger(arg)) {
        typeTags += 'i';
        const b = Buffer.alloc(4);
        b.writeInt32BE(arg, 0);
        argBuffers.push(b);
      } else {
        typeTags += 'f';
        const b = Buffer.alloc(4);
        b.writeFloatBE(arg, 0);
        argBuffers.push(b);
      }
    }
  }

  parts.push(encodeString(typeTags));
  parts.push(...argBuffers);
  return Buffer.concat(parts);
}

function readString(buf, offset) {
  let end = offset;
  while (end < buf.length && buf[end] !== 0) end++;
  const value = buf.toString('utf8', offset, end);
  const next = end + 1 + pad4(end - offset + 1);
  return { value, next };
}

function decodeOSC(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  const addr = readString(buf, 0);
  let offset = addr.next;
  if (offset >= buf.length) {
    return { address: addr.value, args: [] };
  }

  const tags = readString(buf, offset);
  offset = tags.next;
  const typeTags = tags.value.startsWith(',') ? tags.value.slice(1) : tags.value;
  const args = [];

  for (let i = 0; i < typeTags.length; i++) {
    const t = typeTags[i];
    if (t === 'i') {
      if (offset + 4 > buf.length) break;
      args.push({ type: 'i', value: buf.readInt32BE(offset) });
      offset += 4;
    } else if (t === 'f') {
      if (offset + 4 > buf.length) break;
      args.push({ type: 'f', value: buf.readFloatBE(offset) });
      offset += 4;
    } else if (t === 's') {
      const s = readString(buf, offset);
      args.push({ type: 's', value: s.value });
      offset = s.next;
    } else if (t === 'b') {
      if (offset + 4 > buf.length) break;
      const len = buf.readInt32BE(offset);
      offset += 4;
      if (offset + len > buf.length) break;
      args.push({ type: 'b', value: buf.subarray(offset, offset + len) });
      offset += len + pad4(len);
    }
  }

  return { address: addr.value, args };
}

module.exports = { encodeOSC, decodeOSC };
