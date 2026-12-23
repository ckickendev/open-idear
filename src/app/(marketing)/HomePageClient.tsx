"use client";

import React from "react";
import loadingStore from "@/store/LoadingStore";
import { LoadingOverlay } from "@/components/composed/loading-overlay";

export default function HomePageClient({
  children,
}: {
  children: React.ReactNode;
}) {
  const isLoadingStore = loadingStore((state) => state.isLoading);

  return (
    <div className="relative min-h-screen">
      <LoadingOverlay isLoading={isLoadingStore} mode="fullscreen" />
      {children}
    </div>
  );
}
