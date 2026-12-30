import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { compressUiResponse } from '../../../node-functions/response-compression.js';

const makeRequest = (path = '/', acceptEncoding = 'gzip') => new Request(`https://example.test${path}`, {
  headers: { 'Accept-Encoding': acceptEncoding },
});

const html = '<!doctype html><html><body>' + 'Repeated UI markup and styles '.repeat(200) + '</body></html>';

test('compresses only an accepted root HTML response and preserves its body', async () => {
  const response = new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', Vary: 'Origin', 'Content-Length': String(Buffer.byteLength(html)) },
  });
  const compressed = await compressUiResponse(makeRequest('/', 'br, gzip;q=0.8'), response);

  assert.equal(compressed.headers.get('content-encoding'), 'gzip');
  assert.equal(compressed.headers.get('content-length'), null);
  assert.match(compressed.headers.get('vary'), /Origin/i);
  assert.match(compressed.headers.get('vary'), /Accept-Encoding/i);
  assert.deepEqual(gunzipSync(Buffer.from(await compressed.arrayBuffer())).toString(), html);
});

test('honors an explicit gzip;q=0 even if wildcard encoding is accepted', async () => {
  const response = new Response(html, { headers: { 'Content-Type': 'text/html' } });
  const result = await compressUiResponse(makeRequest('/', 'gzip;q=0, *;q=1'), response);
  assert.equal(result, response);
});

test('does not compress dynamic API JSON even on the root path', async () => {
  const response = new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json' } });
  const result = await compressUiResponse(makeRequest('/'), response);
  assert.equal(result, response);
});

test('does not compress HTML on API paths', async () => {
  const response = new Response(html, { headers: { 'Content-Type': 'text/html' } });
  const result = await compressUiResponse(makeRequest('/token/api/v2/example'), response);
  assert.equal(result, response);
});

test('does not compress when the client does not accept gzip', async () => {
  const response = new Response(html, { headers: { 'Content-Type': 'text/html' } });
  const result = await compressUiResponse(makeRequest('/', 'br, identity'), response);
  assert.equal(result, response);
});
