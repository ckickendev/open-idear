"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  Eye,
  EyeOff,
  Trash2,
  ExternalLink,
  Sparkles,
  Image as ImageIcon,
  PlugZap,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api/axios";
import { useAIModel } from "@/store/useAIModel";

interface CredentialStatus {
  provider: "gemini" | "anthropic" | "pexels" | "pixabay" | "unsplash" | "brave";
  label: string;
  category: "llm" | "media";
  description: string;
  docsUrl: string;
  placeholder: string;
  configured: boolean;
  source: "settings" | "env" | "none";
  maskedKey: string | null;
  updatedAt: string | null;
}

interface TestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

export function AdminAISettings() {
  const [credentials, setCredentials] = useState<CredentialStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});
  const [showKeyMap, setShowKeyMap] = useState<Record<string, boolean>>({});
  const [savingMap, setSavingMap] = useState<Record<string, boolean>>({});
  const [testingMap, setTestingMap] = useState<Record<string, boolean>>({});
  const [removingMap, setRemovingMap] = useState<Record<string, boolean>>({});
  const [testResults, setTestResults] = useState<Record<string, TestResult | null>>({});

  const fetchCredentials = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.get<{
        status: string;
        data: { credentials: CredentialStatus[] };
      }>("/ai/v1/admin/settings/credentials");

      if (res.success && Array.isArray(res.data?.data?.credentials)) {
        setCredentials(res.data.data.credentials);
      } else {
        toast.error(res.message || "Failed to load API credentials.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load API credentials.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCredentials();
  }, [fetchCredentials]);

  const handleSave = async (provider: string) => {
    const raw = (draftKeys[provider] || "").trim();
    if (raw.length < 8) {
      toast.error("Please paste a valid API key (at least 8 characters).");
      return;
    }

    setSavingMap((p) => ({ ...p, [provider]: true }));
    try {
      const res = await api.put<{ status: string; data: CredentialStatus }>(
        `/ai/v1/admin/settings/credentials/${provider}`,
        { apiKey: raw }
      );
      if (res.success && res.data?.data) {
        const updated = res.data.data;
        setCredentials((prev) =>
          prev.map((c) => (c.provider === provider ? updated : c))
        );
        setDraftKeys((p) => ({ ...p, [provider]: "" }));
        setShowKeyMap((p) => ({ ...p, [provider]: false }));
        toast.success(`${updated.label} key encrypted & activated live!`);
        // Refresh the fixed bottom AI Model Selector immediately
        void useAIModel.getState().fetchModels();
      } else {
        toast.error(res.message || "Failed to save API key.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to save API key.");
    } finally {
      setSavingMap((p) => ({ ...p, [provider]: false }));
    }
  };

  const handleRemove = async (cred: CredentialStatus) => {
    setRemovingMap((p) => ({ ...p, [cred.provider]: true }));
    try {
      const res = await api.delete<{ status: string }>(
        `/ai/v1/admin/settings/credentials/${cred.provider}`
      );
      if (res.success) {
        toast.success(`Removed ${cred.label} API key.`);
        setTestResults((p) => ({ ...p, [cred.provider]: null }));
        await fetchCredentials();
        void useAIModel.getState().fetchModels();
      } else {
        toast.error(res.message || "Failed to remove API key.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to remove API key.");
    } finally {
      setRemovingMap((p) => ({ ...p, [cred.provider]: false }));
    }
  };

  const handleTest = async (provider: string) => {
    setTestingMap((p) => ({ ...p, [provider]: true }));
    setTestResults((p) => ({ ...p, [provider]: null }));
    try {
      const draft = (draftKeys[provider] || "").trim();
      const res = await api.post<{ status: string; data: TestResult }>(
        `/ai/v1/admin/settings/credentials/${provider}/test`,
        draft ? { apiKey: draft } : {}
      );
      if (res.success && res.data?.data) {
        setTestResults((p) => ({ ...p, [provider]: res.data!.data }));
        if (res.data.data.ok) {
          toast.success(res.data.data.message);
        } else {
          toast.error(res.data.data.message);
        }
      } else {
        toast.error(res.message || "Connection test failed.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Connection test failed.");
    } finally {
      setTestingMap((p) => ({ ...p, [provider]: false }));
    }
  };

  const llmCreds = credentials.filter((c) => c.category === "llm");
  const mediaCreds = credentials.filter((c) => c.category === "media");

  const renderCard = (cred: CredentialStatus) => {
    const draft = draftKeys[cred.provider] || "";
    const isVisible = Boolean(showKeyMap[cred.provider]);
    const isSaving = Boolean(savingMap[cred.provider]);
    const isTesting = Boolean(testingMap[cred.provider]);
    const isRemoving = Boolean(removingMap[cred.provider]);
    const testRes = testResults[cred.provider];

    return (
      <div
        key={cred.provider}
        className="rounded-xl border border-border bg-card p-5 space-y-3.5 shadow-2xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-semibold text-foreground">
                {cred.label}
              </h4>
              {cred.source === "settings" ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                  <CheckCircle2 size={11} />
                  Saved in Settings
                </span>
              ) : cred.source === "env" ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  Using .env fallback
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-muted text-muted-foreground">
                  Not configured
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{cred.description}</p>
          </div>

          <a
            href={cred.docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
          >
            <span>Get key</span>
            <ExternalLink size={12} />
          </a>
        </div>

        {/* Masked active key summary */}
        {cred.configured && cred.maskedKey && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-muted/60 border border-border/60 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <KeyRound size={13} className="text-muted-foreground shrink-0" />
              <code className="font-mono text-foreground truncate">
                {cred.maskedKey}
              </code>
            </div>
            {cred.updatedAt && (
              <span className="text-[11px] text-muted-foreground shrink-0">
                Updated {new Date(cred.updatedAt).toLocaleDateString()}
              </span>
            )}
          </div>
        )}

        {/* Input & actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <input
              type={isVisible ? "text" : "password"}
              value={draft}
              onChange={(e) =>
                setDraftKeys((p) => ({ ...p, [cred.provider]: e.target.value }))
              }
              placeholder={
                cred.configured
                  ? `Paste new key to replace (${cred.placeholder})`
                  : cred.placeholder
              }
              autoComplete="off"
              className="w-full pl-3 pr-9 py-2 text-xs rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            <button
              type="button"
              onClick={() =>
                setShowKeyMap((p) => ({ ...p, [cred.provider]: !isVisible }))
              }
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label={isVisible ? "Hide key" : "Show key"}
            >
              {isVisible ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleTest(cred.provider)}
              disabled={isTesting || (!draft.trim() && !cred.configured)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-border bg-background hover:bg-muted disabled:opacity-50 text-foreground transition-colors cursor-pointer"
              title="Test connection live"
            >
              {isTesting ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <PlugZap size={13} />
              )}
              <span>Test</span>
            </button>

            <button
              type="button"
              onClick={() => handleSave(cred.provider)}
              disabled={isSaving || draft.trim().length < 8}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground transition-colors cursor-pointer"
            >
              {isSaving ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <ShieldCheck size={13} />
              )}
              <span>Save</span>
            </button>

            {cred.configured && (
              <button
                type="button"
                onClick={() => handleRemove(cred)}
                disabled={isRemoving}
                className="p-2 rounded-lg border border-border text-muted-foreground hover:text-destructive hover:border-destructive/40 hover:bg-destructive/5 disabled:opacity-50 transition-colors cursor-pointer"
                title="Remove key"
                aria-label={`Remove ${cred.label} key`}
              >
                {isRemoving ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Inline live test result */}
        {testRes && (
          <div
            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs border ${
              testRes.ok
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {testRes.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
              <span>{testRes.message}</span>
            </span>
            {testRes.latencyMs > 0 && (
              <span className="text-[11px] font-mono opacity-80 shrink-0">
                {testRes.latencyMs}ms
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header & Encryption Notice */}
      <div className="rounded-xl border border-border bg-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-foreground">
              AI &amp; Media API Keys
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Manage provider keys directly from Admin Settings instead of editing{" "}
              <code className="px-1 py-0.5 rounded bg-muted font-mono">.env</code>. Keys
              are encrypted at rest with <strong>AES-256-GCM</strong>, hot-reload
              immediately with zero server restart, and are never sent back in plaintext.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchCredentials()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-border bg-background hover:bg-muted text-foreground shrink-0 cursor-pointer"
        >
          <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      {isLoading && credentials.length === 0 ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin" />
          <span>Loading provider credentials...</span>
        </div>
      ) : (
        <>
          {/* LLM Providers */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Sparkles size={14} className="text-primary" />
              <span>AI Writing &amp; Reasoning Models</span>
            </div>
            <div className="space-y-3">{llmCreds.map(renderCard)}</div>
          </section>

          {/* Media Search Providers */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <ImageIcon size={14} className="text-primary" />
              <span>Smart Visual Assistant Media Sources</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Wikimedia Commons and Openverse are enabled automatically with zero API keys.
              Add keys below to unlock Pexels, Pixabay illustrations, Unsplash, or Brave Image Search.
            </p>
            <div className="space-y-3">{mediaCreds.map(renderCard)}</div>
          </section>
        </>
      )}
    </div>
  );
}
