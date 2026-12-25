/** Same frame as the article page, so nothing moves when the article arrives. */
export default function PostDetailLoading() {
  return (
    <div
      aria-busy="true"
      className="mx-auto w-full max-w-[1092px] px-4 pt-8 md:px-6 min-[1100px]:px-8 motion-safe:animate-pulse"
    >
      <div className="mb-4 h-6 w-56 rounded-full bg-muted" />
      <div className="mb-3 h-10 w-11/12 rounded bg-muted md:h-12" />
      <div className="mb-6 h-10 w-7/12 rounded bg-muted md:h-12" />
      <div className="mb-6 h-5 w-9/12 rounded bg-muted" />
      <div className="mb-8 flex items-center gap-3 border-y border-border py-4">
        <div className="size-11 rounded-full bg-muted" />
        <div className="h-4 w-36 rounded bg-muted" />
      </div>
      <div className="aspect-[16/9] w-full rounded-xl bg-muted" />
      <div className="space-y-4 py-12 min-[1100px]:ml-[288px]">
        <div className="h-7 w-2/3 rounded bg-muted" />
        <div className="h-4 w-full rounded bg-muted" />
        <div className="h-4 w-11/12 rounded bg-muted" />
        <div className="h-4 w-full rounded bg-muted" />
        <div className="h-4 w-4/5 rounded bg-muted" />
      </div>
    </div>
  );
}
