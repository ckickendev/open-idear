import type { KeyboardEvent, SyntheticEvent } from "react";

/**
 * Makes a non-button element (a selectable card, a drop zone) usable from the
 * keyboard. Prefer a real <button>; use this when the element holds block
 * content or other controls.
 */
export function pressable<T extends HTMLElement = HTMLElement>(
  handler: ((event: any) => void) | undefined,
) {
  if (!handler) return {};
  return {
    role: "button" as const,
    tabIndex: 0,
    onClick: handler as (event: SyntheticEvent<T>) => void,
    onKeyDown: (event: KeyboardEvent<T>) => {
      // Keys pressed inside a nested control belong to that control.
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handler(event);
      }
    },
  };
}
