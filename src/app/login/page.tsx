"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { booklyApi } from "@/lib/bookly-api";
import { useBookly } from "@/lib/bookly-context";

export default function LoginPage() {
  const router = useRouter();
  const { refreshData } = useBookly();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);

    try {
      if (mode === "signup") {
        const result = await booklyApi<{ confirmationRequired: boolean }>(
          "/api/auth/signup",
          {
            method: "POST",
            body: JSON.stringify({ displayName, email, password }),
          },
        );
        if (result.confirmationRequired) {
          setMessage(
            "Account created. Check your email to confirm your address, then return here to sign in.",
          );
          return;
        }
      } else {
        await booklyApi<{ success: true }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
      }

      await refreshData();
      router.replace(getReturnPath());
      router.refresh();
    } catch (submitError) {
      console.error("Bookly authentication form failed.", submitError);
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not complete authentication. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-wrap auth-page">
      <header className="page-topline">
        <div>
          <span className="eyebrow"><Icon name="user" /> YOUR BOOKLY ACCOUNT</span>
          <h1>{mode === "login" ? "Welcome back." : "Make a little room."}</h1>
          <p>Keep your saved books and reader notes together wherever you sign in.</p>
        </div>
        <Link className="back-link" href="/">← Discover</Link>
      </header>

      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h2>{mode === "login" ? "Sign in to Bookly" : "Create your account"}</h2>
        <p>Your password is sent directly to Supabase Auth and is never stored by Bookly.</p>

        {mode === "signup" && (
          <>
            <label className="field-label" htmlFor="display-name">Name</label>
            <input
              id="display-name"
              className="form-control"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={80}
              autoComplete="name"
              required
            />
          </>
        )}

        <label className="field-label" htmlFor="email">Email</label>
        <input
          id="email"
          className="form-control"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={254}
          autoComplete="email"
          required
        />

        <label className="field-label" htmlFor="password">Password</label>
        <input
          id="password"
          className="form-control"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={mode === "signup" ? 8 : undefined}
          maxLength={256}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
        />

        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="auth-message" role="status">{message}</p>}

        <button type="submit" className="button button-primary auth-submit" disabled={busy}>
          {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
          {!busy && <Icon name="arrow" />}
        </button>
        <p className="auth-switch">
          {mode === "login" ? "New to Bookly? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => {
              setMode((current) => (current === "login" ? "signup" : "login"));
              setError("");
              setMessage("");
            }}
          >
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </form>
    </div>
  );
}

function getReturnPath() {
  const requested = new URLSearchParams(window.location.search).get("next");
  return requested?.startsWith("/") && !requested.startsWith("//")
    ? requested
    : "/";
}
