function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export async function sendEmailVerificationCode(email: string, name: string, code: string) {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const from = process.env.SMTP_FROM?.trim();

  if (!apiKey || !from)
    throw new Error("Email delivery is not configured. Set BREVO_API_KEY and SMTP_FROM.");

  const safeName = escapeHtml(name);
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: { email: from, name: "FundR" },
      to: [{ email, name }],
      subject: "Your FundR verification code",
      textContent: `Hello ${name},\n\nYour FundR verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
      htmlContent: `<p>Hello ${safeName},</p><p>Your FundR verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 10 minutes. If you did not request this, you can ignore this email.</p>`,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok)
    throw new Error(`Brevo email API request failed with status ${response.status}.`);
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  code: string,
  resetLink: string,
) {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const from = process.env.SMTP_FROM?.trim();

  if (!apiKey || !from)
    throw new Error("Email delivery is not configured. Set BREVO_API_KEY and SMTP_FROM.");

  const safeName = escapeHtml(name);
  const safeResetLink = escapeHtml(resetLink);
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: { email: from, name: "FundR" },
      to: [{ email, name }],
      subject: "Reset your FundR password",
      textContent: `Hello ${name},\n\nUse this secure link to reset your FundR password:\n${resetLink}\n\nOr enter this six-digit code on the reset page: ${code}\n\nThe link and code expire in 15 minutes. If you did not request a password reset, you can ignore this email.`,
      htmlContent: `<p>Hello ${safeName},</p><p>Use this secure link to reset your FundR password:</p><p><a href="${safeResetLink}">Reset your password</a></p><p>Or enter this six-digit code on the reset page:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${code}</p><p>The link and code expire in 15 minutes. If you did not request a password reset, you can ignore this email.</p>`,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok)
    throw new Error(`Brevo email API request failed with status ${response.status}.`);
}
