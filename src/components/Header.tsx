"use client";
import { ENV } from "@/api/const";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Profile from "@/features/users/components/Profile";
import axios from "axios";
import { getHeadersToken, getToken, removeToken } from "@/lib/api/axios";
import authenticationStore from "@/store/AuthenticationStore";
import cartStore from "@/store/CartStore";

import { useTranslation } from "@/app/hook/useTranslation";
import LanguageSelector from "./LanguageSelector";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguageStore } from "@/store/useLanguage";
import Image from "next/image";
import { Menu, ShoppingCart, BookOpen, Search, X } from "lucide-react";
import { HeaderSearchDropdown } from "@/features/search/components/HeaderSearchDropdown";

// Loaded when opened, so pages do not ship the forms and the search palette
const AuthenPage = dynamic(
  () => import("./authen/AuthenPage").then((m) => m.AuthenPage),
  { ssr: false },
);
const CommandPalette = dynamic(
  () =>
    import("@/features/search/components/CommandPalette").then(
      (m) => m.CommandPalette,
    ),
  { ssr: false },
);

export default function Header() {
  const router = useRouter();
  const { t } = useTranslation();
  const [headerSearch, setHeaderSearch] = useState("");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const isAuthenFormDisplay = authenticationStore(
    (state) => state.isAuthenFormDisplay,
  );
  const setIsAuthenFromDisplay = authenticationStore(
    (state) => state.setIsAuthenFromDisplay,
  );
  const setStateAuthen = authenticationStore((state) => state.setState);

  const currentUser = authenticationStore((state) => state.currentUser);
  const setCurrentUser = authenticationStore((state) => state.setCurrentUser);

  const { itemCount, fetchCart } = cartStore();

  const initializeLang = useLanguageStore((state) => state.initializeLang);

  useEffect(() => {
    initializeLang(); // initialize from localStorage on mount
  }, []);

  useEffect(() => {
    const fetchUser = async () => {
      const token = getToken();

      if (token && !currentUser?._id) {
        try {
          const headers = getHeadersToken();

          const res = await axios.get(
            `${ENV.ROOT_API}/auth/getProfile`,
            { headers },
          );
          if (res.status === 200 && res.data?.userInfo) {
            setCurrentUser(res.data.userInfo);
          }
        } catch (error: any) {
          console.warn("[Header] Failed to fetch profile:", error?.message);
          // If token is invalid or expired (401 or 403), remove it so subsequent calls don't keep failing
          if (error?.response?.status === 401 || error?.response?.status === 403) {
            removeToken();
          }
        }
      }
    };
    fetchUser();
  }, [currentUser._id]);

  // Fetch cart when user is logged in
  useEffect(() => {
    if (currentUser?._id) {
      fetchCart();
    }
  }, [currentUser?._id]);

  // Global shortcut listener for ⌘K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <header className="flex border-b border-border min-h-16 py-2 px-3 sm:px-8 bg-background/95 backdrop-blur-md tracking-wide relative z-50">
      <div className="flex flex-row items-center justify-between gap-2 sm:gap-4 max-w-screen-xl mx-auto w-full">
        {/* Brand & Navigation */}
        <div className="flex items-center gap-4 lg:gap-8 shrink-0">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            {process.env.NEXT_PUBLIC_CLOUDINARY_LOGO_URL && (
              <Image
                src={process.env.NEXT_PUBLIC_CLOUDINARY_LOGO_URL}
                alt="OpenIdear logo"
                width={40}
                height={40}
                className="w-9 h-9 sm:w-10 sm:h-10 object-contain transition-transform group-hover:scale-105"
                priority
              />
            )}
            <span className="hidden min-[480px]:flex text-xl sm:text-2xl font-bold text-foreground items-baseline tracking-tight">
              <span className="text-primary">Open</span>
              <span>IdeaR</span>
            </span>
          </Link>

          <nav aria-label="Main" className="hidden md:flex items-center gap-1">
            <Link
              href="/courses"
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-all duration-200 px-3 py-1.5 rounded-lg hover:bg-accent/60 whitespace-nowrap"
            >
              {t("component.header.course")}
            </Link>
            <Link
              href="/shop"
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-all duration-200 px-3 py-1.5 rounded-lg hover:bg-accent/60 whitespace-nowrap"
            >
              {t("searchUi.shop")}
            </Link>
          </nav>
        </div>

        {/* Search, User Controls, Language Selector */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-3 flex-1 min-w-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setIsDropdownOpen(false);
              const term = headerSearch.trim();
              if (term) {
                router.push(`/search?q=${encodeURIComponent(term)}`);
              } else {
                router.push("/search");
              }
            }}
            className="relative hidden sm:flex flex-row w-[200px] md:w-[260px] shrink min-w-[140px]"
          >
            <input
              className="pr-16 input h-10 w-full rounded-lg pl-3 border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-colors text-sm [&::-webkit-search-cancel-button]:hidden"
              type="search"
              aria-label={t("component.header.search")}
              name="q"
              value={headerSearch}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setHeaderSearch(e.target.value);
                setIsDropdownOpen(true);
              }}
              placeholder={t("component.header.search")}
            />

            <div className="absolute top-0 right-0 h-full flex items-center pr-2 gap-1 text-muted-foreground">
              <button
                type="button"
                onClick={() => setIsCommandPaletteOpen(true)}
                className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-2xs font-mono font-semibold text-muted-foreground bg-muted hover:bg-accent hover:text-foreground border border-border rounded transition-colors cursor-pointer"
                title={`${t("searchUi.openPalette")} (⌘K)`}
                aria-label={t("searchUi.openPalette")}
              >
                ⌘K
              </button>
              <button
                type="submit"
                className="p-1 hover:text-foreground transition-colors cursor-pointer"
              >
                <span className="sr-only">{t("component.header.search")}</span>
                <Search size={16} aria-hidden="true" />
              </button>
            </div>

            {/* Live Quick-Search Flyout Dropdown */}
            <HeaderSearchDropdown
              query={headerSearch}
              isOpen={isDropdownOpen}
              onClose={() => setIsDropdownOpen(false)}
              onSelect={() => setIsDropdownOpen(false)}
            />
          </form>

          {/* Phones open the full-screen palette instead of a squeezed input */}
          <button
            type="button"
            onClick={() => setIsCommandPaletteOpen(true)}
            aria-label={t("component.header.search")}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:hidden"
          >
            <Search size={20} />
          </button>

          {/* My Learning Link (only when logged in) */}
          {currentUser?._id && (
            <Link
              href="/my-learning"
              className="hidden md:flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap px-2.5 py-1.5 rounded-lg hover:bg-accent/50 shrink-0"
              title={t("component.header.myLearningTooltip")}
            >
              <BookOpen size={16} />
              <span>{t("component.header.myLearning")}</span>
            </Link>
          )}

          {/* Cart Icon (only when logged in) */}
          {currentUser?._id && (
            <Link
              href="/checkout"
              className="relative p-2 text-muted-foreground hover:text-foreground transition-colors rounded-lg hover:bg-accent/50 shrink-0"
              title={t("component.header.cartTooltip")}
            >
              <ShoppingCart size={20} />
              {itemCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-primary text-primary-foreground text-2xs font-bold rounded-full flex items-center justify-center leading-none">
                  {itemCount > 9 ? "9+" : itemCount}
                </span>
              )}
            </Link>
          )}

          {currentUser?._id ? (
            <div className="shrink-0">
              <Profile />
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                className="hidden min-[400px]:inline-flex h-10 cursor-pointer items-center rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent whitespace-nowrap"
                onClick={() => {
                  setIsAuthenFromDisplay(true);
                  setStateAuthen(1);
                }}
              >
                {t("component.header.login")}
              </button>
              <button
                type="button"
                className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
                onClick={() => {
                  setIsAuthenFromDisplay(true);
                  setStateAuthen(2);
                }}
              >
                {t("component.header.getstarted")}
              </button>
            </div>
          )}

          <div className="shrink-0">
            <LanguageSelector />
          </div>

          <button
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-nav"
            aria-label={isMenuOpen ? t("a11y.close") : t("a11y.openMenu")}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent md:hidden"
          >
            {isMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {isAuthenFormDisplay && <AuthenPage />}
      </div>

      {isMenuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Main"
          onClick={() => setIsMenuOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setIsMenuOpen(false);
          }}
          className="absolute inset-x-0 top-full border-b border-border bg-background p-3 shadow-lg animate-in fade-in-0 slide-in-from-top-1 duration-150 md:hidden"
        >
          {[
            { href: "/courses", label: t("component.header.course") },
            { href: "/shop", label: t("searchUi.shop") },
            { href: "/recently-post", label: t("searchUi.posts") },
            ...(currentUser?._id
              ? [{ href: "/my-learning", label: t("component.header.myLearning") }]
              : []),
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex h-12 items-center rounded-lg px-3 text-base font-medium text-foreground transition-colors hover:bg-accent"
            >
              {item.label}
            </Link>
          ))}
          {!currentUser?._id && (
            <button
              type="button"
              onClick={() => {
                setIsAuthenFromDisplay(true);
                setStateAuthen(1);
              }}
              className="flex h-12 w-full items-center rounded-lg px-3 text-left text-base font-medium text-primary transition-colors hover:bg-accent min-[400px]:hidden"
            >
              {t("component.header.login")}
            </button>
          )}
        </nav>
      )}

      {isCommandPaletteOpen && (
        <CommandPalette
          isOpen
          onClose={() => setIsCommandPaletteOpen(false)}
        />
      )}
    </header>
  );
}
