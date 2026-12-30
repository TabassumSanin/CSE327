/** Wording of the live in-app notifications. Pure functions only. */

import type { NotificationItem } from "./types";

type Wording = { title: string; message: (subject: string) => string };

const WORDING: Record<string, Wording> = {
  listing_approved: { title: "Donation approved", message: (food) => `${food} is now visible to recipients.` },
  listing_rejected: { title: "Donation rejected", message: (food) => `${food} was not approved. My Donations shows the reason.` },
  listing_cancelled: { title: "Donation withdrawn", message: (food) => `The donor withdrew ${food}. Your reservation was cancelled.` },
  claim_created: { title: "New reservation", message: (food) => `A recipient reserved ${food}.` },
  claim_confirmed: { title: "Reservation confirmed", message: (food) => `The recipient confirmed ${food}.` },
  claim_cancelled: { title: "Reservation cancelled", message: (food) => `The reservation for ${food} was cancelled.` },
  claim_expired: { title: "Reservation expired", message: (food) => `The hold on ${food} ended and the food was released.` },
  claim_completed: { title: "Collection completed", message: (food) => `${food} was collected.` },
  membership_approved: { title: "Organisation approved", message: (name) => `You can now reserve food for ${name}.` },
  membership_rejected: { title: "Organisation request rejected", message: (name) => `Your request to join ${name} was not approved.` },
};

export function notificationText(item: Pick<NotificationItem, "action" | "subject">, role: string) {
  const wording = WORDING[item.action];
  if (!wording) return { title: "Update", message: "Something changed on your account." };
  const subject = item.subject || (role === "donor" ? "Your food" : "Your request");
  return { title: wording.title, message: wording.message(subject) };
}
