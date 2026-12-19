"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound } from "lucide-react";

export default function ResetPage() {
  const [token, setToken] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get("token") ?? ""); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (a.length < 8) return setErr("Use at least 8 characters.");
    if (a !== b) return setErr("The two passwords are different.");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password: a }) });
      const j = await res.json();
      if (res.ok) setDone(true); else setErr(j.error ?? "Could not change the password.");
    } catch { setErr("Unable to reach server. Please try again."); }
    setBusy(false);
  };

  const input = "w-full rounded-xl border border-navy-100 px-3 py-3 text-[15px] text-navy-900 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-950 via-navy-800 to-brand-700 p-5">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        {done ? (
          <div className="text-center">
            <CheckCircle2 className="mx-auto mb-3 text-emerald-600" size={40} />
            <h1 className="text-xl font-bold text-navy-900">Password changed</h1>
            <p className="mt-1 text-sm text-slate-600">Sign in with your email and the new password.</p>
            <a href="/dashboard" className="mt-5 block rounded-xl bg-brand-600 py-3 text-center font-bold text-white hover:bg-brand-700">Go to sign in</a>
          </div>
        ) : (
          <form onSubmit={save} noValidate>
            <KeyRound className="mb-2 text-brand-600" />
            <h1 className="text-xl font-bold text-navy-900">Set a new password</h1>
            <p className="mb-5 mt-1 text-sm text-slate-600">Super Admin account · at least 8 characters.</p>
            {!token && <p className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-[13px] text-rose-700">This link is incomplete. Open the link from the email again.</p>}
            <label className="mb-1 block text-xs font-semibold text-navy-700/80" htmlFor="np1">New password</label>
            <input id="np1" type="password" autoComplete="new-password" value={a} onChange={(e) => { setA(e.target.value); setErr(""); }} className={`${input} mb-3`} />
            <label className="mb-1 block text-xs font-semibold text-navy-700/80" htmlFor="np2">Type it again</label>
            <input id="np2" type="password" autoComplete="new-password" value={b} onChange={(e) => { setB(e.target.value); setErr(""); }} className={`${input} mb-3`} />
            {err && <p className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">{err}</p>}
            <button type="submit" disabled={busy || !token} className="w-full rounded-xl bg-brand-600 py-3 font-bold text-white hover:bg-brand-700 disabled:opacity-60">{busy ? "Saving…" : "Save new password"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
