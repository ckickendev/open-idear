"use client";

import { AlertDialog } from "radix-ui";
import { AlertTriangle } from "lucide-react";
import { create } from "zustand";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/app/hook/useTranslation";

interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Use "danger" for actions that delete or revoke something. */
  variant?: "danger" | "default";
}

interface ConfirmState {
  options: ConfirmOptions | null;
  resolve: ((confirmed: boolean) => void) | null;
}

const useConfirmStore = create<ConfirmState>(() => ({
  options: null,
  resolve: null,
}));

/**
 * Accessible replacement for window.confirm().
 *
 * @example if (!(await confirmAction({ title: "Delete lesson?", variant: "danger" }))) return;
 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  useConfirmStore.getState().resolve?.(false);
  return new Promise((resolve) => {
    useConfirmStore.setState({ options, resolve });
  });
}

function settle(confirmed: boolean) {
  useConfirmStore.getState().resolve?.(confirmed);
  useConfirmStore.setState({ options: null, resolve: null });
}

/** Mounted once in Providers. */
export function ConfirmHost() {
  const options = useConfirmStore((state) => state.options);
  const { t } = useTranslation();
  const isDanger = options?.variant === "danger";

  return (
    <AlertDialog.Root
      open={!!options}
      onOpenChange={(open) => {
        if (!open) settle(false);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[300] bg-black/50 animate-in fade-in-0 duration-150" />
        <AlertDialog.Content
          onEscapeKeyDown={(event) => event.stopPropagation()}
          className="fixed top-1/2 left-1/2 z-[300] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-6 shadow-xl animate-in fade-in-0 zoom-in-95 duration-150"
        >
          <div className="flex gap-4">
            <div
              className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                isDanger ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
              }`}
            >
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <AlertDialog.Title className="text-base font-semibold text-foreground [overflow-wrap:anywhere]">
                {options?.title}
              </AlertDialog.Title>
              <AlertDialog.Description
                className={options?.message ? "mt-1.5 text-sm leading-relaxed text-muted-foreground" : "sr-only"}
              >
                {options?.message || options?.title}
              </AlertDialog.Description>
            </div>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <AlertDialog.Cancel asChild>
              <Button variant="outline" size="lg">
                {options?.cancelLabel || t("a11y.cancel")}
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button
                variant={isDanger ? "destructive" : "default"}
                size="lg"
                onClick={() => settle(true)}
              >
                {options?.confirmLabel || t("a11y.confirm")}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
