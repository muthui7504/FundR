export const passwordRequirements = [
  "At least 8 characters",
  "One uppercase letter",
  "One lowercase letter",
  "One number",
  "One special character",
] as const;

export function passwordChecks(password: string) {
  return {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
}

export function isStrongPassword(password: string) {
  return Object.values(passwordChecks(password)).every(Boolean);
}

export function passwordError(password: string) {
  const checks = passwordChecks(password);
  if (!checks.length) return "Password must be at least 8 characters.";
  if (!checks.uppercase) return "Password must include an uppercase letter.";
  if (!checks.lowercase) return "Password must include a lowercase letter.";
  if (!checks.number) return "Password must include a number.";
  if (!checks.special) return "Password must include a special character.";
  return "";
}
