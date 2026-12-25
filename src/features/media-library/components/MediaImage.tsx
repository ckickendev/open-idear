"use client";

import React, { useState } from "react";
import { ImageOff } from "lucide-react";
import type { MediaAsset } from "../types/mediaLibrary.types";

interface MediaImageProps {
  media: MediaAsset;
  /** Which copies to try, best first. The original is always the last resort. */
  prefer: (keyof MediaAsset["urls"])[];
  alt: string;
  className?: string;
  /** Called when no copy of the image can be loaded */
  onUnavailable?: () => void;
}

/** Shows an asset, trying its other copies when one no longer loads. */
export function MediaImage({ media, prefer, alt, className, onUnavailable }: MediaImageProps) {
  const sources = [
    ...new Set([...prefer, "original" as const].map((key) => media.urls[key]).filter(Boolean)),
  ];
  const [failed, setFailed] = useState(0);
  const src = sources[failed];

  if (!src) {
    return (
      <div className="flex h-full min-h-10 w-full flex-col items-center justify-center gap-1.5 bg-muted/50 p-2 text-center text-muted-foreground">
        <ImageOff size={18} aria-hidden="true" />
        <span className="sr-only">Image unavailable: {alt}</span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => {
        setFailed(failed + 1);
        if (failed + 1 >= sources.length) onUnavailable?.();
      }}
    />
  );
}
