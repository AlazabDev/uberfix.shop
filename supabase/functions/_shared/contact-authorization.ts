import { normalizeContactEmail, normalizePhone, phoneSearchVariants, phonesMatch } from './phone.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ContactFields {
  email?: unknown;
  phone?: unknown;
  whatsapp?: unknown;
  client_email?: unknown;
  client_phone?: unknown;
}

export function contactFieldsMatch(contacts: ContactFields[], candidate: ContactFields): boolean {
  const email = normalizeContactEmail(candidate.email);
  const phone = normalizePhone(candidate.phone);
  if (!email && !phone) return false;
  if (email && !contacts.some((contact) => normalizeContactEmail(contact.email) === email)) return false;
  if (phone && !contacts.some((contact) => phonesMatch(contact.phone, phone))) return false;
  return true;
}

export async function hasKnownPhoneContact(db: any, rawPhone: unknown): Promise<boolean> {
  const variants = phoneSearchVariants(rawPhone);
  if (!variants.length) return false;

  const results = await Promise.all([
    db.from('customers').select('phone, whatsapp').in('phone', variants).limit(50),
    db.from('customers').select('phone, whatsapp').in('whatsapp', variants).limit(50),
    db.from('profiles').select('phone').in('phone', variants).limit(50),
    db.from('service_providers').select('phone').in('phone', variants).limit(50),
    db.from('maintenance_requests').select('client_phone').in('client_phone', variants).limit(50),
  ]);
  if (results.some((result: { error: unknown }) => result.error)) return false;

  return results.some((result: { data?: ContactFields[] | null }) =>
    (result.data ?? []).some((contact) =>
      phonesMatch(contact.phone, rawPhone) || phonesMatch(contact.whatsapp, rawPhone) || phonesMatch(contact.client_phone, rawPhone)
    )
  );
}

export async function hasKnownEmailContact(db: any, rawEmail: unknown): Promise<boolean> {
  const email = normalizeContactEmail(rawEmail);
  if (!email) return false;
  const exactPattern = email.replace(/[\\%_]/g, '\\$&');

  const results = await Promise.all([
    db.from('profiles').select('email').ilike('email', exactPattern).limit(1),
    db.from('user_emails').select('email').ilike('email', exactPattern).eq('is_verified', true).limit(1),
    db.from('customers').select('email').ilike('email', exactPattern).limit(1),
    db.from('service_providers').select('email').ilike('email', exactPattern).limit(1),
    db.from('maintenance_requests').select('client_email').ilike('client_email', exactPattern).limit(1),
    db.from('consultation_bookings').select('email').ilike('email', exactPattern).limit(1),
  ]);
  if (results.some((result: { error: unknown }) => result.error)) return false;

  return results.some((result: { data?: ContactFields[] | null }) =>
    (result.data ?? []).some((contact) =>
      normalizeContactEmail(contact.email) === email || normalizeContactEmail(contact.client_email) === email
    )
  );
}

export async function getKnownRecipientContacts(
  db: any,
  recipientId: unknown,
  requestId?: unknown,
): Promise<ContactFields[]> {
  const recipient = typeof recipientId === 'string' && UUID_RE.test(recipientId) ? recipientId : '';
  if (!recipient) return [];

  const [profiles, customers, providers, userEmails] = await Promise.all([
    db.from('profiles').select('email, phone').or(`id.eq.${recipient},auth_user_id.eq.${recipient}`),
    db.from('customers').select('email, phone, whatsapp').or(`id.eq.${recipient},auth_user_id.eq.${recipient}`),
    db.from('service_providers').select('email, phone').or(`id.eq.${recipient},auth_user_id.eq.${recipient}`),
    db.from('user_emails').select('email').eq('user_id', recipient).eq('is_verified', true),
  ]);
  if ([profiles, customers, providers, userEmails].some((result: { error: unknown }) => result.error)) return [];

  const contacts: ContactFields[] = [
    ...(profiles.data ?? []),
    ...(customers.data ?? []),
    ...(providers.data ?? []),
    ...(userEmails.data ?? []),
  ];

  if (typeof requestId === 'string' && UUID_RE.test(requestId)) {
    const { data: request, error } = await db
      .from('maintenance_requests')
      .select('customer_id, created_by, client_email, client_phone')
      .eq('id', requestId)
      .maybeSingle();
    if (!error && request && [request.customer_id, request.created_by].includes(recipient)) {
      contacts.push({ email: request.client_email, phone: request.client_phone });
    }
  }

  return contacts;
}