import { onRequestPost } from './functions/api/offers.js';

function jsonResponse(status, body, headers = {}) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
  responseHeaders.set('Cache-Control', 'no-store');

  return new Response(JSON.stringify(body), {
    status,
    headers: responseHeaders
  });
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function addCorsHeaders(response, origin) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(corsHeaders(origin))) {
    headers.set(name, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname !== '/api/offers') {
      return jsonResponse(404, { error: 'Endpoint not found.' });
    }
    if (!env.OFFERS_ALLOWED_ORIGIN) {
      return jsonResponse(503, { error: 'The offers API is missing its allowed-origin configuration.' });
    }
    if (request.headers.get('Origin') !== env.OFFERS_ALLOWED_ORIGIN) {
      return jsonResponse(403, { error: 'Offers can only be submitted from this site.' });
    }

    const headers = corsHeaders(env.OFFERS_ALLOWED_ORIGIN);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'POST') {
      return jsonResponse(405, { error: 'Use POST to submit the offers form.' }, headers);
    }

    const response = await onRequestPost({ request, env });
    return addCorsHeaders(response, env.OFFERS_ALLOWED_ORIGIN);
  }
};
