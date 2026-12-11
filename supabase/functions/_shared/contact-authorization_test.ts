import { contactFieldsMatch } from './contact-authorization.ts';

Deno.test('outbound contact authorization requires a saved exact recipient', () => {
  const contacts = [
    { email: 'Customer@Example.com', phone: '+201012345678' },
  ];
  if (!contactFieldsMatch(contacts, { email: 'customer@example.com', phone: '01012345678' })) {
    throw new Error('an approved contact with equivalent phone formatting was rejected');
  }
  if (contactFieldsMatch(contacts, { email: 'other@example.com' })) {
    throw new Error('an unknown email was accepted');
  }
  if (contactFieldsMatch(contacts, { phone: '+201112345678' })) {
    throw new Error('an unknown phone was accepted');
  }
  if (contactFieldsMatch(contacts, {})) {
    throw new Error('an empty recipient was accepted');
  }
});