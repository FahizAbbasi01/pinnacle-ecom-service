import { getSessionAccount, type AccessState } from "@/lib/server-auth";
import { readStoreCached } from "@/lib/supabase-server";
import { makeViewer, type Viewer } from "@/lib/server-policy";

/** Who is in which department – the HR data is re-read only when it really changed. */
async function deptOf(employeeId: string): Promise<string | undefined> {
  const hr = await readStoreCached<{ employees?: { id: string; department?: string }[] }>("hr");
  return hr?.employees?.find((e) => e.id === employeeId)?.department;
}

/** The signed-in person as the server sees them (null when not signed in). */
export async function viewerFor(): Promise<{ viewer: Viewer; access: AccessState } | null> {
  const s = await getSessionAccount();
  if (!s) return null;
  const dept = await deptOf(s.account.employeeId);
  return { viewer: makeViewer(s.account, s.access.profiles, dept), access: s.access };
}
