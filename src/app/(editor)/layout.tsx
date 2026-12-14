/**
 * Editor layout — minimal chrome for content creation.
 * No Header/Footer. The editor page renders its own EditorHeader.
 * Uses editor-bg token for the background.
 *
 * The create page gates the client-side editor on an access token because
 * authentication tokens are currently stored in localStorage.
 */
export default async function EditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-editor-bg w-full max-w-full overflow-x-hidden">
      {children}
    </div>
  );
}
