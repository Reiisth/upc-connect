"use client";

import { RecoveryLayout } from "@/components/ui/recovery-layout";
import { Card, CardContent } from "@/components/ui/card";
import { Eye, EyeOff, LogIn } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";


export default function LoginPage() {
  useEffect(() => {
    function resetLoginForm() {
      setEmail("");
      setPassword("");
      setShowPassword(false);

      setEmailError("");
      setPasswordError("");
      setGeneralError("");

      setLoading(false);
    }

    resetLoginForm();

    window.addEventListener("pageshow", resetLoginForm);

    return () => {
      window.removeEventListener("pageshow", resetLoginForm);
    };
  }, []);
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [generalError, setGeneralError] = useState("");

  const [loading, setLoading] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (emailError) emailInput.current?.focus();
    else if (passwordError) passwordInput.current?.focus();
    else if (generalError) errorSummary.current?.focus();
  }, [emailError, passwordError, generalError]);

  async function handleLogin(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setEmailError("");
    setPasswordError("");
    setGeneralError("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setEmailError("Email address is required.");
      return;
    }

    if (!password) {
      setPasswordError("Password is required.");
      return;
    }

    setLoading(true);

    try {
      const { error } =
        await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

      if (error) {
        if (
          error.message
            .toLowerCase()
            .includes("invalid login credentials")
        ) {
          setGeneralError(
            "The email or password you entered is incorrect.",
          );
        } else if (
          error.message
            .toLowerCase()
            .includes("email not confirmed")
        ) {
          setEmailError(
            "This email address has not been confirmed yet.",
          );
        } else {
          setGeneralError(
            "Unable to sign in. Please try again.",
          );
        }

        setLoading(false);
        return;
      }

      // Auth cookies changed outside a Server Action. Start a new document so
      // no prior account's in-memory Router Cache survives this sign-in.
      window.location.replace("/portal");
    } catch {
      setGeneralError(
        "Unable to connect. Please check your internet connection and try again.",
      );

      setLoading(false);
    }
  }

  return (
    <RecoveryLayout>
      <Card>
        <CardContent className="p-5 sm:p-6">
          <h1 className="font-radio-canada text-2xl font-semibold text-[#203264]">Sign in to UPC Connect</h1>

          <form
            onSubmit={handleLogin}
            className="mt-6 space-y-4"
          >
            {/* EMAIL */}
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-[#203264]"
              >
                Email Address
              </label>

              <Input
                id="email"
                ref={emailInput}
                aria-describedby={emailError ? "login-email-error" : undefined}
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);

                  if (emailError) {
                    setEmailError("");
                  }

                  if (generalError) {
                    setGeneralError("");
                  }
                }}
                autoComplete="email"
                placeholder="Enter your email"
                disabled={loading}
                aria-invalid={Boolean(emailError) || undefined}
              />

              {emailError && (
                <p id="login-email-error" role="alert" className="mt-2 text-sm font-medium text-red-700">
                  {emailError}
                </p>
              )}
            </div>

            {/* PASSWORD */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="text-sm font-medium text-[#203264]"
                >
                  Password
                </label>

                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-[#365FA6] transition hover:text-[#203264]"
                >
                  Forgot password?
                </Link>
              </div>

              <div className="relative">
                <Input
                  id="password"
                  ref={passwordInput}
                  aria-describedby={passwordError ? "login-password-error" : undefined}
                  type={
                    showPassword
                      ? "text"
                      : "password"
                  }
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);

                    if (passwordError) {
                      setPasswordError("");
                    }

                    if (generalError) {
                      setGeneralError("");
                    }
                  }}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  disabled={loading}
                  aria-invalid={Boolean(passwordError) || undefined}
                  className="pr-12"
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword(
                      (current) => !current,
                    )
                  }
                  disabled={loading}
                  aria-label={
                    showPassword
                      ? "Hide password"
                      : "Show password"
                  }
                  aria-pressed={showPassword}
                  className="absolute right-0.5 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-600 transition hover:text-[#203264] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#365FA6]"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>

              {passwordError && (
                <p id="login-password-error" role="alert" className="mt-2 text-sm font-medium text-red-700">
                  {passwordError}
                </p>
              )}
            </div>

            {/* LOGIN ERROR */}
            {generalError && (
              <div ref={errorSummary} tabIndex={-1} role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {generalError}
              </div>
            )}

            <Button
              type="submit"
              loading={loading} disabled={loading}
              className="h-11 w-full px-4 py-3 font-semibold"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Sign In
                </>
              )}
            </Button>
          </form>

          <p className="mt-6 border-t border-slate-200 pt-4 text-sm text-slate-600">
            Need an account? Contact your church administrator.
            <Link href="/privacy" className="mt-2 block w-fit font-medium text-[#365FA6] underline underline-offset-4">Privacy Policy</Link>
          </p>
        </CardContent>
      </Card>
    </RecoveryLayout>
  );
}
