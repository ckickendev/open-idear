"use client";

import { useState, useRef, useEffect } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useLanguageStore } from "@/store/useLanguage";

const LanguageSelector = () => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();

  const lang = useLanguageStore((store) => store.lang) as "vi" | "en";
  const alternateUrls = useLanguageStore((store) => store.alternateUrls);
  const setLang = useLanguageStore((store) => store.setLang);

  const languages = {
    vi: {
      code: "vi",
      name: "Tiếng Việt",
    },
    en: {
      code: "en",
      name: "English",
    },
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: any) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLanguageSelect = (langKey: "vi" | "en") => {
    setLang(langKey);
    setIsOpen(false);

    // 1. If an explicit alternate URL exists for this article, navigate directly
    if (alternateUrls && alternateUrls[langKey]) {
      router.push(alternateUrls[langKey]);
      return;
    }

    // 2. Otherwise navigate to corresponding localized route
    if (langKey === "vi") {
      if (pathname === "/") {
        router.push("/vi");
      } else if (!pathname.startsWith("/vi")) {
        if (pathname.startsWith("/post/")) {
          router.push(`/vi${pathname}`);
        } else {
          router.push("/vi");
        }
      }
    } else {
      if (pathname === "/vi") {
        router.push("/");
      } else if (pathname.startsWith("/vi/")) {
        const enPath = pathname.replace(/^\/vi/, "");
        router.push(enPath || "/");
      }
    }
  };

  const currentLang = languages[lang] || languages.en;

  return (
    <div
      className="relative"
      ref={dropdownRef}
      onKeyDown={(event) => {
        if (event.key === "Escape") setIsOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Language: ${currentLang.name}`}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        <Globe className="size-4" aria-hidden="true" />
        <span className="uppercase">{currentLang.code}</span>
        <ChevronDown
          aria-hidden="true"
          className={`size-3.5 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute top-full right-0 z-50 mt-2 w-44 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg animate-in fade-in-0 zoom-in-95 duration-150"
        >
          {Object.entries(languages).map(([key, language]) => {
            const isSelected = lang === key;
            return (
              <button
                key={key}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => handleLanguageSelect(key as "vi" | "en")}
                className={`flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium transition-colors hover:bg-accent ${
                  isSelected ? "text-primary" : "text-foreground"
                }`}
              >
                <span className="flex-1">{language.name}</span>
                {isSelected && <Check className="size-4" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LanguageSelector;
