"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useRole } from "./role-context";
import { Button, Modal } from "./forms";
import { TRASH_DAYS } from "@/lib/trash";

/** Super Admin only: moves a record to Trash (kept 2 days, can be restored from Settings → Trash). */
export function DeleteButton({ what, onConfirm, size = "sm", className = "" }: { what: string; onConfirm: () => void; size?: "sm" | "md"; className?: string }) {
  const { isOwner, viewingAs } = useRole();
  const [open, setOpen] = useState(false);
  if (!isOwner || viewingAs) return null;
  return (
    <>
      <Button variant="danger" size={size} className={className} onClick={() => setOpen(true)}><Trash2 size={13} /> Delete</Button>
      {open && (
        <Modal title="Move to Trash?" onClose={() => setOpen(false)} footer={<>
          <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="danger" onClick={() => { setOpen(false); onConfirm(); }}>Move to Trash</Button>
        </>}>
          <p className="text-[13px] text-slate-600"><b>{what}</b> will be moved to Trash. It stays there for {TRASH_DAYS} days, and you can restore it from Settings → Trash. After that it is removed for good.</p>
        </Modal>
      )}
    </>
  );
}
