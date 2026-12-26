export default function SeriesDetailLoading() {
  return (
    <div className="motion-safe:animate-pulse bg-background" aria-hidden="true">
      <div className="border-b border-border/60 bg-muted/40">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_26rem] lg:items-center lg:gap-14 lg:px-8 lg:py-12">
          <div className="space-y-4">
            <div className="h-4 w-40 rounded bg-muted" />
            <div className="h-10 w-3/4 rounded bg-muted" />
            <div className="h-4 w-1/3 rounded bg-muted" />
            <div className="h-11 w-36 rounded-lg bg-muted" />
          </div>
          <div className="aspect-[16/10] rounded-xl bg-muted max-lg:order-first max-sm:aspect-video" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="mb-5 h-7 w-48 rounded bg-muted" />
        <div className="max-w-4xl divide-y divide-border/60 border-y border-border/60">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex items-center gap-5 py-3 sm:px-3">
              <div className="size-6 rounded bg-muted" />
              <div className="aspect-[16/10] w-24 rounded-lg bg-muted sm:w-36" />
              <div className="h-4 flex-1 rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
