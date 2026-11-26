export function isStrongPassword(password: string) {
  if (password.length < 8) return false;
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password)) return false;
  if (!/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) return false;
  return true;
}

export const strongPasswordMessage =
  "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.";
