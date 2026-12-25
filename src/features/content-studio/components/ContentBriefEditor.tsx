"use client";

// =============================================================================
//  AI CONTENT STUDIO — CONTENT BRIEF EDITOR COMPONENT (SPRINT 2)
//  src/features/content-studio/components/ContentBriefEditor.tsx
//
//  Design Decisions:
//  - Fully editable AI-generated content brief specifications.
//  - Multi-select audience tags with add/remove + suggested audience chips.
//  - Dropdowns for Tone, Length, Category, and Objective.
//  - Supports single idea editing and tabbed multiple idea workflows.
//  - "Fill everything with AI" fills every field; Your Input gets lines to complete,
//    because the AI must not make up the author's experience.
// =============================================================================

import { useState, KeyboardEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  X,
  Sparkles,
  Loader2,
  Tag,
  Target,
  SlidersHorizontal,
  Clock,
  Folder,
  Compass,
  Lightbulb,
  LayoutList,
  PenLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { WritingStyleToggle } from "@/features/writing-style/components/WritingStyleToggle";
import { hasBlanks } from "../utils/authorInput";
import type {
  ContentIdea,
  ContentBrief,
  ContentAngle,
  ArticleFormat,
} from "../types/contentStudio.types";
import {
  FORMAT_OPTIONS,
  TONE_OPTIONS,
  LENGTH_OPTIONS,
  OBJECTIVE_OPTIONS,
  DEFAULT_AUDIENCE_SUGGESTIONS,
} from "../types/contentStudio.types";

const EMPTY_ANGLE: ContentAngle = { reader: "", question: "", opinion: "", surprise: "" };

const ANGLE_FIELDS: { key: keyof ContentAngle; label: string; placeholder: string }[] = [
  {
    key: "reader",
    label: "Who it's for",
    placeholder: "Someone with a working DDR4 PC who is about to buy a new motherboard",
  },
  {
    key: "question",
    label: "The question in their head",
    placeholder: "Will I actually notice the difference if I mostly play games?",
  },
  {
    key: "opinion",
    label: "Our opinion",
    placeholder: "On a tight budget, spend the money on the graphics card instead",
  },
  {
    key: "surprise",
    label: "What will surprise them",
    placeholder: "Real waiting time is almost the same on both",
  },
];

const MAX_AUTHOR_INPUT = 4000;

interface ContentBriefEditorProps {
  idea: ContentIdea;
  brief: ContentBrief | null;
  isLoadingBrief: boolean;
  /** Why the last AI suggestions failed */
  briefError?: string | null;
  onUpdateField: <K extends keyof ContentBrief>(
    field: K,
    value: ContentBrief[K]
  ) => void;
  onRegenerateSuggestions: () => void;
  onBack: () => void;
  onProceedToOutline: () => void;
  // Multiple ideas support
  selectedIdeas?: ContentIdea[];
  activeIdeaIndex?: number;
  onSelectIdeaIndex?: (index: number) => void;
  availableCategories?: string[];
  language?: "en" | "vi";
}

export function ContentBriefEditor({
  idea,
  brief,
  isLoadingBrief,
  briefError,
  onUpdateField,
  onRegenerateSuggestions,
  onBack,
  onProceedToOutline,
  selectedIdeas = [],
  activeIdeaIndex = 0,
  onSelectIdeaIndex,
  availableCategories = [],
  language = "en",
}: ContentBriefEditorProps) {
  const [customAudienceInput, setCustomAudienceInput] = useState("");

  const currentAudience =
    brief?.targetAudience !== undefined
      ? brief.targetAudience
      : idea.targetAudience
      ? [idea.targetAudience]
      : [];
  const currentTone = brief?.tone || TONE_OPTIONS[0];
  const currentLength = brief?.length || LENGTH_OPTIONS[1];
  const currentCategory = brief?.category || idea.category || "General";
  const currentObjective = brief?.objective || OBJECTIVE_OPTIONS[0];

  const currentFormat = brief?.format || "Explainer";
  const currentAngle = brief?.angle || EMPTY_ANGLE;
  const currentAuthorInput = brief?.authorInput ?? "";

  // Combined categories list (system categories + idea category fallback)
  const categoryOptions = Array.from(
    new Set([
      currentCategory,
      ...availableCategories,
      "PC Hardware",
      "Software Development",
      "Artificial Intelligence",
      "DevOps",
      "Web Development",
    ].filter(Boolean))
  );

  const handleAddAudienceTag = (tagToAdd: string) => {
    const trimmed = tagToAdd.trim();
    if (!trimmed) return;
    if (currentAudience.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      toast.info(`"${trimmed}" is already in target audience.`);
      setCustomAudienceInput("");
      return;
    }
    const updated = [...currentAudience, trimmed];
    onUpdateField("targetAudience", updated);
    setCustomAudienceInput("");
  };

  const handleRemoveAudienceTag = (indexToRemove: number) => {
    const updated = currentAudience.filter((_, idx) => idx !== indexToRemove);
    onUpdateField("targetAudience", updated);
  };

  const handleKeyDownAudience = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAddAudienceTag(customAudienceInput);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto animate-in fade-in-50 duration-300">
      {/* Multiple ideas switcher tab strip if > 1 idea selected */}
      {selectedIdeas.length > 1 && onSelectIdeaIndex && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <span className="text-xs font-semibold text-muted-foreground mr-1 whitespace-nowrap">
            Selected Ideas ({selectedIdeas.length}):
          </span>
          {selectedIdeas.map((selIdea, idx) => {
            const isActive = idx === activeIdeaIndex;
            return (
              <button
                key={selIdea.id}
                type="button"
                onClick={() => onSelectIdeaIndex(idx)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all cursor-pointer ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-xs ring-1 ring-primary"
                    : "bg-card text-muted-foreground hover:text-foreground border-border hover:bg-muted"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-2xs flex items-center justify-center font-bold ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="max-w-[200px] truncate">{selIdea.title}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content Brief Card */}
      <Card className="border border-border/80 bg-card shadow-sm hover:shadow-md transition-shadow">
        <CardContent className="p-6 sm:p-8 space-y-6">
          {/* Card Header: Title & Regenerate Action */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-border/70">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-primary flex items-center gap-1.5">
                  <Compass size={14} />
                  CONTENT BRIEF
                </span>
                {selectedIdeas.length > 1 && (
                  <Badge
                    variant="outline"
                    className="text-[11px] font-semibold text-muted-foreground"
                  >
                    Idea {activeIdeaIndex + 1} of {selectedIdeas.length}
                  </Badge>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-foreground leading-snug">
                {idea.title}
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                {idea.hook}
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={onRegenerateSuggestions}
              disabled={isLoadingBrief}
              title="Fills every field below. Text you wrote in Your Input is kept."
              className="text-xs h-9 rounded-xl font-semibold flex-shrink-0 cursor-pointer"
            >
              {isLoadingBrief ? (
                <Loader2 size={13} className="mr-1.5 animate-spin" />
              ) : (
                <Sparkles size={13} className="mr-1.5" />
              )}
              <span>{isLoadingBrief ? "Filling in..." : "Fill everything with AI"}</span>
            </Button>
          </div>

          {briefError && !isLoadingBrief && (
            <p
              role="alert"
              className="text-xs text-destructive border border-destructive/30 bg-destructive/10 rounded-xl px-4 py-3"
            >
              The AI could not fill in this page: {briefError} Press &ldquo;Fill everything with AI&rdquo; to
              try again, or fill in the fields yourself.
            </p>
          )}

          {isLoadingBrief ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 size={24} className="animate-spin text-primary" />
              <p className="text-sm font-medium">
                Filling in your brief...
              </p>
            </div>
          ) : (
            <div className="space-y-6 divide-y divide-border/60">
              {/* Field 1: Target Audience */}
              <div className="space-y-3 pt-2 first:pt-0">
                <label className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Target size={15} className="text-primary" />
                  <span>Target Audience</span>
                </label>

                {/* Selected Audience Chips & Tag Input in a unified interactive container */}
                <div className="p-2 rounded-xl border border-border/80 bg-background flex flex-wrap items-center gap-2 min-h-[46px] focus-within:ring-2 focus-within:ring-primary/40 focus-within:border-primary transition-all">
                  {currentAudience.map((aud, idx) => (
                    <span
                      key={`${aud}-${idx}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-primary/10 text-primary border border-primary/20 shadow-2xs"
                    >
                      <span>{aud}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAudienceTag(idx)}
                        className="hover:bg-primary/20 rounded-full p-0.5 transition-colors cursor-pointer"
                        aria-label={`Remove ${aud}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}

                  {/* Persona Input */}
                  <div className="flex items-center gap-1 flex-1 basis-[200px] min-w-0">
                    <input
                      type="text"
                      value={customAudienceInput}
                      onChange={(e) => setCustomAudienceInput(e.target.value)}
                      onKeyDown={handleKeyDownAudience}
                      placeholder={
                        currentAudience.length === 0
                          ? "Type target persona (e.g. Beginner PC builders) and press Add..."
                          : "Add another persona..."
                      }
                      className="text-xs bg-transparent border-0 px-2 py-1 focus:outline-none flex-1 min-w-0 text-foreground placeholder:text-muted-foreground/60"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleAddAudienceTag(customAudienceInput)}
                      disabled={!customAudienceInput.trim()}
                      className="h-7 px-2.5 text-xs text-primary hover:bg-primary/10 rounded-md cursor-pointer disabled:opacity-30"
                    >
                      <Plus size={13} className="mr-1" />
                      Add
                    </Button>
                  </div>
                </div>

                {/* Quick Add Suggested Personas */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-muted-foreground">
                  <span className="font-medium mr-1">Suggestions:</span>
                  {DEFAULT_AUDIENCE_SUGGESTIONS.map((sug) => {
                    const alreadyAdded = currentAudience.some(
                      (a) => a.toLowerCase() === sug.toLowerCase()
                    );
                    if (alreadyAdded) return null;
                    return (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => handleAddAudienceTag(sug)}
                        className="px-2 py-0.5 rounded-md bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/50 transition-colors cursor-pointer"
                      >
                        + {sug}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* The author's own material: the one thing the AI cannot supply */}
              <div className="space-y-2 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="author-input"
                    className="text-sm font-bold text-foreground flex items-center gap-2"
                  >
                    <PenLine size={15} className="text-primary" />
                    <span>Your Input</span>
                    <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                  </label>
                  <span className="text-[11px] text-muted-foreground">
                    {currentAuthorInput.length.toLocaleString("en-US")} / {MAX_AUTHOR_INPUT.toLocaleString("en-US")}
                  </span>
                </div>
                <p id="author-input-help" className="text-xs text-muted-foreground">
                  Facts you know or measured: numbers, prices, versions, error messages, common mistakes. Rough
                  notes in any language are fine. The article uses them as evidence, without &ldquo;I&rdquo;, and must not
                  add to them.
                </p>
                <textarea
                  id="author-input"
                  aria-describedby="author-input-help"
                  rows={5}
                  maxLength={MAX_AUTHOR_INPUT}
                  value={currentAuthorInput}
                  onChange={(e) => onUpdateField("authorInput", e.target.value)}
                  placeholder={
                    "DDR5-6000 32GB kit: 2,450,000đ (December 2026).\nCyberpunk at 1440p: 92 fps with DDR4-3200, 95 with DDR5-6000.\nCommon mistake: buying faster RAM before a better graphics card."
                  }
                  className="w-full text-sm bg-background border border-border/80 rounded-xl px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary resize-y"
                />
                {hasBlanks(currentAuthorInput) ? (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Replace each ___ with your own facts and delete lines that do not fit. The AI never sees
                    a line that still has ___.
                  </p>
                ) : (
                  currentAuthorInput.trim() && (
                    <p className="text-xs text-muted-foreground">
                      To base the angle below on your input, press &ldquo;Fill everything with AI&rdquo; again.
                      Your input stays, but the other fields are replaced.
                    </p>
                  )
                )}
              </div>

              {/* Angle: what makes this article worth reading */}
              <fieldset className="space-y-3 pt-4">
                <legend className="text-sm font-bold text-foreground flex items-center gap-2 float-left w-full">
                  <Lightbulb size={15} className="text-primary" />
                  <span>Angle</span>
                </legend>
                <p className="text-xs text-muted-foreground clear-both">
                  The article is built around this. The AI only suggests it, so check that the opinion is
                  really yours and the surprising fact is true.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {ANGLE_FIELDS.map(({ key, label, placeholder }) => (
                    <div key={key} className="space-y-1.5">
                      <label htmlFor={`angle-${key}`} className="text-xs font-semibold text-foreground">
                        {label}
                      </label>
                      <textarea
                        id={`angle-${key}`}
                        rows={3}
                        maxLength={500}
                        value={currentAngle[key]}
                        onChange={(e) =>
                          onUpdateField("angle", { ...currentAngle, [key]: e.target.value })
                        }
                        placeholder={placeholder}
                        className="w-full text-sm bg-background border border-border/80 rounded-xl px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary resize-y"
                      />
                    </div>
                  ))}
                </div>
              </fieldset>

              {/* Article structure */}
              <div className="space-y-2 pt-4">
                <label
                  htmlFor="format-select"
                  className="text-sm font-bold text-foreground flex items-center gap-2"
                >
                  <LayoutList size={15} className="text-primary" />
                  <span>Article Structure</span>
                </label>
                <div className="relative">
                  <select
                    id="format-select"
                    value={currentFormat}
                    onChange={(e) => onUpdateField("format", e.target.value as ArticleFormat)}
                    className="w-full text-sm bg-background border border-border/80 rounded-xl px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary appearance-none pr-8 cursor-pointer font-medium"
                  >
                    {FORMAT_OPTIONS.map(({ value }) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground">
                    ▼
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {FORMAT_OPTIONS.find(({ value }) => value === currentFormat)?.description}
                </p>
              </div>

              <WritingStyleToggle language={language} />

              {/* Field 2: Tone */}
              <div className="space-y-2 pt-4">
                <label
                  htmlFor="tone-select"
                  className="text-sm font-bold text-foreground flex items-center gap-2"
                >
                  <SlidersHorizontal size={15} className="text-primary" />
                  <span>Tone</span>
                </label>
                <div className="relative">
                  <select
                    id="tone-select"
                    value={currentTone}
                    onChange={(e) => onUpdateField("tone", e.target.value)}
                    className="w-full text-sm bg-background border border-border/80 rounded-xl px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary appearance-none pr-8 cursor-pointer font-medium"
                  >
                    {TONE_OPTIONS.map((tone) => (
                      <option key={tone} value={tone}>
                        {tone}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground">
                    ▼
                  </div>
                </div>
              </div>

              {/* Field 3: Length */}
              <div className="space-y-2 pt-4">
                <label
                  htmlFor="length-select"
                  className="text-sm font-bold text-foreground flex items-center gap-2"
                >
                  <Clock size={15} className="text-primary" />
                  <span>Length</span>
                </label>
                <div className="relative">
                  <select
                    id="length-select"
                    value={currentLength}
                    onChange={(e) => onUpdateField("length", e.target.value)}
                    className="w-full text-sm bg-background border border-border/80 rounded-xl px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary appearance-none pr-8 cursor-pointer font-medium"
                  >
                    {LENGTH_OPTIONS.map((len) => (
                      <option key={len} value={len}>
                        {len}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground">
                    ▼
                  </div>
                </div>
              </div>

              {/* Field 4: Category */}
              <div className="space-y-2 pt-4">
                <label
                  htmlFor="category-select"
                  className="text-sm font-bold text-foreground flex items-center gap-2"
                >
                  <Folder size={15} className="text-primary" />
                  <span>Category</span>
                </label>
                <div className="relative">
                  <select
                    id="category-select"
                    value={currentCategory}
                    onChange={(e) => onUpdateField("category", e.target.value)}
                    className="w-full text-sm bg-background border border-border/80 rounded-xl px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary appearance-none pr-8 cursor-pointer font-medium"
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground">
                    ▼
                  </div>
                </div>
              </div>

              {/* Field 5: Objective / Goal */}
              <div className="space-y-2 pt-4">
                <label
                  htmlFor="objective-select"
                  className="text-sm font-bold text-foreground flex items-center gap-2"
                >
                  <Tag size={15} className="text-primary" />
                  <span>Objective / Goal</span>
                </label>
                <div className="relative">
                  <select
                    id="objective-select"
                    value={currentObjective}
                    onChange={(e) => onUpdateField("objective", e.target.value)}
                    className="w-full text-sm bg-background border border-border/80 rounded-xl px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary appearance-none pr-8 cursor-pointer font-medium"
                  >
                    {OBJECTIVE_OPTIONS.map((obj) => (
                      <option key={obj} value={obj}>
                        {obj}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground">
                    ▼
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Action Footer Bar */}
          <div className="pt-6 border-t border-border flex items-center justify-between gap-4">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onBack}
              className="px-5 py-2.5 rounded-xl border-border/80 hover:bg-muted font-semibold text-foreground cursor-pointer"
            >
              <ArrowLeft size={16} className="mr-2" />
              <span>Back</span>
            </Button>

            <Button
              type="button"
              size="lg"
              onClick={onProceedToOutline}
              disabled={isLoadingBrief || currentAudience.length === 0}
              className="px-6 py-2.5 rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
            >
              <span>Generate Outline</span>
              <ArrowRight size={16} className="ml-2" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
