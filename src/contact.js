// Only the public form ID belongs in the build. Never forward the current URL.
export const CONTACT_FORM_ID = 'laA4rk';

export function configureContact(link, formId) {
  const valid = typeof formId === 'string' && /^[a-zA-Z0-9_-]+$/.test(formId);
  if (valid) link.href = `https://tally.so/r/${formId}?project=killflash`;
  else link.removeAttribute('href');
  link.hidden = !valid;
}
