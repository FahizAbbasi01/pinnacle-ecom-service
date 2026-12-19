/**
 * Who may open or delete an uploaded file. Files are employee documents (CNIC, contracts…):
 * only people who may see that employee's personal file can open them.
 */
import { readStore, writeStore } from "./supabase-server";
import { makeViewer, seesPersonalFile } from "./server-policy";
import type { Account, Profile } from "./access";

type Emp = { id: string; department?: string; documents?: { fileId?: string }[] };
type FileIndex = Record<string, { by: string; at: string }>;

export async function rememberUpload(id: string, by: string) {
  const idx = (await readStore<FileIndex>("system_files")) ?? {};
  idx[id] = { by, at: new Date().toISOString() };
  await writeStore("system_files", idx, by);
}

export async function mayOpenFile(fileId: string, account: Account, profiles: Profile[], write = false): Promise<boolean> {
  const hr = await readStore<{ employees?: Emp[] }>("hr");
  const emps = hr?.employees ?? [];
  const me = emps.find((e) => e.id === account.employeeId);
  const v = makeViewer(account, profiles, me?.department);
  if (v.isSA) return true;
  const owner = emps.find((e) => (e.documents ?? []).some((d) => d.fileId === fileId));
  if (owner) {
    if (!seesPersonalFile(v, owner as unknown as Record<string, unknown>)) return false;
    return !write || owner.id === v.id || v.perm("hrm/employees").level >= 2;
  }
  // Just uploaded and not saved on a profile yet: only the person who uploaded it.
  const idx = (await readStore<FileIndex>("system_files")) ?? {};
  return idx[fileId]?.by === account.employeeId;
}
