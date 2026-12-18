"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type ClaimSummary } from "@/lib/api";

/** Loads the claims the signed-in person may see, and again when the window regains focus. */
export function useClaims() {
  const [claims, setClaims] = useState<ClaimSummary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<ClaimSummary[]>("/claims", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setError(null);
        setClaims(Array.isArray(data) ? data : []);
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  return { claims, error, reload };
}
