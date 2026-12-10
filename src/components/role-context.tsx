"use client";

/**
 * TEMPORARY role switcher.
 * Until login is built, anyone can switch between Super Admin, Admin and Employee to preview
 * each panel. When authentication is added, read the role from the signed-in user's session
 * instead and remove the switcher from the top bar.
 */
import { createContext, useContext, useEffect, useState } from "react";
import type { Role } from "@/lib/roles";

type Ctx = { role: Role; setRole: (r: Role) => void; now: Date | null };

const RoleContext = createContext<Ctx | null>(null);
const KEY = "pinnacle.previewRole";

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<Role>("superadmin");
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY) as Role | null;
      if (saved === "superadmin" || saved === "admin" || saved === "employee") setRoleState(saved);
    } catch {}
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const setRole = (r: Role) => {
    setRoleState(r);
    try { localStorage.setItem(KEY, r); } catch {}
  };

  return <RoleContext.Provider value={{ role, setRole, now }}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used inside RoleProvider");
  return ctx;
}
