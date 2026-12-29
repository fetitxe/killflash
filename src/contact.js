import { contactAddress } from './application/public.js';

// Only the public form ID belongs in the build. Never forward the current URL.
export const CONTACT_FORM_ID = 'laA4rk';

export function configureContact(link, formId) {
  const address = contactAddress(formId);
  if (address) link.href = address;
  else link.removeAttribute('href');
  link.hidden = !address;
}
