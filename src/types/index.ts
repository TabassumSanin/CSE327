export type Role = "admin" | "donor" | "recipient";

export type DonationStatus =
  | "available"
  | "reserved"
  | "completed"
  | "pending-review"
  | "rejected"
  | "expired"
  | "cancelled";

export type VerificationStatus = "verified" | "needs-review" | "rejected";

export type ReservationStatus =
  | "provisional"
  | "awaiting"
  | "confirmed"
  | "declined"
  | "expired"
  | "in-progress"
  | "completed"
  | "cancelled";

export type FoodCategory =
  | "Prepared Food"
  | "Packaged Food"
  | "Produce"
  | "Bakery"
  | "Refrigerated"
  | "Frozen";

/**
 * Approved urgency vocabulary (SRS E16): demand urgency only.
 * Urgency is not a food-safety concept and never maps to a risk level.
 */
export type Urgency = "low" | "normal" | "high" | "urgent";

export type DemandStatus = "open" | "fulfilled" | "closed" | "expired";

export interface Demand {
  id: string;
  recipient: string;
  category: FoodCategory;
  quantity: number;
  unit: string;
  urgency: Urgency;
  dietaryNeeds: string;
  transport: "Van" | "Bike" | "On foot";
  pickupAddress: string;
  neededBy: string;
  status: DemandStatus;
  createdAt: string;
  expiresAt: string;
}

export type MatchStatus = "suggested" | "accepted" | "declined" | "expired";

export interface Match {
  id: string;
  donationId: string;
  foodName: string;
  donorName: string;
  demandId?: string;
  score: number;
  breakdown: { label: string; value: number }[];
  distanceKm: number;
  etaMinutes: number;
  status: MatchStatus;
  suggestedAt: string;
  expiresAt: string;
  note: string;
}

/**
 * Food-risk vocabulary (SRS E15). The four levels and their provisional score
 * bands are approved project policy (Stage 4B.1 D2): Low 0–33, Medium 34–66,
 * High 67–84, Critical 85–100. AI & QA confirmation of the mapping remains
 * pending (Appendix C, TBD-8).
 */
export type RiskLevelData = "low" | "medium" | "high" | "critical";

export interface DonationAssessment {
  source: "ai" | "rules";
  score: number;
  level: RiskLevelData;
  confidence: string;
  observations: string[];
  storageTip: string;
  assessedAt: string;
}

export interface DonorInfo {
  id: string;
  name: string;
  organization?: string;
  email: string;
  phone: string;
}

export interface Donation {
  id: string;
  name: string;
  category: FoodCategory;
  description: string;
  donor: DonorInfo;
  quantity: number;
  unit: string;
  availableQty: number;
  reservedQty: number;
  collectedQty: number;
  preparedAt: string;
  expiresAt: string;
  storage: string;
  temperature?: string;
  allergens: string[];
  photos: number;
  pickupLocation: string;
  pickupInstructions: string;
  transportation: string;
  status: DonationStatus;
  verification: VerificationStatus;
  flags: string[];
  reviewNotes?: string;
  infoRequestNote?: string;
  createdAt: string;
  /** Perishability Agent result. Absent means the listing is not AI-checked. */
  assessment?: DonationAssessment;
}

export interface ReservationEvent {
  title: string;
  description: string;
  time: string;
  done: boolean;
}

export interface Reservation {
  id: string;
  donationId: string;
  foodName: string;
  donorName: string;
  recipientName: string;
  quantity: number;
  unit: string;
  status: ReservationStatus;
  transport: string;
  createdAt: string;
  confirmationDate?: string;
  collectionDate?: string;
  collectionWindow: string;
  collectedQty?: number;
  /** Actual collected weight in kg when known (U14). Never estimated. */
  collectedWeightKg?: number;
  address: string;
  instructions: string;
  timeline: ReservationEvent[];
}

export interface AppUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  accountType: "Individual" | "Organization";
  organization?: string;
  location: string;
  status: "active" | "inactive" | "pending" | "rejected" | "under-review";
  joinedAt: string;
  documents: string[];
  applicantType?: "Donor" | "Recipient";
  avatarColor: string;
}

export interface Notification {
  id: string;
  audience: Role;
  type: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
}

export interface ActivityItem {
  id: string;
  title: string;
  message: string;
  time: string;
  kind: "donation" | "user" | "reservation" | "review";
}
