/**
 * The app's backend client, wired to the Supabase session and to
 * NEXT_PUBLIC_API_ORIGIN (default http://localhost:8000, as in src/lib/auth.ts).
 */

import { createApiClient } from "./client";
import { currentAccessToken } from "@/lib/supabase";

export const api = createApiClient({
  origin: process.env.NEXT_PUBLIC_API_ORIGIN ?? "",
  getAccessToken: currentAccessToken,
});

export { ApiError, API_ERROR_MESSAGES, type ApiErrorKind } from "./client";
export type { AdminClaim, AdminDonation, AdminOverview, AdminReport, AdminUser, AppRole, ClaimSummary, DemandSummary, JoinableOrganisation, ListingSummary, MeResponse, NotificationItem, PendingListing, PendingMembership, PickupCode, PickupDetails, SuggestedMatch } from "./types";
