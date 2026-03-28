export function isAllowedEmployeeEmail(email: string): boolean {
  const domain = process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase();
  if (!domain) return false;
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith(domain);
}
