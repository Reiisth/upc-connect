"use client";

import Link from "next/link";
import { RecoveryLayout } from "@/components/ui/recovery-layout";
import { Mail, ArrowLeft, CircleCheck } from "lucide-react";
import { useState } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (loading) return;

    setError("");
    setSuccess(false);

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setError("Email address is required.");
      return;
    }

    setLoading(true);

    try {
      const { data, error } =
        await supabase.auth.resetPasswordForEmail(
          normalizedEmail,
          {
            redirectTo: `${window.location.origin}/reset-password`,
          },
        );

      console.log("Password reset data:", data);
      console.log("Password reset error:", error);

      if (error) {
        console.error("Supabase password reset error:", {
          message: error.message,
          status: error.status,
          name: error.name,
          error,
        });

        setError(
          `Unable to send reset email: ${error.message}`,
        );

        return;
      }

      setSuccess(true);
    } catch (err) {
      console.error("Unexpected password reset error:", err);

      setError(
        "Unable to connect. Please check your internet connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <RecoveryLayout>
      <Card>
        <CardContent className="p-5 sm:p-6">
          <div>
            <h1 className="font-radio-canada text-2xl font-semibold text-[#203264]">
              Forgot your password?
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Enter your UPC Connect email address to request a reset link.
            </p>
          </div>

          {success ? (
            <div
              role="status"
              className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4"
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-green-800">
                <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Check your email
              </p>

              <p className="mt-2 text-sm leading-6 text-green-700">
                If an account exists for that email address, a password reset
                link has been sent.
              </p>
              <p className="mt-2 text-sm leading-6 text-green-700">
                Check your spam or junk folder if you don&apos;t see it in your
                inbox.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="mt-6 space-y-4"
              aria-busy={loading}
            >
              <FormField
                label="Email Address"
                htmlFor="email"
                required
                error={error || undefined}
              >
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError("");
                  }}
                  placeholder="Enter your email"
                  autoComplete="email"
                  required
                  disabled={loading}
                  aria-invalid={Boolean(error)}
                />
              </FormField>

              <Button
                type="submit"
                loading={loading}
                pendingLabel="Sending reset link..."
                className="h-11 w-full font-semibold"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                Send Reset Link
              </Button>
            </form>
          )}

          <div className="mt-6 border-t border-slate-200 pt-4 text-center">
            <Button asChild variant="link" className="h-auto p-0">
              <Link href="/login">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to sign in
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </RecoveryLayout>
  );
}
