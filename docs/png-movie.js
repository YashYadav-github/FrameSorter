// A QuickTime video track containing one independently decodable PNG per frame.
const uint32Max = 0xffffffff;
const utf8 = new TextEncoder();
const matrix = words(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

function words(...values) {
  const buffer = new Uint8Array(values.length * 4);
  const view = new DataView(buffer.buffer);
  values.forEach((value, index) => view.setUint32(index * 4, value));
  return buffer;
}

function shorts(...values) {
  const buffer = new Uint8Array(values.length * 2);
  const view = new DataView(buffer.buffer);
  values.forEach((value, index) => view.setUint16(index * 2, value));
  return buffer;
}

function header(type, size) {
  const result = new Uint8Array(8);
  result.set(words(size));
  result.set(utf8.encode(type), 4);
  return result;
}

function atom(type, ...parts) {
  const size = 8 + parts.reduce((sum, part) => sum + part.byteLength, 0);
  const result = new Uint8Array(size);
  result.set(header(type, size));
  let offset = 8;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.byteLength;
  }
  return result;
}

function sampleDescription(width, height) {
  const compressor = new Uint8Array(32);
  compressor.set([3, ...utf8.encode('PNG')]);
  return atom('png ', new Uint8Array(6), shorts(1), words(0, 0, 0, 0),
    shorts(width, height), words(0x480000, 0x480000, 0), shorts(1), compressor, shorts(24, 0xffff));
}

function handler(componentType, componentSubtype) {
  return atom('hdlr', words(0), utf8.encode(componentType + componentSubtype), words(0, 0, 0), new Uint8Array(1));
}

export function makePngMovie(frames, width, height, fps) {
  const count = frames.length;
  let timescale = 0;
  let ticksPerFrame = 0;
  // Represent the requested FPS as a ratio, favoring exact common rates.
  for (const scale of [1, 1000, 1_000_000]) {
    const rate = Math.round(fps * scale);
    if (!rate || rate > uint32Max || count * scale > uint32Max) continue;
    timescale = rate;
    ticksPerFrame = scale;
    if (Math.abs(rate / scale - fps) < 1e-9) break;
  }
  const duration = count * ticksPerFrame;
  if (!timescale || width > 65535 || height > 65535) {
    throw new Error('These dimensions or FPS cannot be represented in the lossless MOV.');
  }

  const sizes = new Uint8Array(4 * count);
  const sizeTable = new DataView(sizes.buffer);
  let mediaSize = 8;
  for (const [index, frame] of frames.entries()) {
    sizeTable.setUint32(index * 4, frame.size);
    mediaSize += frame.size;
    if (mediaSize > uint32Max) throw new Error('This lossless MOV would exceed 4 GB. Use the Python version for this export.');
  }

  // The media data is one contiguous chunk, after the file type and mdat headers.
  const ftyp = atom('ftyp', utf8.encode('qt  '), words(0), utf8.encode('qt  '));
  const table = atom('stbl',
    atom('stsd', words(0, 1), sampleDescription(width, height)),
    atom('stts', words(0, 1, count, ticksPerFrame)),
    atom('stsc', words(0, 1, 1, count, 1)),
    atom('stsz', words(0, 0, count), sizes),
    atom('stco', words(0, 1, ftyp.byteLength + 8)));
  const mediaInfo = atom('minf', atom('vmhd', words(1, 0, 0)), handler('dhlr', 'alis'),
    atom('dinf', atom('dref', words(0, 1), atom('url ', words(1)))), table);
  const media = atom('mdia', atom('mdhd', words(0, 0, 0, timescale, duration), shorts(0, 0)),
    handler('mhlr', 'vide'), mediaInfo);
  const trackHeader = atom('tkhd', words(7, 0, 0, 1, 0, duration, 0, 0, 0, 0), matrix,
    words(width * 65536, height * 65536));
  const movieHeader = atom('mvhd', words(0, 0, 0, timescale, duration, 0x10000, 0x01000000, 0, 0),
    matrix, words(0, 0, 0, 0, 0, 0, 2));
  const movie = atom('moov', movieHeader, atom('trak', trackHeader, media));
  return {
    blob: new Blob([ftyp, header('mdat', mediaSize), ...frames, movie], { type: 'video/quicktime' }),
    extension: 'mov',
    seconds: duration / timescale,
  };
}
