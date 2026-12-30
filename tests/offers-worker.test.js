import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.js';

const allowedOrigin = 'https://hacked17.github.io';
const workerUrl = 'https://sai-cashew-offers-api.example.workers.dev/api/offers';

test('allows an offer API CORS preflight only from the configured site', async () => {
  const response = await worker.fetch(new Request(workerUrl, {
    method: 'OPTIONS',
    headers: { Origin: allowedOrigin }
  }), {
    OFFERS_ALLOWED_ORIGIN: allowedOrigin
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), allowedOrigin);
  assert.equal(response.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
  assert.equal(response.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
});

test('rejects requests from a different origin without enabling CORS', async () => {
  const response = await worker.fetch(new Request(workerUrl, {
    method: 'OPTIONS',
    headers: { Origin: 'https://untrusted.example' }
  }), {
    OFFERS_ALLOWED_ORIGIN: allowedOrigin
  });

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});

test('returns CORS headers on offer API errors for the configured site', async () => {
  const response = await worker.fetch(new Request(workerUrl, {
    method: 'POST',
    headers: {
      Origin: allowedOrigin,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: 'Test Customer',
      phone: '+91 9876543210',
      email: 'customer@example.com',
      address: 'Chiplun, Maharashtra',
      consent: true,
      turnstileToken: 'verified-token'
    })
  }), {
    OFFERS_ALLOWED_ORIGIN: allowedOrigin
  });

  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), allowedOrigin);
});
