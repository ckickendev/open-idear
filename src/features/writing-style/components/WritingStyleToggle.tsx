"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Feather } from "lucide-react";
import { toast } from "sonner";
import {
  writingStyleApi,
  type StyleLanguage,
  type WritingStyle,
} from "../api/writingStyle.api";

/** Shows whether the next article follows the author's saved style, and turns it on or off. */
export function WritingStyleToggle({ language }: { language: StyleLanguage }) {
  const [style, setStyle] = useState<WritingStyle | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () =>
      writingStyleApi.get().then((res) => {
        if (active && res.success) setStyle(res.data);
      });
    load();
    // Examples are added in another tab, so refresh when the author comes back
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, []);

  if (!style) return null;

  const count = style.examples.filter((example) => example.locale === language).length;
  const languageName = language === "vi" ? "Vietnamese" : "English";

  const toggle = async (enabled: boolean) => {
    setBusy(true);
    const res = await writingStyleApi.setEnabled(enabled);
    setBusy(false);
    if (res.success) {
      setStyle(res.data);
      toast.success(enabled ? "The AI will write in your style" : "Your style is off");
    } else toast.error(res.message || "Could not save the change");
  };

  return (
    <div className="space-y-2 pt-4">
      <p className="text-sm font-bold text-foreground flex items-center gap-2">
        <Feather size={15} className="text-primary" />
        <span>Your Style</span>
      </p>
      {count > 0 && (
        <label className="flex items-center gap-2.5 text-sm text-foreground cursor-pointer w-fit">
          <input
            type="checkbox"
            checked={style.enabled}
            disabled={busy}
            onChange={(e) => toggle(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
          Write in my style ({count} {languageName} {count === 1 ? "example" : "examples"})
        </label>
      )}
      <p className="text-xs text-muted-foreground">
        {count === 0 && `No ${languageName} examples yet, so the AI uses its general voice. `}
        <Link
          href="/profile/settings#writing-style"
          target="_blank"
          className="font-medium text-primary underline underline-offset-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {count === 0 ? "Add articles you like" : "Manage examples"}
        </Link>
      </p>
    </div>
  );
}
