const OFFER_HEADERS = [
  'Received at (UTC)',
  'Name',
  'Contact number',
  'Email',
  'Address',
  'Offers consent'
];
const SHEET_TAB = 'Offers';
const MAX_BODY_BYTES = 16 * 1024;
const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function validateSubmission(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Please provide the required form details.');
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const phoneDigits = phone.replace(/\D/g, '');

  if (name.length < 2 || name.length > 120) {
    throw new Error('Enter a name between 2 and 120 characters.');
  }
  if (!/^[+()\d\s-]{7,20}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    throw new Error('Enter a valid contact number.');
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (address.length < 5 || address.length > 500) {
    throw new Error('Enter an address between 5 and 500 characters.');
  }
  if (body.consent !== true) {
    throw new Error('Consent is required before saving your details.');
  }
  if (typeof body.turnstileToken !== 'string' || body.turnstileToken.length < 1 || body.turnstileToken.length > 2048) {
    throw new Error('Complete the security check before submitting.');
  }

  return { name, phone, email, address, turnstileToken: body.turnstileToken };
}

async function readSubmission(request) {
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw Object.assign(new Error('Submit the form as JSON.'), { status: 415 });
  }

  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    throw Object.assign(new Error('Request body is too large.'), { status: 413 });
  }
  if (!request.body) {
    throw new Error('Request body is required.');
  }

  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_BODY_BYTES) {
      await reader.cancel();
      throw Object.assign(new Error('Request body is too large.'), { status: 413 });
    }
    chunks.push(value);
  }
  const bodyBytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bodyBytes));
  } catch {
    throw new Error('Request body must be valid JSON.');
  }
  return validateSubmission(body);
}

function base64Url(bytes) {
  const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join('');
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function encodeJson(value) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function privateKeyBytes(privateKey) {
  const pem = privateKey
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const binary = atob(pem);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function createGoogleAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  const unsignedToken = [
    encodeJson({ alg: 'RS256', typ: 'JWT' }),
    encodeJson({
      iss: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      scope: SHEETS_SCOPE,
      aud: GOOGLE_TOKEN_URL,
      iat: now,
      exp: now + 3600
    })
  ].join('.');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    privateKeyBytes(env.GOOGLE_PRIVATE_KEY),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsignedToken)
  );
  const assertion = `${unsignedToken}.${base64Url(new Uint8Array(signature))}`;
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });

  if (!response.ok) {
    throw new Error(`Google authorization failed (${response.status}).`);
  }
  const tokenData = await response.json();
  if (typeof tokenData.access_token !== 'string' || !tokenData.access_token) {
    throw new Error('Google authorization did not return an access token.');
  }
  return tokenData.access_token;
}

async function verifyTurnstile(token, request, secret, allowedHostname) {
  const formData = new URLSearchParams({ secret, response: token });
  const clientIp = request.headers.get('CF-Connecting-IP');
  if (clientIp) formData.set('remoteip', clientIp);

  const response = await fetch(TURNSTILE_VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formData
  });
  if (!response.ok) {
    throw new Error(`Turnstile verification failed (${response.status}).`);
  }
  const result = await response.json();
  return result.success === true
    && result.action === 'offers'
    && result.hostname === allowedHostname;
}

function sheetsRangeUrl(sheetId, range) {
  return `${GOOGLE_SHEETS_API}/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(range)}`;
}

async function readGoogleResponse(response, operation) {
  if (!response.ok) {
    throw new Error(`${operation} failed (${response.status}).`);
  }
  return response.json();
}

async function ensureHeaders(sheetId, accessToken) {
  const range = `${SHEET_TAB}!A1:F1`;
  const headersUrl = `${sheetsRangeUrl(sheetId, range)}?valueRenderOption=FORMATTED_VALUE`;
  const headersResponse = await fetch(headersUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const headerData = await readGoogleResponse(headersResponse, 'Reading the offers sheet headers');
  const existingHeaders = Array.isArray(headerData.values) ? (headerData.values[0] || []) : [];

  if (existingHeaders.length === 0) {
    const writeResponse = await fetch(`${sheetsRangeUrl(sheetId, range)}?valueInputOption=RAW`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ values: [OFFER_HEADERS] })
    });
    await readGoogleResponse(writeResponse, 'Creating the offers sheet headers');
    return;
  }

  const headersMatch = existingHeaders.length === OFFER_HEADERS.length
    && OFFER_HEADERS.every((header, index) => existingHeaders[index] === header);
  if (!headersMatch) {
    throw Object.assign(
      new Error(`The “${SHEET_TAB}” tab must have these headers in row 1, columns A–F: ${OFFER_HEADERS.join(', ')}.`),
      { status: 409 }
    );
  }
}

async function appendToGoogleSheet(details, env, accessToken) {
  await ensureHeaders(env.GOOGLE_SHEET_ID, accessToken);
  const appendUrl = `${sheetsRangeUrl(env.GOOGLE_SHEET_ID, `${SHEET_TAB}!A:F`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  const response = await fetch(appendUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      values: [[new Date().toISOString(), details.name, details.phone, details.email, details.address, 'Yes']]
    })
  });
  await readGoogleResponse(response, 'Appending the offer submission');
}

export async function onRequestPost({ request, env }) {
  const requestUrl = new URL(request.url);
  const allowedOrigin = env.OFFERS_ALLOWED_ORIGIN || requestUrl.origin;
  let allowedHostname;
  try {
    const parsedAllowedOrigin = new URL(allowedOrigin);
    if (parsedAllowedOrigin.origin !== allowedOrigin) {
      return jsonResponse(503, { error: 'The offers API has an invalid allowed-origin configuration.' });
    }
    allowedHostname = parsedAllowedOrigin.hostname;
  } catch {
    return jsonResponse(503, { error: 'The offers API has an invalid allowed-origin configuration.' });
  }

  if (request.headers.get('origin') !== allowedOrigin) {
    return jsonResponse(403, { error: 'Offers can only be submitted from this site.' });
  }

  let details;
  try {
    details = await readSubmission(request);
  } catch (error) {
    return jsonResponse(Number.isInteger(error.status) ? error.status : 400, {
      error: error.message || 'The form details are invalid.'
    });
  }

  if (!env.GOOGLE_SHEET_ID || !env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !env.GOOGLE_PRIVATE_KEY || !env.TURNSTILE_SECRET_KEY) {
    return jsonResponse(503, { error: 'The online offers form is not configured. Please contact the store.' });
  }
  if (!/^[A-Za-z0-9_-]+$/.test(env.GOOGLE_SHEET_ID)) {
    return jsonResponse(503, { error: 'The online offers form has an invalid sheet configuration.' });
  }

  try {
    const verified = await verifyTurnstile(
      details.turnstileToken,
      request,
      env.TURNSTILE_SECRET_KEY,
      allowedHostname
    );
    if (!verified) {
      return jsonResponse(403, { error: 'The security check failed. Please try again.' });
    }

    const accessToken = await createGoogleAccessToken(env);
    await appendToGoogleSheet(details, env, accessToken);
    return jsonResponse(201, { message: 'Your details were saved to the offers spreadsheet.' });
  } catch (error) {
    console.error('[offers] Could not save the spreadsheet entry:', error instanceof Error ? error.message : 'Unknown error.');
    return jsonResponse(Number.isInteger(error.status) ? error.status : 502, {
      error: error.message || 'Could not save your details. Please contact the store.'
    });
  }
}
