import test from 'node:test';
import assert from 'node:assert/strict';
import { configureContact, CONTACT_FORM_ID } from '../src/contact.js';

test('contact opens the shared form with the project name only', () => {
  const link = { hidden: true };
  configureContact(link, CONTACT_FORM_ID);
  assert.equal(link.hidden, false);
  assert.equal(link.href, 'https://tally.so/r/laA4rk?project=killflash');
});

test('missing IDs, email addresses and URL overrides never create a contact link', () => {
  for (const id of [undefined, '', ' ', 'name@example.com', 'https://example.com', 'x?email=test', '../other']) {
    const link = { href: 'old', removeAttribute(key) { delete this[key]; } };
    configureContact(link, id);
    assert.equal(link.hidden, true);
    assert.equal(link.href, undefined);
  }
});
