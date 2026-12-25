import { ConfirmHost } from "@/components/common/ConfirmHost";
import { ThemeProvider } from "./theme-provider";
import { QueryProvider } from "./query-provider";
import { AppToaster } from "@/components/common/AppToaster";

/**
 * Composed provider tree for the entire application.
 * Mounted once in the root layout.
 *
 * Order matters:
 * 1. ThemeProvider — must wrap everything for CSS variable resolution
 * 2. QueryProvider — TanStack Query client for data fetching & caching
 * 3. AppToaster — global toast notifications (replaces AlertStore + Toast + Notification)
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <QueryProvider>
        {children}
        <ConfirmHost />
        <AppToaster />
      </QueryProvider>
    </ThemeProvider>
  );
}
