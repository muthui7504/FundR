import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Field, inputCls } from "@/components/kit";
import { api } from "@/services/api";
import { isStrongPassword, passwordError, passwordRequirements } from "@/utils/password";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — FundR" },
      { name: "description", content: "Choose a new password for your account." },
      { property: "og:title", content: "Set a new password — FundR" },
      { property: "og:description", content: "Choose a new FundR password." },
    ],
  }),
  component: Reset,
});

function Reset() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [credentialStep, setCredentialStep] = useState(true);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [er, setEr] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const resetToken = new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (resetToken) {
      setToken(resetToken);
      setCredentialStep(false);
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, []);

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    const errors: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      errors.email = "Enter the email address that received the reset code.";
    if (!/^\d{6}$/.test(code.trim()))
      errors.code = "Enter the six-digit code from your reset email.";
    setEr(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    try {
      await api.auth.verifyPasswordReset({ email: email.trim(), code: code.trim() });
      setCredentialStep(false);
      setNotice("Code accepted. Choose a new password to complete the reset.");
      setEr({});
    } catch (cause) {
      setEr({
        code: cause instanceof Error ? cause.message : "Unable to verify this code. Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!isStrongPassword(pw)) errors.pw = passwordError(pw);
    if (pw !== pw2) errors.pw2 = "Passwords do not match.";
    setEr(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    setNotice("");
    try {
      await api.auth.resetPassword({
        ...(token ? { token } : { email: email.trim(), code: code.trim() }),
        password: pw,
      });
      setDone(true);
    } catch (cause) {
      setEr({
        pw: cause instanceof Error ? cause.message : "Unable to update your password. Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <AuthLayout title="Password updated" subtitle="You can now log in with your new password.">
        <div className="rounded-2xl border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-primary" />
          <Button asChild className="mt-4">
            <Link to="/login" search={{ campaignCode: undefined, invite: undefined }}>
              Go to login
            </Link>
          </Button>
        </div>
      </AuthLayout>
    );

  if (credentialStep)
    return (
      <AuthLayout
        title="Enter your reset code"
        subtitle="Use the six-digit code sent to your email instead of the reset link."
      >
        <form className="space-y-4" noValidate onSubmit={verifyCode}>
          <Field label="Email" htmlFor="reset-email" error={er.email}>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              className={inputCls}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={!!er.email}
            />
          </Field>
          <Field label="Six-digit code" htmlFor="reset-code" error={er.code}>
            <input
              id="reset-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className={inputCls + " font-mono tracking-[0.3em]"}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              aria-invalid={!!er.code}
            />
          </Field>
          <Button type="submit" disabled={busy} className="h-11 w-full rounded-xl">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Checking code..." : "Verify code"}
          </Button>
          <p className="text-center text-sm">
            <Link to="/forgot-password" className="text-primary">
              Request another reset email
            </Link>
          </p>
        </form>
      </AuthLayout>
    );

  return (
    <AuthLayout title="Set a new password" subtitle="Choose a strong password for your account.">
      <form className="space-y-4" noValidate onSubmit={updatePassword}>
        {notice && (
          <p
            role="status"
            className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-muted-foreground"
          >
            <MailCheck className="mr-2 inline h-4 w-4 text-primary" />
            {notice}
          </p>
        )}
        <Field label="New password" htmlFor="a" error={er.pw}>
          <input
            id="a"
            type="password"
            autoComplete="new-password"
            className={inputCls}
            value={pw}
            onChange={(event) => setPw(event.target.value)}
            aria-invalid={!!er.pw}
          />
          <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
            {passwordRequirements.map((requirement) => (
              <li key={requirement}>{requirement}</li>
            ))}
          </ul>
        </Field>
        <Field label="Confirm password" htmlFor="b" error={er.pw2}>
          <input
            id="b"
            type="password"
            autoComplete="new-password"
            className={inputCls}
            value={pw2}
            onChange={(event) => setPw2(event.target.value)}
            aria-invalid={!!er.pw2}
          />
        </Field>
        <Button
          type="submit"
          disabled={busy || !isStrongPassword(pw) || pw !== pw2}
          className="h-11 w-full rounded-xl"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {busy ? "Updating password..." : "Update password"}
        </Button>
        <p className="text-center text-sm">
          <Link to="/forgot-password" className="text-primary">
            Request a new reset email
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
