"use client";

/* eslint-disable @next/next/no-img-element */

import type { CSSProperties, FormEvent } from "react";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Loader2,
  LogIn,
} from "lucide-react";
import { login } from "@/app/actions/auth";
import type { SiteSettings } from "@/lib/types";

interface LoginPageClientProps {
  settings: SiteSettings;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map(part => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function LoginPageClient({ settings }: LoginPageClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const companyName = settings.company_name || "Solution Provider";
  const logoUrl = settings.brand_logo_url || "/image/FLAT_LOGO.png";
  const initials = useMemo(() => getInitials(companyName), [companyName]);
  const brandStyle = {
    "--login-primary": settings.primary_color || "#046288",
    "--login-secondary": settings.secondary_color || "#034e6d",
  } as CSSProperties;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await login(formData);
      if (!result.success) {
        setError(result.error);
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    });
  }

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-10 text-slate-950 sm:px-8"
      style={brandStyle}
    >
      <main className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-200">
            {!logoFailed && logoUrl ? (
              <img
                src={logoUrl}
                alt={`${companyName} logo`}
                className="max-h-full max-w-full object-contain"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <span className="text-2xl font-black text-[var(--login-primary)]">
                {initials}
              </span>
            )}
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-slate-950">
            {companyName}
          </h1>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/70 sm:p-8">
          <div className="mb-7">
            <h2 className="text-2xl font-black tracking-tight text-slate-950">
              Sign in
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-bold text-slate-700"
              >
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                autoFocus
                required
                placeholder="name@company.com"
                className="login-input"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-bold text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  className="login-input pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(value => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-700"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  name="remember"
                  className="h-4 w-4 rounded border-slate-300 text-[var(--login-primary)] accent-[var(--login-primary)] focus:ring-[var(--login-primary)]"
                />
                <span className="text-sm font-medium text-slate-600">
                  Remember me
                </span>
              </label>
              <button
                type="button"
                className="text-sm font-bold text-[var(--login-primary)] transition-colors hover:text-[var(--login-secondary)]"
              >
                Forgot password?
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isPending}
              id="login-submit-btn"
              className="login-btn"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Sign in
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      <style>{`
        .login-input {
          display: block;
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          padding: 0.6875rem 0.875rem;
          font-size: 0.875rem;
          font-weight: 500;
          color: #0f172a;
          outline: none;
          transition: border-color 0.15s, box-shadow 0.15s, background 0.15s;
        }
        .login-input::placeholder { color: #94a3b8; }
        .login-input:focus {
          border-color: var(--login-primary);
          background: #ffffff;
          box-shadow: 0 0 0 3px color-mix(in srgb, var(--login-primary) 14%, transparent);
        }
        .login-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          width: 100%;
          border-radius: 0.5rem;
          background: var(--login-primary);
          color: white;
          font-weight: 800;
          font-size: 0.9rem;
          padding: 0.8125rem 1rem;
          border: none;
          cursor: pointer;
          transition: background 0.2s, transform 0.1s, box-shadow 0.2s;
          box-shadow: 0 10px 22px color-mix(in srgb, var(--login-primary) 25%, transparent);
        }
        .login-btn:hover:not(:disabled) {
          background: var(--login-secondary);
          transform: translateY(-1px);
        }
        .login-btn:active:not(:disabled) { transform: translateY(0); }
        .login-btn:disabled { opacity: 0.65; cursor: not-allowed; }
      `}</style>
    </div>
  );
}
