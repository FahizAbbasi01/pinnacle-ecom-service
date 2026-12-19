"use client";

import { useMemo, useState } from "react";
import { KeyRound, Lock, Plus, ShieldCheck, SlidersHorizontal, Trash2, UserCheck, UserX } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { Avatar } from "@/components/hr/common";
import { SearchInput } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Tabs, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { LEVELS, PERM_MODULES, SCOPES, effectivePerm, type Level, type ModulePerm, type Profile, type Scope } from "@/lib/access";
import { fmtDt } from "@/lib/dates";
import type { Role } from "@/lib/roles";

type Tab = "people" | "profiles" | "history";

const LEVEL_STYLE: Record<Level, string> = {
  0: "bg-slate-100 text-slate-500",
  1: "bg-sky-100 text-sky-700",
  2: "bg-amber-100 text-amber-800",
  3: "bg-emerald-100 text-emerald-700",
};
const PANELS: { value: Role; label: string }[] = [
  { value: "employee", label: "Employee dashboard" },
  { value: "admin", label: "Admin dashboard" },
];

function LevelPicker({ value, onChange, disabled }: { value: Level; onChange: (l: Level) => void; disabled?: boolean }) {
  return (
    <div className="inline-flex rounded-xl bg-navy-50 p-0.5 ring-1 ring-navy-100">
      {LEVELS.map((l) => (
        <button key={l.value} type="button" disabled={disabled} onClick={() => onChange(l.value)}
          className={`rounded-lg px-2.5 py-1 text-[11.5px] font-bold transition sm:px-3 ${value === l.value ? `${LEVEL_STYLE[l.value]} shadow-sm` : "text-navy-700/50 hover:text-navy-900"} disabled:cursor-not-allowed`}>
          {l.short}
        </button>
      ))}
    </div>
  );
}

