"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeLogo } from "@/components/ui/theme-logo";
import { Loader } from "@/components/ui/loader";
import { cn } from "@/lib/utils";
import { signUp } from "../../login/actions";

export default function SignUpPage() {
  const [error, setError] = useState<string | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [isConsentHighlighted, setIsConsentHighlighted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const consentContainerRef = useRef<HTMLDivElement | null>(null);
  const consentHighlightTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (consentHighlightTimeoutRef.current !== null) {
        window.clearTimeout(consentHighlightTimeoutRef.current);
      }
    };
  }, []);

  const showConsentRequiredFeedback = () => {
    setConsentError(
      "Check the Privacy Policy and Terms box before creating an account.",
    );
    setIsConsentHighlighted(true);

    if (consentHighlightTimeoutRef.current !== null) {
      window.clearTimeout(consentHighlightTimeoutRef.current);
    }

    consentHighlightTimeoutRef.current = window.setTimeout(() => {
      setIsConsentHighlighted(false);
      consentHighlightTimeoutRef.current = null;
    }, 1800);

    consentContainerRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    consentContainerRef.current?.focus();
  };

  const handleGoogleLogin = async () => {
    if (!hasAcceptedTerms) {
      showConsentRequiredFeedback();
      return;
    }

    setConsentError(null);
    setIsConsentHighlighted(false);
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  };

  const handleSubmit = async (formData: FormData) => {
    setError(null);
    setSuccess(null);

    const password = formData.get("password") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (!/(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}/.test(password)) {
      setError(
        "Password must be at least 8 characters and include at least one number and one special symbol",
      );
      return;
    }

    if (!hasAcceptedTerms) {
      showConsentRequiredFeedback();
      return;
    }

    setConsentError(null);
    setIsConsentHighlighted(false);
    setIsLoading(true);
    const result = await signUp(formData);
    if (result?.error) {
      setError(result.error);
    } else if (result?.success) {
      setSuccess(result.success);
    }
    setIsLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="lg:hidden">
          <ThemeLogo width={150} height={60} />
        </div>
        <div className="space-y-2">
          <h2 className="text-3xl font-semibold tracking-tight">
            Create your account
          </h2>
        </div>
      </div>

      {success ? (
        <div className="flex flex-col items-center justify-center space-y-4 rounded-2xl border border-border/60 bg-muted/30 px-6 py-10 text-center">
          <CheckCircle className="h-12 w-12 text-green-500" />
          <p className="text-sm text-muted-foreground">{success}</p>
          <Link href="/login">
            <Button variant="outline">Back to Sign In</Button>
          </Link>
        </div>
      ) : (
        <>
          <form action={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@example.com"
                required
                disabled={isLoading}
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  required
                  minLength={8}
                  disabled={isLoading}
                  autoComplete="new-password"
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute inset-y-0 right-0 z-10 flex w-11 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none disabled:cursor-not-allowed"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={isLoading}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Must be at least 8 characters and include at least one number
                and one special symbol
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm password</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="••••••••"
                  required
                  minLength={8}
                  disabled={isLoading}
                  autoComplete="new-password"
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((current) => !current)}
                  className="absolute inset-y-0 right-0 z-10 flex w-11 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none disabled:cursor-not-allowed"
                  aria-label={
                    showConfirmPassword
                      ? "Hide password confirmation"
                      : "Show password confirmation"
                  }
                  disabled={isLoading}
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <div
                ref={consentContainerRef}
                tabIndex={-1}
                className={cn(
                  "flex items-start space-x-3 rounded-lg border border-border/60 p-3 transition-all focus-visible:outline-none",
                  isConsentHighlighted &&
                    "border-red-500/80 bg-red-500/5 ring-2 ring-red-500/20",
                )}
              >
                <Checkbox
                  id="signup-legal-consent"
                  checked={hasAcceptedTerms}
                  onCheckedChange={(checked) => {
                    const isChecked = checked === true;
                    setHasAcceptedTerms(isChecked);
                    if (isChecked) {
                      setConsentError(null);
                      setIsConsentHighlighted(false);
                    }
                  }}
                  disabled={isLoading}
                />
                <label
                  htmlFor="signup-legal-consent"
                  className="cursor-pointer text-sm leading-5 text-muted-foreground"
                >
                  I agree to the{" "}
                  <a
                    href="https://www.commeta.app/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    Privacy Policy
                  </a>{" "}
                  and{" "}
                  <a
                    href="https://www.commeta.app/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    Terms
                  </a>{" "}
                  for creating a Commeta account.
                </label>
              </div>
              {consentError && (
                <p className="text-sm text-red-500">{consentError}</p>
              )}
            </div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <Button
              type="submit"
              className={cn(
                "w-full",
                !hasAcceptedTerms && "opacity-50 hover:bg-primary",
              )}
              size="lg"
              disabled={isLoading}
              aria-disabled={!hasAcceptedTerms}
              onClick={(event) => {
                if (!hasAcceptedTerms) {
                  event.preventDefault();
                  showConsentRequiredFeedback();
                }
              }}
            >
              {isLoading ? (
                <>
                  <Loader className="mr-2 h-4 w-4" />
                  Creating account...
                </>
              ) : (
                "Sign up"
              )}
            </Button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">
                Or continue with
              </span>
            </div>
          </div>

          <Button
            onClick={handleGoogleLogin}
            variant="outline"
            className={cn(
              "w-full",
              !hasAcceptedTerms && "opacity-50 hover:bg-background",
            )}
            size="lg"
            disabled={isLoading}
            aria-disabled={!hasAcceptedTerms}
          >
            <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-primary hover:underline"
            >
              Sign in
            </Link>
          </p>

          <p className="text-center text-xs leading-5 text-muted-foreground">
            By creating an account, you agree to our{" "}
            <a
              href="https://www.commeta.app/privacy"
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline"
            >
              Privacy Policy
            </a>{" "}
            and{" "}
            <a
              href="https://www.commeta.app/terms"
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline"
            >
              Terms
            </a>
            .
          </p>
        </>
      )}
    </div>
  );
}
