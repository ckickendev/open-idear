"use client";

import { useState, useEffect, useRef } from "react";
import { Cpu, ChevronUp, Check, Lock, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAIModel, type SelectableAIModel } from "@/store/useAIModel";

interface FixedAIModelDockProps {
  /** Optional extra left offset (e.g. when the left PostList sidebar is open) */
  className?: string;
}

/**
 * Fixed bottom-left AI Model Selector dock for Editor & Content Studio.
 * Displays the active generation model and opens a compact upward picker
 * grouped by provider (Anthropic Claude / Google Gemini).
 */
export function FixedAIModelDock({ className = "" }: FixedAIModelDockProps) {
  const { selectedModel, models, isLoaded, setSelectedModel, fetchModels } = useAIModel();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isLoaded) {
      void fetchModels();
    }
  }, [isLoaded, fetchModels]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [isOpen]);

  const activeModel =
    models.find((m) => m.id === selectedModel) ||
    models.find((m) => m.available) ||
    models[0];

  const anthropicModels = models.filter((m) => m.provider === "anthropic");
  const geminiModels = models.filter((m) => m.provider === "gemini");

  const handleSelect = (model: SelectableAIModel) => {
    if (!model.available) {
      toast.info(model.unavailableReason || `${model.label} is not configured on the server yet.`);
      return;
    }
    setSelectedModel(model.id);
    setIsOpen(false);
    toast.success(
      <span>
        Content model switched to <span translate="no">{model.label}</span>
      </span>,
    );
  };

  const renderGroup = (title: string, items: SelectableAIModel[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <div translate="no" className="px-2.5 pt-1.5 pb-0.5 text-2xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-slate-500">
          {title}
        </div>
        {items.map((model) => {
          const isSelected = model.id === activeModel?.id;
          return (
            <button
              key={model.id}
              type="button"
              onClick={() => handleSelect(model)}
              className={`w-full text-left px-2.5 py-2 rounded-lg transition-all flex items-start justify-between gap-2.5 ${
                !model.available
                  ? "opacity-55 hover:opacity-75 cursor-not-allowed bg-zinc-50/50 dark:bg-slate-900/40"
                  : isSelected
                    ? "bg-blue-500/12 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/30 cursor-pointer"
                    : "hover:bg-zinc-100 dark:hover:bg-slate-800/80 text-zinc-800 dark:text-slate-200 cursor-pointer"
              }`}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span translate="no" className="text-xs font-semibold truncate">{model.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-2xs font-semibold ${
                      model.provider === "anthropic"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                    }`}
                  >
                    {model.badge}
                  </span>
                </div>
                <p className="text-2xs text-zinc-500 dark:text-slate-400 leading-snug">
                  {model.available ? model.description : model.unavailableReason}
                </p>
              </div>
              <div className="shrink-0 mt-0.5">
                {!model.available ? (
                  <Lock size={12} className="text-zinc-400 dark:text-slate-500" />
                ) : isSelected ? (
                  <Check size={14} className="text-blue-600 dark:text-blue-400" />
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`fixed bottom-5 left-5 z-40 transition-all duration-200 ${className}`}
    >
      {/* Upward Model Picker Popover */}
      {isOpen && (
        <div className="absolute bottom-full left-0 mb-2.5 w-80 sm:w-[340px] rounded-2xl border border-zinc-200 dark:border-slate-800 bg-white/95 dark:bg-[#0E1424]/95 backdrop-blur-xl shadow-2xl p-2 space-y-2 animate-[fade-in_0.12s_ease-out]">
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-zinc-100 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5">
              <Sparkles size={13} className="text-blue-500" />
              <span className="text-xs font-semibold text-zinc-900 dark:text-slate-100">
                Content Generation Model
              </span>
            </div>
            <span className="text-2xs text-zinc-400 dark:text-slate-500">
              Applies to Editor &amp; Studio
            </span>
          </div>

          <div className="max-h-80 overflow-y-auto space-y-2 custom-scrollbar pr-0.5">
            {renderGroup("Anthropic Claude", anthropicModels)}
            {renderGroup("Google Gemini", geminiModels)}
          </div>
        </div>
      )}

      {/* Fixed Bottom Pill Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-2 rounded-full border border-zinc-200/90 dark:border-slate-700/80 bg-white/90 dark:bg-[#111827]/90 hover:bg-white dark:hover:bg-[#162033] text-zinc-800 dark:text-slate-100 shadow-lg shadow-black/8 backdrop-blur-md transition-all cursor-pointer active:scale-[0.98]"
        title="Choose AI model for content generation"
        aria-label="Choose AI model for content generation"
        aria-expanded={isOpen}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            activeModel?.available
              ? activeModel.provider === "anthropic"
                ? "bg-amber-500"
                : "bg-emerald-500"
              : "bg-zinc-400"
          }`}
        />
        <Cpu size={13} className="text-zinc-500 dark:text-slate-400 shrink-0" />
        <span translate="no" className="text-xs font-semibold max-w-[130px] truncate">
          {activeModel?.shortLabel || "Select Model"}
        </span>
        <ChevronUp
          size={13}
          className={`text-muted-foreground transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>
    </div>
  );
}