/** Grid of modules × access level × whose records. */
function PermMatrix({ get, set, disabled, base }: {
  get: (slug: string) => ModulePerm | undefined;
  set: (slug: string, p: ModulePerm | undefined) => void;
  disabled?: boolean;
  /** When given, rows can be left on "Use profile" (shown faded). */
  base?: (slug: string) => ModulePerm;
}) {
  let group = "";
  return (
    <div className="divide-y divide-navy-50">
      {PERM_MODULES.map((m) => {
        const own = get(m.slug);
        const p = own ?? base?.(m.slug) ?? { level: 0 as Level, scope: "own" as Scope };
        const header = m.group !== group ? (group = m.group) : null;
        return (
          <div key={m.slug}>
            {header && <div className="bg-navy-50/60 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-navy-700/60">{header}</div>}
            <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 ${base && !own ? "opacity-60" : ""}`}>
              <div className="min-w-0 flex-1 basis-40 text-[13px] font-semibold text-navy-900">{m.label}</div>
              <LevelPicker value={p.level} disabled={disabled} onChange={(level) => set(m.slug, { ...p, level })} />
              {m.scoped ? (
                <Select value={p.scope} disabled={disabled || p.level === 0} onChange={(e) => set(m.slug, { ...p, scope: e.target.value as Scope })}
                  options={SCOPES.map((x) => ({ value: x.value, label: x.label }))} className="!w-40 !py-1.5 text-xs" />
              ) : <div className="w-40 text-xs text-slate-400">Company-wide</div>}
              {base && (own
                ? <button type="button" onClick={() => set(m.slug, undefined)} className="w-20 text-right text-[11px] font-semibold text-brand-600">Use profile</button>
                : <span className="w-20 text-right text-[11px] text-slate-400">Profile</span>)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Switch({ label, hint, value, onChange, disabled }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`flex items-start gap-3 rounded-xl p-3 ring-1 ring-navy-100 ${disabled ? "opacity-60" : ""}`}>
      <input type="checkbox" checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 accent-brand-600" />
      <span><span className="block text-[13px] font-bold text-navy-900">{label}</span><span className="text-xs text-slate-500">{hint}</span></span>
    </label>
  );
}

export default function RolesPage() {
  const r = useRole();
  const hr = useHR();
  const [tab, setTab] = useState<Tab>("people");
  const [q, setQ] = useState("");
  const [selProfile, setSelProfile] = useState("sales");
  const [draft, setDraft] = useState<Profile | null>(null);
  const [custom, setCustom] = useState<string | null>(null);
  const [customDraft, setCustomDraft] = useState<{ overrides: Record<string, ModulePerm>; salary?: boolean; approve?: boolean } | null>(null);
  const [pw, setPw] = useState<{ id: string; a: string; b: string; email: string } | null>(null);
  const [suspend, setSuspend] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const people = useMemo(() => {
    if (!hr) return [];
    const s = q.trim().toLowerCase();
    return hr.employees.filter((e) => !s || [e.name, e.department, e.designation, r.accounts[e.id]?.userId ?? ""].some((v) => v.toLowerCase().includes(s)));
  }, [hr, q, r.accounts]);

  if (!hr || !r.ready) return <Loading />;
  if (!r.can("settings/roles", 3)) {
    return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only the Super Admin can manage roles and permissions.</div></Card>;
  }

  const say = (err: string | null, ok: string) => setMsg(err ? { ok: false, text: err } : { ok: true, text: ok });
  const profile = r.profiles.find((p) => p.id === selProfile) ?? r.profiles[0];
  const pd = draft && draft.id === profile.id ? draft : profile;
  const dirty = draft && draft.id === profile.id && JSON.stringify(draft) !== JSON.stringify(profile);
  const isSuperProfile = profile.id === "superadmin";
  const usedBy = (id: string) => Object.values(r.accounts).filter((a) => a.profileId === id).length;

  const customEmp = custom ? hr.employee(custom) : undefined;
  const customAcc = custom ? r.accounts[custom] : undefined;
  const customProfile = customAcc ? r.profiles.find((p) => p.id === customAcc.profileId) : undefined;

  return (
    <>
      <PageHeader title="Roles & Permissions" subtitle="Who can see and change what – for every employee and every module" />

      {msg && (
        <div className={`mb-4 flex items-center justify-between rounded-xl px-4 py-2.5 text-[13px] font-medium ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
          {msg.text}<button className="text-xs underline" onClick={() => setMsg(null)}>OK</button>
        </div>
      )}

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { id: "people", label: "Employees & logins" },
        { id: "profiles", label: "Access profiles" },
        { id: "history", label: "Change history" },
      ]} />

      {tab === "people" && (
        <Card bodyClass="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-navy-50 p-3">
            <SearchInput value={q} onChange={setQ} placeholder="Search name, department, User ID" />
          </div>
          <ul className="divide-y divide-navy-50">
            {people.map((e) => {
              const a = r.accounts[e.id];
              const custom = a && (Object.keys(a.overrides).length > 0 || a.salary !== undefined || a.approve !== undefined);
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <Avatar name={e.name} src={e.picture} size={38} />
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-navy-900">{e.name}</span>
                      {a?.suspended && <Badge color="red">Suspended</Badge>}
                      {custom && <Badge color="amber">Customised</Badge>}
                    </div>
                    <div className="text-xs text-slate-500">{e.designation} · {e.department}{a && <> · <b className="font-semibold text-navy-800">{a.userId}</b></>}</div>
                  </div>
                  {a ? (
                    <>
                      <Select value={a.profileId} className="!w-44"
                        onChange={(ev) => say(r.updateAccount(e.id, { profileId: ev.target.value }, `${e.name}: profile → ${r.profiles.find((p) => p.id === ev.target.value)?.name}`), `${e.name} now uses the ${r.profiles.find((p) => p.id === ev.target.value)?.name} profile.`)}
                        options={r.profiles.map((p) => ({ value: p.id, label: p.name }))} />
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => { setCustom(e.id); setCustomDraft({ overrides: { ...a.overrides }, salary: a.salary, approve: a.approve }); }}><SlidersHorizontal size={13} /> Customise</Button>
                        <Button size="sm" variant="secondary" onClick={() => setPw({ id: e.id, a: "", b: "", email: r.accounts[e.id]?.email ?? "" })}><KeyRound size={13} /> <span className="hidden sm:inline">Email & password</span></Button>
                        {a.suspended
                          ? <Button size="sm" onClick={() => say(r.updateAccount(e.id, { suspended: false }, `Reinstated ${e.name}`), `${e.name} can sign in again. All their records are kept.`)}><UserCheck size={13} /> Reinstate</Button>
                          : <Button size="sm" variant="secondary" className="!text-rose-600" onClick={() => setSuspend(e.id)}><UserX size={13} /> <span className="hidden sm:inline">Suspend</span></Button>}
                      </div>
                    </>
                  ) : (
                    <Button size="sm" onClick={() => { r.ensureAccount(e.id); say(null, `Login created for ${e.name} (General Staff).`); }}><Plus size={13} /> Create login</Button>
                  )}
                </li>
              );
            })}
            {people.length === 0 && <li><Empty>No employees found</Empty></li>}
          </ul>
        </Card>
      )}

      {tab === "profiles" && (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Card title="Profiles" bodyClass="p-2">
            <ul className="space-y-1">
              {r.profiles.map((p) => (
                <li key={p.id}>
                  <button onClick={() => { setSelProfile(p.id); setDraft(null); }}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] ${p.id === profile.id ? "bg-navy-900 font-bold text-white" : "text-navy-800 hover:bg-navy-50"}`}>
                    <span className="flex items-center gap-2">{p.id === "superadmin" && <ShieldCheck size={14} />}{p.name}</span>
                    <span className={`rounded-full px-1.5 text-[10px] font-bold ${p.id === profile.id ? "bg-white/20" : "bg-navy-50 text-navy-700"}`}>{usedBy(p.id)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="secondary" className="mt-2 w-full" onClick={() => {
              const id = `custom-${Date.now().toString(36)}`;
              const copy: Profile = { ...profile, id, name: `${profile.name} (copy)`, panel: profile.panel === "superadmin" ? "admin" : profile.panel, perms: { ...profile.perms } };
              r.saveProfile(copy); setSelProfile(id); setDraft(null);
            }}><Plus size={14} /> New profile (copy of this)</Button>
          </Card>

          <Card title={isSuperProfile ? "Super Admin – always full control" : `Edit profile: ${profile.name}`}>
            {isSuperProfile ? (
              <p className="text-[13px] text-slate-600">The Super Admin (owner) always has full control of every module, sees salaries and gives final approval. This profile can&apos;t be limited, so nobody can ever be locked out.</p>
            ) : (
              <>
                <div className="mb-4 grid gap-3 sm:grid-cols-2">
                  <Field label="Profile name"><Input value={pd.name} onChange={(e) => setDraft({ ...pd, name: e.target.value })} /></Field>
                  <Field label="Dashboard they see"><Select value={pd.panel} onChange={(e) => setDraft({ ...pd, panel: e.target.value as Role })} options={PANELS} /></Field>
                  <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={pd.description} onChange={(e) => setDraft({ ...pd, description: e.target.value })} /></Field>
                  <Switch label="Can see salaries" hint="Salary, bank details and payroll" value={pd.salary} onChange={(v) => setDraft({ ...pd, salary: v })} />
                  <Switch label="Can approve requests" hint="Leave, short leave and corrections (for their step)" value={pd.approve} onChange={(v) => setDraft({ ...pd, approve: v })} />
                </div>
                <div className="overflow-hidden rounded-xl ring-1 ring-navy-100">
                  <PermMatrix get={(slug) => pd.perms[slug]} set={(slug, p) => setDraft({ ...pd, perms: { ...pd.perms, [slug]: p ?? { level: 0, scope: "own" } } })} />
                </div>
                <p className="mt-2 text-xs text-slate-500">Everyone always keeps their own profile and their own attendance &amp; leave, even if set to None here.</p>
                <div className="mt-4 flex flex-wrap justify-between gap-2">
                  <Button variant="secondary" className="!text-rose-600" onClick={() => { const err = r.deleteProfile(profile.id); say(err, `Profile “${profile.name}” deleted.`); if (!err) setSelProfile("staff"); }}>
                    <Trash2 size={14} /> Delete profile
                  </Button>
                  <div className="flex gap-2">
                    <Button variant="secondary" disabled={!dirty} onClick={() => setDraft(null)}>Undo changes</Button>
                    <Button disabled={!dirty || !pd.name.trim()} onClick={() => { r.saveProfile({ ...pd, name: pd.name.trim() }); setDraft(null); say(null, `Saved. ${usedBy(pd.id)} employee(s) use “${pd.name.trim()}”.`); }}>Save profile</Button>
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {tab === "history" && (
        <Card title="Who changed what">
          {r.log.length === 0 ? <Empty>No changes yet</Empty> : (
            <ul className="divide-y divide-navy-50">
              {r.log.map((l, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 py-2.5 text-[13px]">
                  <span className="text-navy-900">{l.text}</span>
                  <span className="text-xs text-slate-500">{hr.nameOf(l.byId)} · {fmtDt(l.at, hr.today)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {custom && customEmp && customAcc && customDraft && (
        <Modal wide title={`Customise access – ${customEmp.name}`} onClose={() => setCustom(null)} footer={<>
          <Button variant="secondary" onClick={() => setCustomDraft({ overrides: {}, salary: undefined, approve: undefined })}>Reset to profile</Button>
          <Button onClick={() => {
            const err = r.updateAccount(custom, customDraft, `${customEmp.name}: access customised (${Object.keys(customDraft.overrides).length} module changes)`);
            say(err, `Saved access for ${customEmp.name}.`); if (!err) setCustom(null);
          }}>Save</Button>
        </>}>
          <p className="mb-3 text-[13px] text-slate-600">
            Profile: <b>{customProfile?.name}</b>. Faded rows follow the profile; change any row to give {customEmp.name.split(" ")[0]} different access.
          </p>
          <div className="mb-3 grid gap-2 sm:grid-cols-2">
            <Switch label="Can see salaries" hint={`Profile: ${customProfile?.salary ? "Yes" : "No"}`} value={customDraft.salary ?? customProfile?.salary ?? false} onChange={(v) => setCustomDraft({ ...customDraft, salary: v })} disabled={customProfile?.id === "superadmin"} />
            <Switch label="Can approve requests" hint={`Profile: ${customProfile?.approve ? "Yes" : "No"}`} value={customDraft.approve ?? customProfile?.approve ?? false} onChange={(v) => setCustomDraft({ ...customDraft, approve: v })} disabled={customProfile?.id === "superadmin"} />
          </div>
          <div className="max-h-[50vh] overflow-y-auto rounded-xl ring-1 ring-navy-100">
            <PermMatrix
              disabled={customProfile?.id === "superadmin"}
              get={(slug) => customDraft.overrides[slug]}
              base={(slug) => effectivePerm(customProfile, { ...customAcc, overrides: {} }, slug)}
              set={(slug, p) => {
                const o = { ...customDraft.overrides };
                if (p) o[slug] = p; else delete o[slug];
                setCustomDraft({ ...customDraft, overrides: o });
              }}
            />
          </div>
        </Modal>
      )}

      {pw && (
        <Modal title={`Sign-in details – ${hr.nameOf(pw.id)}`} onClose={() => setPw(null)} footer={<>
          <Button variant="secondary" onClick={() => setPw(null)}>Cancel</Button>
          <Button
            disabled={(pw.a !== "" && (pw.a.length < 8 || pw.a !== pw.b)) || (pw.a === "" && pw.email.trim().toLowerCase() === (r.accounts[pw.id]?.email ?? ""))}
            onClick={() => {
              const patch: { email?: string; password?: string } = {};
              const em = pw.email.trim().toLowerCase();
              if (em !== (r.accounts[pw.id]?.email ?? "")) patch.email = em || undefined;
              if (pw.a) patch.password = pw.a;
              const err = r.updateAccount(pw.id, patch, `Changed sign-in details for ${hr.nameOf(pw.id)}${patch.email !== undefined ? " (email)" : ""}${patch.password ? " (password)" : ""}`);
              say(err, `Saved for ${hr.nameOf(pw.id)}.${patch.password ? " Give them the new password in person." : ""}`);
              if (!err) setPw(null);
            }}>Save</Button>
        </>}>
          <p className="mb-3 text-[13px] text-slate-600">Employees can&apos;t change their own email or password – only you can. They can sign in with the email or User ID <b>{r.accounts[pw.id]?.userId}</b>.</p>
          <div className="space-y-3">
            <Field label="Sign-in email" hint={r.accounts[pw.id]?.profileId === "superadmin" ? "Official email – password reset links are sent here" : "Optional"}><Input type="email" value={pw.email} placeholder="name@company.com" onChange={(e) => setPw({ ...pw, email: e.target.value })} /></Field>
            <p className="pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">New password <span className="font-normal normal-case">(leave empty to keep the current one)</span></p>
            <Field label="New password" hint="At least 8 characters"><Input type="text" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} /></Field>
            <Field label="Type it again" error={pw.b && pw.a !== pw.b ? "The two passwords are different" : undefined}><Input type="text" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {suspend && (
        <Modal title={`Suspend ${hr.nameOf(suspend)}?`} onClose={() => setSuspend(null)} footer={<>
          <Button variant="secondary" onClick={() => setSuspend(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => { say(r.updateAccount(suspend, { suspended: true }, `Suspended ${hr.nameOf(suspend)}`), `${hr.nameOf(suspend)} is suspended and can't sign in.`); setSuspend(null); }}>Suspend</Button>
        </>}>
          <p className="text-[13px] text-slate-600">
            They won&apos;t be able to sign in to the portal. Nothing is deleted – their profile, attendance, leads and history stay.
            When they come back, tap <b>Reinstate</b> and they can continue with the same User ID.
          </p>
        </Modal>
      )}
    </>
  );
}
