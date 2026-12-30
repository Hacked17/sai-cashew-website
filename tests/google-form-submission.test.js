import assert from 'node:assert/strict';
import test from 'node:test';
import { createGoogleFormEntries } from '../src/googleFormSubmission.js';

test('maps storefront values to the matching Google Form questions', () => {
  assert.deepEqual(createGoogleFormEntries({
    name: ' Test Customer ',
    phone: ' +91 9876543210 ',
    email: ' customer@example.com ',
    address: ' Chiplun, Maharashtra ',
    consent: true
  }), [
    ['entry.332628941', 'Test Customer'],
    ['entry.345476420', '+91 9876543210'],
    ['entry.1330226996', 'customer@example.com'],
    ['entry.458425627', 'Chiplun, Maharashtra'],
    ['entry.565038039', 'I Agree']
  ]);
});

test('does not create a Google Form submission without consent', () => {
  assert.throws(() => createGoogleFormEntries({
    name: 'Test Customer',
    phone: '+91 9876543210',
    email: 'customer@example.com',
    address: 'Chiplun, Maharashtra',
    consent: false
  }), /Consent is required/);
});
