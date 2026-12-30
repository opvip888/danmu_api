import { gzipSync } from 'node:zlib';

function acceptsGzip(acceptEncoding = '') {
  let gzipQuality;
  let wildcardQuality;

  for (const item of acceptEncoding.split(',')) {
    const [rawName, ...rawParameters] = item.trim().toLowerCase().split(';');
    const name = rawName.trim();
    if (name !== 'gzip' && name !== '*') continue;

    const qParameter = rawParameters
      .map(parameter => parameter.trim())
      .find(parameter => parameter.startsWith('q='));
    const quality = qParameter === undefined ? 1 : Number(qParameter.slice(2));
    const normalizedQuality = Number.isFinite(quality) ? quality : 0;

    if (name === 'gzip') gzipQuality = normalizedQuality;
    else wildcardQuality = normalizedQuality;
  }

  return (gzipQuality ?? wildcardQuality ?? 0) > 0;
}

export async function compressUiResponse(request, response) {
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/') return response;
  if (response.status !== 200 || !response.headers.get('content-type')?.toLowerCase().includes('text/html')) return response;
  if (!acceptsGzip(request.headers.get('accept-encoding') || '')) return response;
  if (response.headers.has('content-encoding') || !response.body) return response;

  const body = Buffer.from(await response.arrayBuffer());
  if (body.length < 1024) return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });

  const headers = new Headers(response.headers);
  headers.set('Content-Encoding', 'gzip');
  headers.delete('Content-Length');
  const vary = headers.get('Vary');
  if (vary !== '*') {
    const values = (vary || '').split(',').map(value => value.trim()).filter(Boolean);
    if (!values.some(value => value.toLowerCase() === 'accept-encoding')) values.push('Accept-Encoding');
    headers.set('Vary', values.join(', '));
  }

  return new Response(gzipSync(body, { level: 6 }), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
