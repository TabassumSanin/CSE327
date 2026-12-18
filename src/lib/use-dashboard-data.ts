"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type ClaimSummary, type ListingSummary } from "@/lib/api";

export interface DashboardData {
  listings: ListingSummary[];
  claims: ClaimSummary[];
  /** When the rows arrived, so safe times are judged against that moment. */
  loadedAt: number;
}

/** Loads the signed-in person's listings and claims, and again when the window regains focus. */
export function useDashboardData() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      api.get<ListingSummary[]>("/listings", { signal }),
      api.get<ClaimSummary[]>("/claims", { signal }),
    ])
      .then(([listings, claims]) => {
        if (signal.aborted) return;
        setError(null);
        setData({
          listings: Array.isArray(listings) ? listings : [],
          claims: Array.isArray(claims) ? claims : [],
          loadedAt: Date.now(),
        });
      })
      .catch((caught: unknown) => {
        if (!signal.aborted) setError(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  return { data, error, reload };
}
