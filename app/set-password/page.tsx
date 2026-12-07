"use client";

import { RecoveryLayout } from "@/components/ui/recovery-layout";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import { setAccountPassword } from "./actions";
import { createClient } from "@/lib/supabase/client";

export default function SetPasswordPage() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const inviteInitializationStarted = useRef(false);

  useEffect(() => {
    if (inviteInitializationStarted.current) return;
    inviteInitializationStarted.current = true;
    // Standard ConfirmationURL invites return an implicit session in the hash.
    // The shared SSR browser client uses PKCE, so accept this invite explicitly
    // through setSession and let its cookie adapter persist the verified session.
    const params = new URLSearchParams(window.location.hash.slice(1));
    const isInvite = params.get("type") === "invite";
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    if (!isInvite && !params.has("error")) {
      setSessionReady(true); // Already verified by /auth/confirm or cookie session.
      return;
    }

    // Remove credentials from browser history before initializing the client.
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    if (params.has("error") || !accessToken || !refreshToken) {
      setError("This invitation is invalid or expired. Please request a new invitation.");
      return;
    }
    const client = createClient();
    void client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        if (error) setError("This invitation is invalid or expired. Please request a new invitation.");
        else setSessionReady(true);
      })
      .catch(() => setError("Unable to verify your invitation. Please try opening the link again."));
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !sessionReady) return;
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const result = await setAccountPassword(password);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.destination) router.replace(result.destination);

      router.refresh();
    } catch {
      setError(
        "Unable to reach the server. Please check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <RecoveryLayout>
      <Card>
        <CardContent className="p-5 sm:p-6">
          <h1 className="font-radio-canada text-2xl font-semibold text-[#203264]">Create your password</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Set a password of at least 8 characters to activate your UPC Connect account.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* PASSWORD */}
            <FormField label="Password" htmlFor="password" required>

              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                  disabled={loading}
                  minLength={8}
                  className="pr-12"
                />

                <Button
                  type="button"
                  onClick={() =>
                    setShowPassword((current) => !current)
                  }
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                  variant="ghost" size="icon" disabled={loading}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </Button>
              </div>
            </FormField>

            {/* CONFIRM PASSWORD */}
            <FormField label="Confirm Password" htmlFor="confirm-password" required>

              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  autoComplete="new-password"
                  required
                  disabled={loading}
                  minLength={8}
                  className="pr-12"
                />

                <Button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword((current) => !current)
                  }
                  aria-label={
                    showConfirmPassword
                      ? "Hide confirmed password"
                      : "Show confirmed password"
                  }
                  variant="ghost" size="icon" disabled={loading}
                  aria-pressed={showConfirmPassword}
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </Button>
              </div>
            </FormField>

            {/* ERROR */}
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* SUBMIT */}
            <Button type="submit" disabled={!sessionReady} loading={loading} pendingLabel="Creating password..." className="w-full">Create Password</Button>
          </form>
        </CardContent>
      </Card>
    </RecoveryLayout>
  );
}
