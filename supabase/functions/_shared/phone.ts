/**
 * normalizePhone — توحيد رقم الهاتف إلى E.164 على الخادم.
 * الواجهة ترسل E.164 جاهزاً (+2010...). كإجراء دفاعي نقبل أيضاً الصيغ المحلية
 * ونحوّلها وفق الدولة الافتراضية (مصر) إن لم يُرسل مفتاح دولة.
 */
const DEFAULT_DIAL = "20";
const DEFAULT_TRUNK = "0";

export function normalizePhone(raw: unknown, defaultDial = DEFAULT_DIAL, trunk = DEFAULT_TRUNK): string | null {
  let t = String(raw ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d+]/g, "");
  if (!t) return null;
  if (t.startsWith("00")) t = "+" + t.slice(2);
  if (!t.startsWith("+")) {
    if (trunk && t.startsWith(trunk)) t = t.slice(trunk.length);
    t = t.startsWith(defaultDial) && t.length > 10 ? "+" + t : "+" + defaultDial + t;
  }
  return /^\+[1-9]\d{7,14}$/.test(t) ? t : null;
}

/** Compare two phone values only after both normalize to valid E.164 numbers. */
export function phonesMatch(candidate: unknown, approved: unknown): boolean {
  const candidatePhone = normalizePhone(candidate);
  const approvedPhone = normalizePhone(approved);
  return candidatePhone !== null && approvedPhone !== null && candidatePhone === approvedPhone;
}

/** Values used to find stored phones in common Egyptian local and E.164 formats. */
export function phoneSearchVariants(raw: unknown): string[] {
  const phone = normalizePhone(raw);
  if (!phone) return [];
  const digits = phone.slice(1);
  const variants = [phone, digits];
  if (digits.startsWith('20') && digits.length === 12) {
    variants.push(`0${digits.slice(2)}`, digits.slice(2));
  }
  return [...new Set(variants)];
}

/** Normalize an email address for exact contact matching. */
export function normalizeContactEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return null;
  return email;
}
