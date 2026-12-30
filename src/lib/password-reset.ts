/**
 * Password reset through Supabase Auth: ask for the email, open the link, save
 * the new password. The pages only show what these functions answer.
 *
 * The answer to "send me a link" is the same for every address, so the page
 * does not say who has an account.
 */

import type { AuthError, SupabaseClient } from "@supabase/supabase-js";

type Auth = Pick<
  SupabaseClient["auth"],
  "resetPasswordForEmail" | "exchangeCodeForSession" | "updateUser" | "signOut"
>;

export type ResetResult = { ok: true } | { ok: false; message: string };

export const RESET_PATH = "/reset-password";
export const MIN_PASSWORD_LENGTH = 8;
/** Supabase stores a bcrypt hash, which reads at most 72 bytes. */
const MAX_PASSWORD_BYTES = 72;

export const LINK_SENT =
  "If this email has an account, we sent a link to it. It can take a few minutes. Open the link in this same browser.";
export const LINK_INVALID =
  "This link is not valid any more. It may be old or already used, or it was opened in another browser. Please ask for a new one.";
const UNREACHABLE = "The sign-in service could not be reached. Check your connection and try again.";
const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
const NOT_SAVED = "The new password could not be saved. Please ask for a new link and try again.";

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export interface PasswordErrors {
  password?: string;
  confirm?: string;
}

export function checkNewPassword(password: string, confirm: string): PasswordErrors {
  const errors: PasswordErrors = {};
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  } else if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    errors.password = "This password is too long.";
  }
  if (confirm !== password) errors.confirm = "The two passwords are not the same.";
  return errors;
}

function isUnreachable(error: AuthError): boolean {
  return !error.status || error.name === "AuthRetryableFetchError";
}

export async function requestReset(auth: Auth, email: string, origin: string): Promise<ResetResult> {
  const { error } = await auth.resetPasswordForEmail(email.trim(), {
    redirectTo: new URL(RESET_PATH, origin).toString(),
  });
  if (!error) return { ok: true };
  if (isUnreachable(error)) return { ok: false, message: UNREACHABLE };
  // This limit counts requests from one address on the internet, not accounts.
  if (error.code === "over_request_rate_limit") return { ok: false, message: TOO_MANY };
  // Every other error (email limit, address not allowed) can depend on whether
  // the account exists, so it gets the same answer as success.
  return { ok: true };
}

/** Uses the one-time code in the link. Only a password-reset code is accepted. */
export async function openResetLink(auth: Auth, code: string | null): Promise<ResetResult> {
  if (!code) return { ok: false, message: LINK_INVALID };
  const { data, error } = await auth.exchangeCodeForSession(code);
  if (error) return { ok: false, message: isUnreachable(error) ? UNREACHABLE : LINK_INVALID };
  if ((data as { redirectType?: string | null }).redirectType !== "recovery") {
    await auth.signOut({ scope: "local" });
    return { ok: false, message: LINK_INVALID };
  }
  return { ok: true };
}

/** Saves the password, then signs out everywhere so old sessions stop working. */
export async function saveNewPassword(auth: Auth, password: string): Promise<ResetResult> {
  const { error } = await auth.updateUser({ password });
  if (error) {
    if (isUnreachable(error)) return { ok: false, message: UNREACHABLE };
    if (error.status === 429) return { ok: false, message: TOO_MANY };
    if (error.code === "same_password") {
      return { ok: false, message: "This is your current password. Please choose a different one." };
    }
    if (error.code === "weak_password") {
      return { ok: false, message: "This password is too easy to guess. Please choose a stronger one." };
    }
    return { ok: false, message: NOT_SAVED };
  }
  const { error: signOutError } = await auth.signOut({ scope: "global" });
  if (signOutError) await auth.signOut({ scope: "local" });
  return { ok: true };
}
