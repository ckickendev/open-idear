import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface SectionHeaderProps {
  title: string;
  description?: string;
  /** "See all" link on the right */
  href?: string;
  linkLabel?: string;
  /** Extra controls placed before the link */
  children?: React.ReactNode;
}

/** The one heading style for every section of the home and article pages. */
export default function SectionHeader({
  title,
  description,
  href,
  linkLabel,
  children,
}: SectionHeaderProps) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {children}
        {href && linkLabel && (
          <Link
            href={href}
            className="group inline-flex min-h-9 items-center gap-0.5 rounded-md text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {linkLabel}
            <ChevronRight
              size={16}
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        )}
      </div>
    </div>
  );
}
