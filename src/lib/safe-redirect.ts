/**
 * Decides where to send someone after sign-in.
 *
 * The `next` query parameter is attacker-controlled, so it is only honoured
 * when it is a same-site path inside the signed-in user's own area, such as
 * `/recipient/available-food`. Anything else (another host, a
 * protocol-relative URL, a backslash trick, another role's area) falls back to
 * the user's dashboard.
 */

export function isSafeRelativePath(value: string | null | undefined): value is string {
  if (!value) return false;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return false;
  if (value.includes("\\") || value.includes("://")) return false;
  // Control characters and whitespace have no place in an in-app path.
  return !/[\u0000-\u001F\u007F\s]/.test(value);
}

export function dashboardFor(role: string): string {
  return `/${role}/dashboard`;
}

export function postSignInPath(role: string, next: string | null | undefined): string {
  if (isSafeRelativePath(next) && next.startsWith(`/${role}/`)) return next;
  return dashboardFor(role);
}
