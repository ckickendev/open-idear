/** Lower case without Vietnamese marks, so "dau tu" finds "Đầu tư". */
export function foldText(value?: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}
