"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  writingStyleApi,
  type StyleLanguage,
  type WritingStyle,
} from "../api/writingStyle.api";

const LANGUAGES: { value: StyleLanguage; label: string }[] = [
  { value: "en", label: "English" },
  { value: "vi", label: "Vietnamese" },
];
const MIN_TEXT_LENGTH = 600;

const fieldClass =
  "w-full px-3.5 py-2.5 text-sm bg-background border border-border rounded-xl text-foreground placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const buttonClass =
  "px-5 py-2.5 text-sm font-medium rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function WritingStyleSettings() {
  const [style, setStyle] = useState<WritingStyle | null>(null);
  const [loadError, setLoadError] = useState("");
  const [language, setLanguage] = useState<StyleLanguage>("en");
  const [articles, setArticles] = useState<{ id: string; title: string }[]>([]);
  const [postId, setPostId] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    writingStyleApi.get().then((res) => {
      if (!active) return;
      if (res.success) setStyle(res.data);
      else setLoadError(res.message || "Could not load your writing style.");
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    writingStyleApi.listArticles(language).then((res) => {
      if (active) setArticles(res.success ? res.data.articles : []);
    });
    return () => {
      active = false;
    };
  }, [language]);

  const save = async (
    request: ReturnType<typeof writingStyleApi.get>,
    failure: string,
  ): Promise<boolean> => {
    setBusy(true);
    const res = await request;
    setBusy(false);
    if (!res.success) {
      toast.error(res.message || failure);
      return false;
    }
    setStyle(res.data);
    return true;
  };

  const addArticle = async () => {
    if (await save(writingStyleApi.addExample({ locale: language, postId }), "Could not add the example")) {
      setPostId("");
      toast.success("Example added");
    }
  };

  const addText = async () => {
    const example = { locale: language, title: title.trim() || undefined, text };
    if (await save(writingStyleApi.addExample(example), "Could not add the example")) {
      setTitle("");
      setText("");
      toast.success("Example added");
    }
  };

  if (loadError) return <p className="text-sm text-red-500">{loadError}</p>;
  if (!style) return <p className="text-sm text-muted-foreground">Loading...</p>;

  const examples = style.examples.filter((example) => example.locale === language);
  const isFull = examples.length >= style.maxPerLanguage;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Save two or three articles that sound the way you want. The AI follows their tone and rhythm when
        it writes in the same language. It is told not to reuse their facts, stories or sentences. Articles
        you wrote yourself work best.
      </p>

      <label className="flex items-center gap-2.5 text-sm font-medium text-foreground cursor-pointer w-fit">
        <input
          type="checkbox"
          checked={style.enabled}
          disabled={busy}
          onChange={async (e) => {
            const enabled = e.target.checked;
            if (await save(writingStyleApi.setEnabled(enabled), "Could not save the change")) {
              toast.success(enabled ? "The AI will write in your style" : "Your style is off");
            }
          }}
          className="h-4 w-4 accent-blue-600"
        />
        Write in my style
      </label>

      <div role="group" aria-label="Language of the examples" className="flex gap-2">
        {LANGUAGES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={language === value}
            onClick={() => {
              setLanguage(value);
              setPostId("");
            }}
            className={`px-4 py-2 text-sm font-medium rounded-xl border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              language === value
                ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                : "border-border text-muted-foreground hover:bg-accent"
            }`}
          >
            {label} ({style.examples.filter((example) => example.locale === value).length}/{style.maxPerLanguage})
          </button>
        ))}
      </div>

      {examples.length > 0 && (
        <ul className="space-y-2">
          {examples.map((example) => (
            <li key={example.id} className="flex items-start gap-3 p-4 rounded-xl border border-border">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">{example.title}</p>
                <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{example.preview}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (await save(writingStyleApi.removeExample(example.id), "Could not remove the example")) {
                    toast.success("Example removed");
                  }
                }}
                aria-label={`Remove ${example.title}`}
                className="p-2 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-accent transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {isFull ? (
        <p className="text-sm text-muted-foreground">
          You have {style.maxPerLanguage} examples in this language. Remove one to add another.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="style-article" className="text-sm font-medium text-foreground">
              Choose one of your articles
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                id="style-article"
                value={postId}
                onChange={(e) => setPostId(e.target.value)}
                className={`${fieldClass} sm:flex-1 min-w-0`}
              >
                <option value="">{articles.length ? "Select an article" : "No articles in this language"}</option>
                {articles.map((article) => (
                  <option key={article.id} value={article.id}>
                    {article.title}
                  </option>
                ))}
              </select>
              <button type="button" onClick={addArticle} disabled={busy || !postId} className={buttonClass}>
                Add
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="style-text" className="text-sm font-medium text-foreground">
              Or paste a text you like
            </label>
            <input
              type="text"
              value={title}
              maxLength={200}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Name of the pasted text"
              placeholder="Name (optional)"
              className={fieldClass}
            />
            <textarea
              id="style-text"
              rows={6}
              value={text}
              maxLength={100000}
              onChange={(e) => setText(e.target.value)}
              placeholder={`At least ${MIN_TEXT_LENGTH} characters. Keep the paragraph breaks, because they are part of the style.`}
              className={`${fieldClass} resize-y`}
            />
            <button
              type="button"
              onClick={addText}
              disabled={busy || text.trim().length < MIN_TEXT_LENGTH}
              className={buttonClass}
            >
              Add text
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
