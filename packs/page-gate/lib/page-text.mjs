// Turns file and response bytes into text with the encoding a browser would pick: a byte-order
// mark first, then the charset the server sent, then the one the file declares.

const BOMS = [['utf-8', [0xef, 0xbb, 0xbf]], ['utf-16le', [0xff, 0xfe]], ['utf-16be', [0xfe, 0xff]]];
const DECLARED = {
  html: /<meta\b[^>]*\bcharset\s*=\s*["']?\s*([\w.:-]+)/i,
  css: /^@charset "([^"]+)";/,
};
const PRESCAN_BYTES = 1024;

function declaredIn(bytes, kind) {
  const label = DECLARED[kind]?.exec(Buffer.from(bytes.subarray(0, PRESCAN_BYTES)).toString('latin1'))?.[1];
  // A file that can be read as ASCII is not UTF-16, whatever it says about itself.
  return label && /^utf-?16/i.test(label) ? 'utf-8' : label;
}

export function decodeText(bytes, { kind, charset, fallback = 'utf-8' } = {}) {
  const bom = BOMS.find(([, mark]) => mark.every((byte, k) => bytes[k] === byte))?.[0];
  const encoding = bom ?? charset ?? declaredIn(bytes, kind) ?? fallback;
  try {
    return { text: new TextDecoder(encoding).decode(bytes), encoding };
  } catch {
    throw new Error(`uses the character set "${encoding}", which the gate cannot read`);
  }
}
