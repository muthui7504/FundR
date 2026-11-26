import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/layout/AuthLayout";
import { Field, inputCls } from "@/components/kit";
import { api } from "@/services/api";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Forgot password — FundR" },
      { name: "description", content: "Reset your FundR password." },
      { property: "og:title", content: "Forgot password — FundR" },
      { property: "og:description", content: "Request a password reset link." },
    ],
  }),
  component: Forgot,
});

function Forgot() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErr("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErr("Enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      await api.auth.forgotPassword(email.trim());
      setSent(true);
    } catch (cause) {
      setErr(
        cause instanceof Error ? cause.message : "Unable to request a reset email. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a secure reset link and a six-digit code."
    >
      {sent ? (
        <div className="rounded-2xl border bg-card p-6 text-center">
          <MailCheck className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-3 font-semibold">Check your inbox</p>
          <p className="mt-1 text-sm text-muted-foreground">
            If an account exists for <span className="font-medium text-foreground">{email}</span>,
            we emailed a reset link and six-digit code. Requests are limited to one every minute.
            Check your spam folder if it does not arrive.
          </p>
          <Button asChild className="mt-5 h-11 w-full rounded-xl">
            <Link to="/reset-password">Continue to reset password</Link>
          </Button>
          <button
            type="button"
            className="mt-4 text-sm text-primary hover:underline"
            onClick={() => setSent(false)}
          >
            Send another email
          </button>
        </div>
      ) : (
        <form className="space-y-4" noValidate onSubmit={submit}>
          <Field label="Email" htmlFor="e" error={err}>
            <input
              id="e"
              type="email"
              autoComplete="email"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!err}
            />
          </Field>
          <Button type="submit" disabled={busy} className="h-11 w-full rounded-xl">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? "Sending reset email..." : "Send reset email"}
          </Button>
          <p className="text-center text-sm">
            <Link
              to="/login"
              search={{ campaignCode: undefined, invite: undefined }}
              className="text-primary"
            >
              Back to login
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
