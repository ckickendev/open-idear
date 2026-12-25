"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import { Toaster, toast } from "sonner";
import { useTranslation } from "@/app/hook/useTranslation";
import { takeFlashToast } from "@/lib/feedback";

/** The one toast outlet of the app. It follows the site theme and sits below the header. */
export function AppToaster() {
  const { resolvedTheme } = useTheme();
  const { t } = useTranslation();

  useEffect(() => {
    const messageKey = takeFlashToast();
    if (messageKey) toast.success(t(messageKey));
    // Only a full page load can leave a message behind
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Toaster
      richColors
      closeButton
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="top-right"
      offset={{ top: 76, right: 20 }}
      mobileOffset={{ top: 72, left: 12, right: 12 }}
      toastOptions={{
        duration: 4000,
        // An open dialog turns off the pointer for the rest of the page
        className: "font-sans pointer-events-auto",
      }}
    />
  );
}
