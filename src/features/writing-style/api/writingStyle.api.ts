import { api } from "@/lib/api/axios";

export type StyleLanguage = "en" | "vi";

export interface StyleExample {
  id: string;
  title: string;
  locale: StyleLanguage;
  preview: string;
}

export interface WritingStyle {
  enabled: boolean;
  maxPerLanguage: number;
  examples: StyleExample[];
}

type NewExample =
  | { locale: StyleLanguage; postId: string }
  | { locale: StyleLanguage; title?: string; text: string };

export const writingStyleApi = {
  get: () => api.get<WritingStyle>("/writing-style"),
  setEnabled: (enabled: boolean) => api.patch<WritingStyle>("/writing-style", { enabled }),
  listArticles: (locale: StyleLanguage) =>
    api.get<{ articles: { id: string; title: string }[] }>(`/writing-style/articles?locale=${locale}`),
  addExample: (example: NewExample) => api.post<WritingStyle>("/writing-style/examples", example),
  removeExample: (id: string) => api.delete<WritingStyle>(`/writing-style/examples/${id}`),
};
