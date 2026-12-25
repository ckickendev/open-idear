import type { ImageSuggestion } from "@/features/ai-visual/types/aiVisual.types";
import type { ContentOutline } from "../types/contentStudio.types";

/** The outline's planned pictures as editor placeholders. Diagrams are left out: the writer draws them in the text. */
export function plannedImages(outline: Pick<ContentOutline, "sections">): ImageSuggestion[] {
  return outline.sections.flatMap(({ id, heading, visual }) =>
    !visual || visual.type === "diagram"
      ? []
      : [
          {
            id: `outline-${id}`,
            heading,
            searchQuery: visual.query || heading,
            imagePrompt: visual.description,
            alt: visual.description,
            visualType: visual.type === "photo" ? "illustration" : "screenshot",
            reason: visual.description,
            recommendedAction: "search",
          },
        ]
  );
}
