"use client";

import { confirmAction } from "@/components/common/ConfirmHost";
import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { connectorApi, type ConnectorKeyInfo } from "../api/connector.api";

const buttonClass =
  "inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium rounded-xl transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function CopyField({ label, value }: { label: string; value: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Could not copy. Select the text and copy it yourself.");
    }
  };

  return (
    <div>
      <p className="text-sm font-medium text-muted-foreground mb-1.5">{label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 break-all px-3.5 py-2.5 text-sm bg-muted/30 dark:bg-accent/50 border border-border rounded-xl text-foreground">
          {value}
        </code>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label}`}
          className="p-2.5 rounded-xl border border-border text-muted-foreground hover:bg-accent transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Copy size={16} />
        </button>
      </div>
    </div>
  );
}

export function ClaudeConnectorSettings() {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<ConnectorKeyInfo | null>(null);
  const [newKey, setNewKey] = useState("");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    connectorApi.getKey().then((res) => {
      if (!active) return;
      if (res.success) {
        setUrl(res.data.url);
        setInfo(res.data.key);
      } else {
        setLoadError(res.message || "Could not load the connector.");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const createKey = async () => {
    if (info && !(await confirmAction({ title: "Replace the current key?", message: "Claude loses access until you add the new one.", confirmLabel: "Replace key" }))) return;
    setBusy(true);
    const res = await connectorApi.createKey();
    setBusy(false);
    if (!res.success) {
      toast.error(res.message || "Could not create the key");
      return;
    }
    const { key, ...details } = res.data;
    setNewKey(key);
    setInfo(details);
    toast.success("Key created. Copy it now.");
  };

  const revokeKey = async () => {
    if (!(await confirmAction({ title: "Revoke this key?", message: "Claude will no longer reach your drafts.", confirmLabel: "Revoke", variant: "danger" }))) return;
    setBusy(true);
    const res = await connectorApi.revokeKey();
    setBusy(false);
    if (!res.success) {
      toast.error(res.message || "Could not revoke the key");
      return;
    }
    setNewKey("");
    setInfo(null);
    toast.success("Key revoked");
  };

  if (loadError) return <p className="text-sm text-red-500">{loadError}</p>;
  if (!url) return <p className="text-sm text-muted-foreground">Loading...</p>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        In Claude, open the connector settings, add a custom connector with this URL, choose{" "}
        <strong>API key</strong> as the sign-in method and paste your key. Claude can read published
        articles and edit your unpublished drafts. It cannot publish or delete.
      </p>

      <CopyField label="Connector URL" value={url} />

      {newKey && (
        <div className="space-y-2">
          <CopyField label="Your key" value={newKey} />
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Copy it now. It is not shown again. Anyone with this key can read and change your drafts.
          </p>
        </div>
      )}

      {info && !newKey && (
        <p className="text-sm text-foreground">
          Active key ending in <code>{info.hint}</code>, created{" "}
          {new Date(info.createdAt).toLocaleDateString()}.{" "}
          {info.lastUsedAt
            ? `Last used ${new Date(info.lastUsedAt).toLocaleString()}.`
            : "Not used yet."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={createKey}
          disabled={busy}
          className={`${buttonClass} bg-blue-600 hover:bg-blue-700 text-white`}
        >
          {info ? "Replace key" : "Create key"}
        </button>
        {info && (
          <button
            type="button"
            onClick={revokeKey}
            disabled={busy}
            className={`${buttonClass} bg-muted dark:bg-accent text-foreground`}
          >
            Revoke key
          </button>
        )}
      </div>
    </div>
  );
}
