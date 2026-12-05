"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    if (res?.ok) {
      window.location.href = "/";
      return;
    }
    const body = await res?.json().catch(() => null);
    setError(body?.error ?? "Can't reach the server.");
    setBusy(false);
  }

  return (
    <main className="login">
      <form onSubmit={submit}>
        <img src="/icon.svg" alt="" width={56} height={56} />
        <h1>Photos</h1>
        {/* 16px text stops iOS Safari zooming in on focus. */}
        <Input
          type="password"
          placeholder="Password"
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-11 text-base"
        />
        <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={busy || !password}>
          {busy ? "Checking…" : "Open"}
        </Button>
        <p className="error">{error}</p>
      </form>
    </main>
  );
}
