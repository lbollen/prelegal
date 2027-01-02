"use client";

import dynamic from "next/dynamic";

// Client-only: the default effective date is the user's local "today", which
// would otherwise be frozen at build time in the prerendered page.
export const DocumentCreatorLoader = dynamic(
  () => import("./DocumentCreator").then((module) => module.DocumentCreator),
  { ssr: false, loading: () => <p>Loading…</p> },
);
