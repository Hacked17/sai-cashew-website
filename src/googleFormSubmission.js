export const GOOGLE_FORM_RESPONSE_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfYrM-_ubDYymrr50Y5FmwSeycoNqLMCJiZBF4qwk2LGmhWNA/formResponse';
export const GOOGLE_FORM_RESPONSE_TARGET = 'google-form-response';

export function createGoogleFormEntries({ name, phone, email, address, consent }) {
  if (!consent) {
    throw new Error('Consent is required before submitting.');
  }

  return [
    ['entry.332628941', String(name ?? '').trim()],
    ['entry.345476420', String(phone ?? '').trim()],
    ['entry.1330226996', String(email ?? '').trim()],
    ['entry.458425627', String(address ?? '').trim()],
    ['entry.565038039', 'I Agree']
  ];
}
