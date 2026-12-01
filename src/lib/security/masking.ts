/**
 * Field-level PII Masking & DPDP Privacy Utilities
 */

export function maskAadhaar(aadhaar?: string | null): string {
  if (!aadhaar) return 'Not Provided';
  const digits = aadhaar.replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX-XXXX-XXXX';
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function maskPhone(phone?: string | null): string {
  if (!phone) return 'Not Provided';
  const clean = phone.trim();
  if (clean.length <= 4) return 'XXXXXX';
  const last4 = clean.slice(-4);
  const prefix = clean.startsWith('+91') ? '+91 ' : '';
  return `${prefix}XXXXXX${last4}`;
}

export function maskEmail(email?: string | null): string {
  if (!email || !email.includes('@')) return 'Not Provided';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `*@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(local.length - 2, 5))}${local.slice(-1)}@${domain}`;
}

export function generateMockTotpSecret(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let secret = '';
  for (let i = 0; i < 16; i++) {
    secret += chars[Math.floor(Math.random() * chars.length)];
  }
  return secret;
}

export function verifyMockTotpCode(code: string): boolean {
  const clean = code.replace(/\s/g, '');
  // Sandbox mode accepts 6-digit demo code '123456' or any valid 6-digit numeric code in dev mock mode
  return clean === '123456' || (process.env.TWO_FACTOR_MODE !== 'STRICT' && /^\d{6}$/.test(clean));
}
