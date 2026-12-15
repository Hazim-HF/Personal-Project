"use client";

import { useState } from "react";
import { getBackup } from "@/lib/api";
import { today } from "@/lib/commitments";
import { downloadText } from "@/lib/export";
import { ghostClass, messageOf } from "@/app/components/ui";

// Saves everything the app holds for you as one file on this device.
export default function BackupButton() {
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setState("working");
    setError(null);
    try {
      const backup = await getBackup();
      downloadText(JSON.stringify(backup, null, 2), `finance-backup-${today()}.json`, "application/json");
      setState("done");
    } catch (err) {
      setError(messageOf(err, "Couldn't make the backup. Sign in and try again."));
      setState("idle");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={save} disabled={state === "working"} className={ghostClass}>
        {state === "working" ? "Saving..." : "Download a backup"}
      </button>
      <p className="text-sm text-slate-400" aria-live="polite">
        {error ? <span className="text-rose-400">{error}</span> : state === "done" ? "✓ Saved. It holds all your figures, so keep it somewhere private." : "Every account, transaction and plan in one JSON file."}
      </p>
    </div>
  );
}
