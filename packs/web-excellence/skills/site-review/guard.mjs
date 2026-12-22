// Network safety: which addresses may be visited, and a filtering proxy that
// every browser request goes through, so redirects and subresources are held to
// the same rule as the address that was typed in.
import { createServer, request as httpRequest } from 'node:http';
import { connect, BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';

const loopback = new BlockList();
loopback.addSubnet('127.0.0.0', 8, 'ipv4');
loopback.addAddress('::1', 'ipv6');

const forbidden = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) forbidden.addSubnet(net, bits, 'ipv4');
// Anything with an IPv4 address inside it (mapped, NAT64, 6to4) is refused outright.
for (const [net, bits] of [['::', 96], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32],
  ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8]]) forbidden.addSubnet(net, bits, 'ipv6');

/** `new URL` drops a port that is the protocol's own. */
export const proxyPort = (via) => Number(via.port) || (via.protocol === 'https:' ? 443 : 80);

export function addressKind(ip) {
  const family = isIP(ip) === 4 ? 'ipv4' : 'ipv6';
  const mapped = ip.match(/^::ffff:(.+)$/i);
  if (mapped) return forbidden.check(ip, 'ipv6') || isIP(mapped[1]) !== 4 || addressKind(mapped[1]) !== 'public' ? 'private' : 'public';
  if (loopback.check(ip, family)) return 'loopback';
  return forbidden.check(ip, family) ? 'private' : 'public';
}

/** Resolve a host and refuse it unless every address is allowed. Returns one address to connect to. */
export async function resolveAllowed(hostname, { allowLocal = false, resolve = lookup } = {}) {
  const host = hostname.replace(/^\[|\]$/g, '');
  let addresses;
  try {
    addresses = isIP(host) ? [{ address: host }] : await resolve(host, { all: true });
  } catch (err) {
    throw new Error(`refused: cannot resolve ${host} (${err.code ?? err.message})`);
  }
  if (!addresses.length) throw new Error(`refused: ${host} has no address`);
  for (const { address } of addresses) {
    const kind = addressKind(address);
    if (kind === 'private') throw new Error(`refused: ${host} resolves to a private or reserved address (${address})`);
    if (kind === 'loopback' && !allowLocal) throw new Error(`refused: ${host} is a loopback address; pass --allow-local to review your own machine`);
  }
  return { address: addresses[0].address, loopback: addressKind(addresses[0].address) === 'loopback' };
}

/**
 * Let a page read but not send: anything other than GET, HEAD and OPTIONS is
 * stopped, and so is what `refuse` picks out. A stopped form submission gets
 * "204 No Content", so the page stays where it is.
 */
export async function lockWrites(context, { refuse = () => false, note = () => {} } = {}) {
  await context.route('**/*', (route) => {
    const request = route.request();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !refuse(request)) return route.continue();
    note(request);
    return request.isNavigationRequest() ? route.fulfill({ status: 204, body: '' }) : route.abort();
  });
  await context.routeWebSocket?.(/.*/, () => {});
}

/** Check the start address and the authorisation before anything is fetched. */
export async function checkTarget(raw, { allowLocal = false, authorized, resolve } = {}) {
  let url;
  try { url = new URL(raw); } catch { throw new Error(`refused: not a URL: ${raw}`); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('refused: only http and https pages can be reviewed');
  if (url.username || url.password) throw new Error('refused: the URL carries credentials; this tool never logs in');
  const { loopback: local } = await resolveAllowed(url.hostname, { allowLocal, resolve });
  if (!local) {
    if (url.protocol !== 'https:') throw new Error('refused: use https for any site that is not on this machine');
    if (typeof authorized !== 'string' || !authorized.trim()) {
      throw new Error('refused: pass --authorized "<who authorised this review>" for any site that is not on this machine');
    }
  }
  return { url, local };
}

/**
 * A proxy on 127.0.0.1. `only` limits it to one origin (supplied-HTML mode).
 * With `upstream` (an HTTPS proxy), public HTTPS is tunnelled through it; the
 * address is still checked here first, but the upstream does its own lookup.
 */
export async function startFilterProxy({ allowLocal = false, upstream, only, resolve } = {}) {
  const refused = new Set();
  const sockets = new Set();
  const track = (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); s.on('error', () => s.destroy()); return s; };
  const admit = async (hostname, port) => {
    if (only && `${hostname}:${port}` !== only) throw new Error(`refused: ${hostname} is outside the supplied page`);
    return resolveAllowed(hostname, { allowLocal, resolve });
  };

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url);
      const target = await admit(url.hostname, url.port || '80');
      if (upstream && !target.loopback) throw new Error(`refused: plain http to ${url.hostname} (use https)`);
      const headers = { ...req.headers };
      delete headers['proxy-connection'];
      const out = httpRequest({ host: target.address, port: url.port || 80, method: req.method, path: url.pathname + url.search, headers }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      out.on('error', () => res.destroy());
      req.pipe(out);
    } catch (err) {
      refused.add(err.message);
      res.writeHead(403, { 'content-type': 'text/plain' });
      res.end(err.message);
    }
  });

  server.on('connect', async (req, client, head) => {
    track(client);
    try {
      const { hostname, port } = new URL(`http://${req.url}`);
      const target = await admit(hostname, port || '80');
      const open = (socket) => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) socket.write(head);
        socket.pipe(client).pipe(socket);
      };
      if (upstream && !target.loopback) {
        const via = new URL(upstream);
        const socket = track(connect(proxyPort(via), via.hostname, () => {
          const auth = via.username ? `Proxy-Authorization: Basic ${Buffer.from(`${decodeURIComponent(via.username)}:${decodeURIComponent(via.password)}`).toString('base64')}\r\n` : '';
          socket.write(`CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\n${auth}\r\n`);
          socket.once('data', (chunk) => {
            if (!/^HTTP\/1\.[01] 200/.test(chunk.toString('latin1'))) return client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
            open(socket);
          });
        }));
        socket.on('close', () => client.destroy());
      } else {
        const socket = track(connect(Number(port || 80), target.address, () => open(socket)));
        socket.on('close', () => client.destroy());
      }
    } catch (err) {
      refused.add(err.message);
      client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    }
  });
  server.on('connection', track);

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    refused,
    close: () => new Promise((r) => { for (const s of sockets) s.destroy(); server.close(r); }),
  };
}
