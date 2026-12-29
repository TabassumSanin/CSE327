export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function daysUntil(value: string) {
  if (!value.trim()) return Number.NaN;

  const target = new Date(value);
  if (Number.isNaN(target.getTime())) return Number.NaN;

  const now = new Date();
  const targetDay = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  return Math.round((targetDay - today) / 86400000);
}

export function isValidDate(value: string): boolean {
  if (!value.trim()) return false;

  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

export function isExpired(value: string, now: Date = new Date()): boolean {
  if (!isValidDate(value)) return true;

  const date = new Date(value);
  return date.getTime() <= now.getTime();
}

export function getExpiryLabel(value: string): string {
  if (!isValidDate(value)) return "Expiry unknown";

  const days = daysUntil(value);
  if (Number.isNaN(days)) return "Expiry unknown";

  if (isExpired(value)) return "Expired";
  if (days === 0) return "Expires today";
  if (days === 1) return "1 day left";
  return `${days} days left`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const categoryImageSlugs: Record<string, string> = {
  "Prepared Food": "prepared",
  "Packaged Food": "packaged",
  Produce: "produce",
  Bakery: "bakery",
  Refrigerated: "refrigerated",
  Frozen: "frozen",
};

const categoryImageJpgs: Record<string, string> = {
  "Prepared Food": "/images/food-prepared.jpg",
  "Packaged Food": "/images/food-packaged.jpg",
  Produce: "/images/food-produce.jpg",
  Bakery: "/images/food-bakery.jpg",
  Refrigerated: "/images/food-refrigerated.jpg",
  Frozen: "/images/food-frozen.jpg",
  // Labels of the live database categories (CATEGORY_LABELS in lib/api/listings.ts).
  "Cooked meals": "/images/food-prepared.jpg",
  "Packaged food": "/images/food-packaged.jpg",
  "Raw produce": "/images/food-produce.jpg",
  Beverages: "/images/food-refrigerated.jpg",
};

/** A drawing for a missing or new category, so no picture is ever broken. */
const DEFAULT_CATEGORY_IMAGE = "/images/food-packaged.svg";

export function categorySlug(category: string) {
  return categoryImageSlugs[category] ?? category.toLowerCase().replace(/\s+/g, "-");
}

export function categoryImageSrc(category: string) {
  return categoryImageJpgs[category] ?? DEFAULT_CATEGORY_IMAGE;
}
