import assert from 'node:assert/strict';
import { generateKeyPairSync, webcrypto } from 'node:crypto';
import test from 'node:test';
import { onRequestPost } from '../functions/api/offers.js';

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const headers = [
  'Received at (UTC)',
  'Name',
  'Contact number',
  'Email',
  'Address',
  'Offers consent'
];
const submission = {
  name: 'Test Customer',
  phone: '+91 9876543210',
  email: 'customer@example.com',
  address: 'Chiplun, Maharashtra',
  consent: true,
  turnstileToken: 'verified-token'
};

function makeRequest(body, origin = 'https://store.example', url = 'https://store.example/api/offers') {
  return new Request(url, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
}

test('rejects cross-origin submissions before contacting third parties', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    throw new Error('Unexpected external request');
  };

  try {
    const response = await onRequestPost({
      request: makeRequest(submission, 'https://untrusted.example'),
      env: {}
    });
    assert.equal(response.status, 403);
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects offers without consent', async () => {
  const response = await onRequestPost({
    request: makeRequest({ ...submission, consent: false }),
    env: {}
  });
  assert.equal(response.status, 400);
});

test('verifies Turnstile, initializes an empty Offers tab and appends the expected fields', async () => {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  const env = {
    GOOGLE_SHEET_ID: 'sheet_123',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'offers@example.iam.gserviceaccount.com',
    GOOGLE_PRIVATE_KEY: privateKey,
    TURNSTILE_SECRET_KEY: 'test-secret',
    OFFERS_ALLOWED_ORIGIN: 'https://store.example'
  };
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input);
    calls.push({ url, init });
    if (url.hostname === 'challenges.cloudflare.com') {
      return Response.json({ success: true, action: 'offers', hostname: 'store.example' });
    }
    if (url.hostname === 'oauth2.googleapis.com') {
      return Response.json({ access_token: 'test-access-token' });
    }
    if (url.hostname === 'sheets.googleapis.com' && url.pathname.endsWith('/values/Offers!A1%3AF1')) {
      return init.method === 'PUT'
        ? Response.json({ updatedCells: headers.length })
        : Response.json({});
    }
    if (url.hostname === 'sheets.googleapis.com' && url.pathname.endsWith('/values/Offers!A%3AF:append')) {
      return Response.json({ updates: { updatedRows: 1 } });
    }
    throw new Error(`Unexpected request: ${url.href}`);
  };

  try {
    const response = await onRequestPost({
      request: makeRequest(submission, 'https://store.example', 'https://offers-api.example/api/offers'),
      env
    });
    assert.equal(response.status, 201);
    assert.equal(calls.length, 5);
    const headerCall = calls.find(call => call.init.method === 'PUT');
    assert.ok(headerCall);
    assert.deepEqual(JSON.parse(headerCall.init.body).values, [headers]);
    const appendCall = calls.find(call => call.url.pathname.endsWith('/values/Offers!A%3AF:append'));
    assert.ok(appendCall);
    assert.equal(appendCall.init.headers.Authorization, 'Bearer test-access-token');
    assert.deepEqual(JSON.parse(appendCall.init.body).values[0].slice(1), [
      submission.name,
      submission.phone,
      submission.email,
      submission.address,
      'Yes'
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('does not append when the Offers tab headers do not match', async () => {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });
  const env = {
    GOOGLE_SHEET_ID: 'sheet_123',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'offers@example.iam.gserviceaccount.com',
    GOOGLE_PRIVATE_KEY: privateKey,
    TURNSTILE_SECRET_KEY: 'test-secret'
  };
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async input => {
    const url = new URL(input);
    calls.push(url);
    if (url.hostname === 'challenges.cloudflare.com') {
      return Response.json({ success: true, action: 'offers', hostname: 'store.example' });
    }
    if (url.hostname === 'oauth2.googleapis.com') {
      return Response.json({ access_token: 'test-access-token' });
    }
    if (url.hostname === 'sheets.googleapis.com') {
      return Response.json({ values: [['Customer', 'Phone']] });
    }
    throw new Error(`Unexpected request: ${url.href}`);
  };

  try {
    const response = await onRequestPost({
      request: makeRequest(submission),
      env
    });
    assert.equal(response.status, 409);
    assert.equal(calls.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
