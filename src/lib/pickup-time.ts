const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  bn: ["জানু", "ফেব", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্ট", "অক্টো", "নভে", "ডিসে"],
};

/**
 * "Dec 18, 8:00 PM" in every browser. Intl is not used here because Safari and
 * Node write this date differently, which React reports as a hydration error.
 */
export function formatPickup(value: string, language: "en" | "bn") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const month = MONTHS[language][date.getMonth()];
  const day = String(date.getDate());
  const hours = date.getHours();
  const time = `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
  if (language === "en") return `${month} ${day}, ${time}`;
  return `${day} ${month}, ${time}`.replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[Number(digit)]);
}
