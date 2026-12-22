// Loopback server for the benchmark fixtures and tests. No dependencies.
//   ?delay=<ms> delays any response. /img/<w>x<h>.png draws a PNG (add ?noise=1 for a heavy one).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { deflateSync, crc32 } from 'node:zlib';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('./fixtures/', import.meta.url));

export function png(w, h, noise = false) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 3 + 1) * h);
  let seed = 7;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w * 3; x++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      raw[y * (w * 3 + 1) + 1 + x] = noise ? seed >>> 16 & 255 : [40, 90, 140][x % 3];
    }
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

export async function serve(root = ROOT, port = 0) {
  const log = [];
  const server = createServer(async (req, res) => {
    log.push({ method: req.method, url: req.url });
    const url = new URL(req.url, 'http://x');
    const delay = Math.min(Number(url.searchParams.get('delay')) || 0, 10000);
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const send = (status, type, body) => { res.writeHead(status, { 'content-type': type }); res.end(body); };
    const image = url.pathname.match(/^\/img\/(\d+)x(\d+)\.png$/);
    if (image) {
      return send(200, 'image/png', png(Math.min(+image[1], 3000), Math.min(+image[2], 3000), url.searchParams.has('noise')));
    }
    const name = normalize(url.pathname).replace(/^([/\\.])+/, '') || 'clean.html';
    try {
      const body = await readFile(join(root, name));
      const type = name.endsWith('.css') ? 'text/css' : name.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8';
      send(200, type, body);
    } catch {
      send(404, 'text/plain', 'not found');
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { server, log, origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { origin } = await serve(ROOT, Number(process.argv[2]) || 4173);
  console.log(origin);
}
