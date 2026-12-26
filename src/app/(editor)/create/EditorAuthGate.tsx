"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AuthenPage } from "@/components/authen/AuthenPage";
import { useTranslation } from "@/app/hook/useTranslation";
import { getToken } from "@/lib/api/axios";
import authenticationStore from "@/store/AuthenticationStore";
import { useLanguageStore } from "@/store/useLanguage";

export default function EditorAuthGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const isAuthenFormDisplay = authenticationStore(
    (state) => state.isAuthenFormDisplay,
  );
  const setIsAuthenFromDisplay = authenticationStore(
    (state) => state.setIsAuthenFromDisplay,
  );
  const setAuthenState = authenticationStore((state) => state.setState);
  const currentUserId = authenticationStore(
    (state) => state.currentUser._id,
  );

  // Other pages do this in the Header, which the editor does not have
  const initializeLang = useLanguageStore((state) => state.initializeLang);
  useEffect(() => initializeLang(), [initializeLang]);

  useEffect(() => {
    const hasToken = Boolean(getToken());
    setIsAuthenticated(hasToken);

    if (!hasToken) {
      setAuthenState(1);
      setIsAuthenFromDisplay(true);
    }
  }, [setAuthenState, setIsAuthenFromDisplay]);

  useEffect(() => {
    if (currentUserId && getToken()) {
      setIsAuthenticated(true);
    }
  }, [currentUserId]);

  if (isAuthenticated === null) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-editor-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-editor-accent border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <main
          aria-hidden={isAuthenFormDisplay || undefined}
          inert={isAuthenFormDisplay || undefined}
          className="flex min-h-dvh items-center justify-center bg-editor-bg px-4"
        >
          <section className="w-full max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-lg">
            <h1 className="text-xl font-semibold text-foreground">
              {t("component.authen.login.title")}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("editor.auth_required")}
            </p>
            <button
              type="button"
              onClick={() => {
                setAuthenState(1);
                setIsAuthenFromDisplay(true);
              }}
              className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {t("component.authen.login.signIn")}
            </button>
          </section>
        </main>
        {isAuthenFormDisplay && <AuthenPage />}
      </>
    );
  }

  return children;
}
