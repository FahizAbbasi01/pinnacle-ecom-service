"use client";

import { useState } from "react";
import { ArrowLeft, Eye, EyeOff, Lock, LogIn, Mail, User } from "lucide-react";
import { useRole } from "./role-context";
import { DEMO_PASSWORD } from "@/lib/access";

export function LoginPage() {
  const { login, remoteMode, emptyStart } = useRole();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);
  const [fEmail, setFEmail] = useState("");
  const [fMsg, setFMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const sendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fEmail.includes("@")) return setFMsg({ ok: false, text: "Enter the Super Admin email." });
    setBusy(true);
    try {
      const res = await fetch("/api/auth/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fEmail }) });
      const j = await res.json();
      setFMsg(res.ok ? { ok: true, text: j.message } : { ok: false, text: j.error ?? "Could not send the email." });
    } catch { setFMsg({ ok: false, text: "Unable to reach server. Please try again." }); }
    setBusy(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId.trim() || !password) return setError("Enter your email or User ID, and password.");
    setBusy(true);
    const err = await login(userId, password);
    setBusy(false);
    setError(err ?? "");
  };

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-navy-950 via-navy-800 to-brand-700 lg:flex-row">
      {/* Brand side */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-6 pb-4 pt-10 lg:p-12">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full border-[40px] border-white/5" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-80 w-80 rounded-full border-[30px] border-brand-300/10" />
        <div className="relative text-center lg:text-left">
          <div className="mx-auto mb-5 w-fit rounded-3xl bg-white p-5 shadow-2xl lg:mx-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-full.svg" alt="Pinnacle Ecom Service – Business Development and Consultation" className="h-32 w-auto sm:h-40" />
          </div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Office Portal</h1>
          <p className="mt-1 text-sm text-white/70 sm:text-base">CRM &amp; HRM for Pinnacle Ecom Service</p>
        </div>
      </div>

      {/* Form side */}
      <div className="flex flex-1 items-start justify-center px-5 pb-10 lg:items-center lg:bg-white/5 lg:p-12">
        {forgot ? (
        <form onSubmit={sendReset} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl sm:p-8" noValidate>
          <button type="button" onClick={() => { setForgot(false); setFMsg(null); }} className="mb-3 flex items-center gap-1 text-xs font-semibold text-brand-700"><ArrowLeft size={14} /> Back to sign in</button>
          <h2 className="text-xl font-bold text-navy-900">Super Admin password reset</h2>
          <p className="mb-5 mt-1 text-sm text-navy-700/60">Enter the Super Admin&apos;s official email. A reset link will be sent there.</p>
          <label className="mb-1 block text-xs font-semibold text-navy-700/80" htmlFor="femail">Official email</label>
          <div className="relative mb-3">
            <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-700/40" />
            <input id="femail" type="email" autoComplete="email" value={fEmail} onChange={(e) => { setFEmail(e.target.value); setFMsg(null); }}
              className="w-full rounded-xl border border-navy-100 py-3 pl-9 pr-3 text-[15px] text-navy-900 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
          </div>
          {fMsg && <div className={`mb-3 rounded-xl px-3 py-2 text-[13px] font-medium ${fMsg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}>{fMsg.text}</div>}
          <button type="submit" disabled={busy} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 text-[15px] font-bold text-white hover:bg-brand-700 disabled:opacity-60">
            <Mail size={17} /> {busy ? "Sending…" : "Send reset link"}
          </button>
          <p className="mt-4 text-center text-xs text-navy-700/60">Employees: ask the Super Admin to reset your password.</p>
        </form>
        ) : (
        <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl sm:p-8" noValidate>
          <h2 className="text-xl font-bold text-navy-900">Sign in</h2>
          <p className="mb-6 mt-1 text-sm text-navy-700/60">Use the email or User ID given to you by the office. The Super Admin signs in with the official email.</p>

          <label className="mb-1 block text-xs font-semibold text-navy-700/80" htmlFor="uid">Email or User ID</label>
          <div className="relative mb-4">
            <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-700/40" />
            <input
              id="uid" autoComplete="username" autoCapitalize="none" value={userId} placeholder="name@company.com or PES-007"
              onChange={(e) => { setUserId(e.target.value); setError(""); }}
              className="w-full rounded-xl border border-navy-100 py-3 pl-9 pr-3 text-[15px] text-navy-900 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
          </div>

          <label className="mb-1 block text-xs font-semibold text-navy-700/80" htmlFor="pw">Password</label>
          <div className="relative mb-2">
            <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-700/40" />
            <input
              id="pw" type={show ? "text" : "password"} autoComplete="current-password" value={password}
              onChange={(e) => { setPassword(e.target.value); setError(""); }}
              className="w-full rounded-xl border border-navy-100 py-3 pl-9 pr-11 text-[15px] text-navy-900 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
            />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-navy-700/50 hover:bg-navy-50" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {error && <div className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">{error}</div>}

          <button type="submit" disabled={busy} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 text-[15px] font-bold text-white shadow-lg shadow-brand-900/20 hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60">
            <LogIn size={17} /> {busy ? "Signing in…" : "Sign in"}
          </button>

          <p className="mt-4 text-center text-xs text-navy-700/60">
            Forgot your password? Ask the Super Admin to reset it.
            {remoteMode && <><br /><button type="button" onClick={() => { setForgot(true); setError(""); }} className="mt-1 font-semibold text-brand-700 hover:underline">Super Admin: reset by email</button>{emptyStart && <><br /><span className="text-navy-700/50">First time? The Super Admin clicks this to set a password.</span></>}</>}
          </p>

          {!remoteMode && (
            <div className="mt-6 rounded-xl bg-amber-50 p-3 text-[11.5px] leading-relaxed text-amber-800 ring-1 ring-amber-100">
              <b>Demo sign-ins</b> (password <code className="font-mono">{DEMO_PASSWORD}</code>):<br />
              PES-001 Super Admin · PES-002 Admin · PES-003 Supervisor · PES-007 Sales · PES-012 Support · PES-010 Reception · PES-006 Accounts
            </div>
          )}
        </form>
        )}
      </div>
    </div>
  );
}
