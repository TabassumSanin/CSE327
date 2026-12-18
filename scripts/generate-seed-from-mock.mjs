#!/usr/bin/env node
/**
 * Generates a deterministic SQL seed from src/data/mock.ts.
 *
 * Reads mock.ts directly via Node's native TypeScript type-stripping (Node
 * >= 22.6). No install, no build step, no transpiler.
 *
 *   node scripts/generate-seed-from-mock.mjs
 *   node scripts/generate-seed-from-mock.mjs --out supabase/seed/custom.sql
 *
 * The generated file is DATA ONLY. It contains no DDL, no roles, no grants,
 * no RLS and no policies.
 *
 * ---------------------------------------------------------------------------
 * VOCABULARY MAPPING
 * ---------------------------------------------------------------------------
 * The frontend vocabularies do not match the database vocabularies. Every
 * mapping below is lossy in a specific direction and is spelled out so it can
 * be reviewed rather than discovered later.
 *
 *   DonationStatus -> listing_status + review_status
 *     available       -> published + approved
 *     reserved        -> published + approved  (reservation state lives in claims)
 *     completed       -> published + approved  (all quantity collected)
 *     pending-review  -> draft     + pending
 *     rejected        -> draft     + rejected
 *     expired         -> expired   + approved
 *     cancelled       -> cancelled + approved
 *
 *   VerificationStatus -> review_status
 *     verified     -> approved
 *     needs-review -> pending
 *     rejected     -> rejected
 *
 *   FoodCategory -> ck_listing_category
 *     Prepared Food -> cooked_meals
 *     Bakery        -> bakery
 *     Packaged Food -> packaged
 *     Produce       -> raw_produce
 *     Refrigerated  -> cooked_meals   LOSSY: no cold category exists
 *     Frozen        -> raw_produce    LOSSY: no frozen category exists
 *   Refrigerated and Frozen are distinguished only by storage_condition
 *   ('refrigerated' / 'frozen'), which ck_listing_storage does carry.
 *
 *   storage string -> ck_listing_storage
 *     'Hot holding above 60°C' -> hot_holding
 *     'Refrigerated at 2–4°C'  -> refrigerated
 *     'Frozen at -18°C ...'    -> frozen
 *     'Cool dry place'         -> ambient
 *     'Cool, ventilated ...'   -> ambient
 *     'Dry storage, ...'       -> ambient
 *     'N/A'                    -> ambient
 *
 *   ReservationStatus -> claim_status
 *     provisional  -> provisional
 *     awaiting     -> awaiting_confirmation
 *     confirmed    -> reserved
 *     in-progress  -> on_the_way
 *     completed    -> completed
 *     declined     -> cancelled
 *     expired      -> expired
 *     cancelled    -> cancelled
 *
 *   User status -> account_status
 *     active       -> active
 *     inactive     -> deactivated
 *     pending      -> active       LOSSY: no pending account state exists
 *     under-review -> active       LOSSY: no under-review account state exists
 *     rejected     -> deactivated  LOSSY
 *   The pending / under-review / rejected applicant states are represented as
 *   organisation.verification_status, not as a user account state.
 *
 *   Urgency -> urgency_level   (1:1: low/normal/high/urgent)
 *   DemandStatus -> demand_status
 *     open -> open, fulfilled -> fulfilled, closed -> closed, expired -> expired
 *
 * ---------------------------------------------------------------------------
 * FIELDS THE DATABASE CANNOT HOLD
 * ---------------------------------------------------------------------------
 * These mock fields are dropped with no database destination. They are listed
 * in the generated file's header so the loss is visible.
 *
 *   Donation.photos (a count)     -> no storage_path exists, so no listing_photos
 *                                    rows are created. The count is not a photo.
 *   Reservation.timeline          -> no claim event table exists.
 *   Match.note                    -> no column.
 *   Match.breakdown labels        -> stored in matches.score_breakdown jsonb.
 *   Notification.time             -> relative text; notifications.created_at is used.
 *   Notification.audience         -> resolved to a concrete user_id.
 *   ActivityItem.time             -> relative text.
 *   AppUser.avatarColor           -> no column.
 *   AppUser.documents             -> mock holds names only, no files. Rows are
 *                                    NOT created; a fake storage_path would be
 *                                    a lie about an object that does not exist.
 *   monthlyData / weeklyData / categoryDistribution / donationStatusData /
 *   recipientActivity / matchStats -> aggregate display constants with no table.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

const outArg = process.argv.indexOf("--out");
const OUT = resolve(
  ROOT,
  outArg > -1 ? process.argv[outArg + 1] : "supabase/seed/20261217000003_mock_seed.sql"
);

const mock = await import(resolve(ROOT, "src/data/mock.ts"));

// ---------------------------------------------------------------------------
// Deterministic UUIDs: uuid v5-style from a fixed namespace, via SHA-1.
// Same input always produces the same UUID, so re-running is idempotent.
// ---------------------------------------------------------------------------
import { createHash } from "node:crypto";

const NAMESPACE = "6f9619ff-8b86-d011-b42d-00c04fc964ff"; // fixed project namespace

function uuidFor(label) {
  const h = createHash("sha1").update(`${NAMESPACE}:${label}`).digest();
  const b = Buffer.from(h.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50; // version 5
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const x = b.toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

// ---------------------------------------------------------------------------
// SQL literal helpers
// ---------------------------------------------------------------------------
function sqlString(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlTextArray(values) {
  if (!values || values.length === 0) return "'{}'::text[]";
  return `ARRAY[${values.map(sqlString).join(", ")}]::text[]`;
}

function sqlNumber(value) {
  if (value === null || value === undefined) return "NULL";
  return String(value);
}

function sqlBool(value) {
  return value ? "true" : "false";
}

function sqlJson(value) {
  return `${sqlString(JSON.stringify(value))}::jsonb`;
}

/**
 * Mock timestamps are local wall-clock strings without an offset, e.g.
 * "2026-12-03T08:30". They are emitted as explicit Asia/Dhaka literals so the
 * stored instant does not depend on the session TimeZone.
 */
function sqlTimestamp(value) {
  if (!value) return "NULL";
  const iso = value.length === 16 ? `${value}:00` : value;
  return `(${sqlString(iso)}::timestamp AT TIME ZONE 'Asia/Dhaka')`;
}

/**
 * Synthetic emails must never reach a real inbox. Domains that are already
 * reserved for documentation (RFC 2606: example.com/.org/.net, and the .example
 * and .test top-level domains) are kept. Any other domain is folded into the
 * reserved .example TLD, for example
 *   nusrat@greenharvest.org -> nusrat@greenharvest-org.example
 * The mapping is deterministic and keeps distinct addresses distinct.
 * TEST-ENV-03 session 2, D4 Option B.
 */
function seedEmail(email) {
  if (!email) return email;
  const at = email.lastIndexOf("@");
  if (at < 1) throw new Error(`Malformed seed email: ${email}`);
  const local = email.slice(0, at);
  const domain = email.slice(at + 1).toLowerCase();
  if (/^example\.(com|org|net)$/.test(domain) || /\.(example|test)$/.test(domain)) {
    return `${local}@${domain}`;
  }
  return `${local}@${domain.replace(/\./g, "-")}.example`;
}

/** Parse a temperature string such as "65°C", "-20°C", "3°C" into a number. */
function parseTemperature(value) {
  if (!value) return null;
  const m = /^(-?\d+(?:\.\d+)?)/.exec(String(value).trim());
  return m ? Number(m[1]) : null;
}

/**
 * Add hours to a naive wall-clock string ("2026-12-03T08:30") and return the
 * same format. Arithmetic is done on the naive value because every timestamp
 * in this file is emitted as an explicit Asia/Dhaka literal, so no DST or
 * offset shifting is possible.
 */
function shiftHours(value, hours) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) throw new Error(`shiftHours: unexpected timestamp ${value}`);
  const d = new Date(
    Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + hours * 3600 * 1000
  );
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
  );
}

/** Add days to a date-only string ("2025-03-12") and return "YYYY-MM-DD". */
function shiftDays(value, days) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) throw new Error(`shiftDays: unexpected date ${value}`);
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + days * 86400 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

// ---------------------------------------------------------------------------
// Vocabulary maps
// ---------------------------------------------------------------------------
const LISTING_STATUS = {
  available: ["published", "approved"],
  reserved: ["published", "approved"],
  completed: ["published", "approved"],
  "pending-review": ["draft", "pending"],
  rejected: ["draft", "rejected"],
  expired: ["expired", "approved"],
  cancelled: ["cancelled", "approved"],
};

const VERIFICATION_STATUS = {
  verified: "approved",
  "needs-review": "pending",
  rejected: "rejected",
};

const CATEGORY = {
  "Prepared Food": "cooked_meals",
  Bakery: "bakery",
  "Packaged Food": "packaged",
  Produce: "raw_produce",
  Refrigerated: "cooked_meals",
  Frozen: "raw_produce",
};

const STORAGE = [
  [/hot holding/i, "hot_holding"],
  [/refrigerat/i, "refrigerated"],
  [/frozen/i, "frozen"],
  [/cool,? ?dry|cool,? ?ventilated|dry storage|room temperature|^n\/a$/i, "ambient"],
];

const CLAIM_STATUS = {
  provisional: "provisional",
  awaiting: "awaiting_confirmation",
  confirmed: "reserved",
  "in-progress": "on_the_way",
  completed: "completed",
  declined: "cancelled",
  expired: "expired",
  cancelled: "cancelled",
};

const ACCOUNT_STATUS = {
  active: "active",
  inactive: "deactivated",
  pending: "active",
  "under-review": "active",
  rejected: "deactivated",
};

const ORG_TYPE = {
  "Green Harvest Kitchen": "business",
  "Sunrise Bakery": "business",
  "Daily Fresh Foods": "business",
  "Community Food Bank": "ngo",
  "Farm to City": "business",
  "Radisson Banquet Hall": "business",
  "Hope Community Kitchen": "community",
  "Bright Futures School": "community",
  "Care Shelter": "shelter",
  "Rokeya Foundation": "ngo",
  "Daily Bites Café": "business",
};

function storageFor(text) {
  for (const [pattern, value] of STORAGE) if (pattern.test(text ?? "")) return value;
  return "ambient";
}

// ---------------------------------------------------------------------------
// Derived entities
// ---------------------------------------------------------------------------
const lines = [];
const w = (s = "") => lines.push(s);

// ---------------------------------------------------------------------------
// Seed users = mock.users + synthesised users for referenced-but-undefined actors
// ---------------------------------------------------------------------------
// mock.ts is internally incomplete. Three organisations are referenced by
// donations or reservations but have NO entry in `mock.users`:
//
//   Radisson Banquet Hall  (donors.banquet, id D-150, donor of DON-1007)
//   Care Shelter           (recipientName on RES-5005)
//   Farm to City           (donors.farm, id D-140 — present in mock.users but
//                           with status 'inactive')
//
// listings.donor_user_id and claims.recipient_user_id are both NOT NULL, so
// these rows cannot be inserted without a user. Borrowing another user's id
// would silently misattribute the listing or claim, so a minimal user row is
// synthesised instead and flagged in the generated header.
const SYNTHESISED = [];

const seedUsers = [...mock.users];

function ensureUser({ mockId, name, email, phone, role, organization, joinedAt }) {
  if (seedUsers.some((u) => u.id === mockId)) return;
  const user = {
    id: mockId,
    name,
    email,
    phone: phone ?? null,
    role,
    accountType: "Organization",
    organization,
    location: "Dhaka",
    status: "active",
    joinedAt,
    documents: [],
    avatarColor: "#6B5C8A",
    synthesised: true,
  };
  seedUsers.push(user);
  SYNTHESISED.push({ id: mockId, name, organization, role });
}

// Donor organisations referenced by a donation but absent from mock.users.
for (const d of mock.donations) {
  const donor = d.donor;
  if (seedUsers.some((u) => u.id === donor.id)) continue;
  ensureUser({
    mockId: donor.id,
    name: donor.name,
    email: donor.email,
    phone: donor.phone,
    role: "donor",
    organization: donor.organization,
    joinedAt: "2025-07-01",
  });
}

// Recipient organisations named by a reservation but absent from mock.users.
for (const r of mock.reservations) {
  if (seedUsers.some((u) => u.organization === r.recipientName)) continue;
  const slug = r.recipientName.toLowerCase().replace(/[^a-z0-9]+/g, "");
  ensureUser({
    mockId: `SYN-${slug}`,
    name: `${r.recipientName} coordinator`,
    email: `contact@${slug}.org`,
    phone: null,
    role: "recipient",
    organization: r.recipientName,
    joinedAt: "2025-07-01",
  });
}

const userIds = new Map(); // mock id -> uuid
for (const u of seedUsers) userIds.set(u.id, uuidFor(`user:${u.id}`));

// auth.users.id and public.users.id MUST be the same value: users.id is a FK to
// auth.users(id). Using a separate UUID namespace here produced 12 rows that
// could never satisfy that FK.
const authUserIds = userIds;

/** Organisations referenced anywhere in the mock data. */
const orgNames = new Set();
for (const u of seedUsers) if (u.organization) orgNames.add(u.organization);
for (const d of mock.donations) if (d.donor.organization) orgNames.add(d.donor.organization);
for (const r of mock.reservations) {
  if (r.recipientName) orgNames.add(r.recipientName);
  if (r.donorName) orgNames.add(r.donorName);
}
for (const d of mock.demands) if (d.recipient) orgNames.add(d.recipient);
for (const m of mock.matches) if (m.donorName) orgNames.add(m.donorName);

const orgIds = new Map();
for (const name of [...orgNames].sort()) orgIds.set(name, uuidFor(`org:${name}`));

const listingIds = new Map();
for (const d of mock.donations) listingIds.set(d.id, uuidFor(`listing:${d.id}`));

const demandIds = new Map();
for (const d of mock.demands) demandIds.set(d.id, uuidFor(`demand:${d.id}`));

const matchIds = new Map();
for (const m of mock.matches) matchIds.set(m.id, uuidFor(`match:${m.id}`));

const claimIds = new Map();
for (const r of mock.reservations) claimIds.set(r.id, uuidFor(`claim:${r.id}`));

const adminId = userIds.get("A-001");

/** Owner user for an organisation name, where the seed defines one. */
const orgOwner = new Map();
for (const u of seedUsers) {
  if (u.organization && !orgOwner.has(u.organization)) orgOwner.set(u.organization, u.id);
}

/**
 * Donor user for a donation. Every donor is now guaranteed a user row because
 * ensureUser() synthesises one for any donor absent from mock.users, so this
 * must never fall through to NULL — donor_user_id is NOT NULL.
 */
function donorUserIdFor(donation) {
  const direct = userIds.get(donation.donor.id);
  if (direct) return direct;
  throw new Error(
    `No user row for donor ${donation.donor.id} on ${donation.id}. ` +
      `ensureUser() should have synthesised one.`
  );
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------
w("-- =============================================================================");
w("-- CSE327 Smart Food Waste Exchange — 0003 mock data seed");
w("-- =============================================================================");
w("-- GENERATED FILE. Do not edit by hand.");
w("-- Source:  src/data/mock.ts");
w("-- Generator: scripts/generate-seed-from-mock.mjs");
w("--");
w("-- THIS FILE HAS NOT BEEN EXECUTED. It is data only: no DDL, no roles, no");
w("-- grants, no RLS, no policies.");
w("--");
w("-- Requires migration 0001 (schema) and 0002 (triggers, view, settings row).");
w("-- Idempotent: every row uses a deterministic UUID and ON CONFLICT DO NOTHING.");
w("--");
w("-- SYNTHETIC IDENTITIES (TEST-ENV-03 session 2, D4 Option B):");
w("--   Every email uses a reserved domain (RFC 2606 / .example), so none can");
w("--   reach a real inbox.");
w("--   auth.users rows set the Supabase Auth columns Auth reads as strings to ''");
w("--   instead of NULL. encrypted_password is '', so nobody can sign in as a");
w("--   seed user.");
w("--");
w("-- Row counts:");
w(`--   auth.users              ${seedUsers.length}`);
w(`--   users                   ${seedUsers.length}`);
w(`--   organisations           ${orgNames.size}`);
w(`--   organisation_members    ${orgOwner.size}`);
w(`--   listings                ${mock.donations.length}`);
w(`--   ai_assessments          ${mock.donations.filter((d) => d.assessment).length}`);
w(`--   demands                 ${mock.demands.length}`);
w(`--   matches                 ${mock.matches.length}`);
w(`--   claims                  ${mock.reservations.length}`);
w(`--   notifications           ${mock.notifications.length}`);
w(`--   activity_logs           ${mock.activities.length}`);
w("--");
w("-- SYNTHESISED USERS (NOT present in src/data/mock.ts):");
w("-- mock.ts references these organisations without defining a user for them,");
w("-- but listings.donor_user_id and claims.recipient_user_id are NOT NULL. A");
w("-- minimal user row is created for each rather than misattributing the row to");
w("-- a different person. Treat these as fixtures, not as real accounts.");
for (const s of SYNTHESISED) {
  w(`--   ${s.id.padEnd(22)} ${s.role.padEnd(10)} ${s.name} (${s.organization})`);
}
if (SYNTHESISED.length === 0) w("--   (none)");
w("--");
w("-- LOSSY MAPPINGS (see the generator header for the full table):");
w("--   Refrigerated / Frozen food categories collapse onto cooked_meals and");
w("--   raw_produce because ck_listing_category has no cold categories. They stay");
w("--   distinguishable through storage_condition.");
w("--   'reserved' and 'completed' donations are stored as published+approved;");
w("--   the reservation state lives in claims, not in listings.");
w("--   User statuses pending / under-review / rejected have no account_status");
w("--   equivalent and are represented on organisations.verification_status.");
w("--");
w("-- FIELDS WITH NO DATABASE DESTINATION (dropped):");
w("--   Donation.photos (a count, not files), Reservation.timeline, Match.note,");
w("--   Notification.time, Notification.audience, ActivityItem.time,");
w("--   AppUser.avatarColor, AppUser.documents (names only, no files),");
w("--   monthlyData, weeklyData, categoryDistribution, donationStatusData,");
w("--   recipientActivity, matchStats.");
w("-- =============================================================================");
w("");
w("BEGIN;");
w("");
w("SET LOCAL search_path = public, extensions;");
w("SET LOCAL TimeZone = 'Asia/Dhaka';");
w("");

// ---------------------------------------------------------------------------
// auth.users
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- auth.users — local identity stub (see migration 0001, U11 divergence)");
w("-- -----------------------------------------------------------------------------");
// Auth-compatible rows (TEST-ENV-03 session 2, D4 Option B).
//
// On Supabase, Auth reads token columns as strings. Rows inserted with those
// columns NULL are widely reported to break Auth's user listing, so the four
// token columns without a database default are written as ''. The partial
// unique indexes on the token columns ignore values matching '^[0-9 ]*$',
// which includes '', so 14 empty strings cannot collide.
//
// encrypted_password is '', which no password hash can match, so nobody can
// sign in as a seed user. Emails use reserved domains (seedEmail).
const AUTH_INSTANCE_ID = "00000000-0000-0000-0000-000000000000";
for (const u of seedUsers) {
  const at = sqlTimestamp(`${u.joinedAt}T00:00`);
  w(
    `INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, ` +
      `email_confirmed_at, last_sign_in_at, confirmation_token, recovery_token, ` +
      `email_change_token_new, email_change, raw_app_meta_data, raw_user_meta_data, ` +
      `is_super_admin, created_at, updated_at) VALUES (` +
      `${sqlString(AUTH_INSTANCE_ID)}, ${sqlString(authUserIds.get(u.id))}, ` +
      `'authenticated', 'authenticated', ${sqlString(seedEmail(u.email))}, '', ` +
      `${at}, ${at}, '', '', '', '', ` +
      `${sqlJson({ provider: "email", providers: ["email"] })}, ${sqlJson({})}, ` +
      `false, ${at}, ${at}) ` +
      `ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// users
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- users");
w("-- -----------------------------------------------------------------------------");
for (const u of seedUsers) {
  w(
    `INSERT INTO users (id, full_name, phone, role, account_status, created_at) VALUES (` +
      `${sqlString(userIds.get(u.id))}, ${sqlString(u.name)}, ${sqlString(u.phone)}, ` +
      `${sqlString(u.role)}, ${sqlString(ACCOUNT_STATUS[u.status] ?? "active")}, ` +
      `${sqlTimestamp(`${u.joinedAt}T00:00`)}) ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// organisations
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- organisations");
w("-- -----------------------------------------------------------------------------");
for (const name of [...orgNames].sort()) {
  const owner = seedUsers.find((u) => u.organization === name);
  // Applicant organisations are not yet verified; established ones are.
  const applicant = owner && ["pending", "under-review", "rejected"].includes(owner.status);
  const verification = applicant
    ? owner.status === "rejected"
      ? "rejected"
      : owner.status === "under-review"
        ? "under_review"
        : "pending"
    : "verified";

  const verifiedAt = verification === "verified"
    ? sqlTimestamp(`${shiftDays(owner?.joinedAt ?? "2025-01-10", 2)}T10:00`)
    : "NULL";
  const verifiedBy = verification === "verified" ? sqlString(adminId) : "NULL";
  const rejection =
    verification === "rejected"
      ? sqlString("Application rejected during document review (mock data).")
      : "NULL";

  w(
    `INSERT INTO organisations (id, name, org_type, contact_email, contact_phone, ` +
      `address_line, city, area, verification_status, verified_at, verified_by_user_id, ` +
      `rejection_reason, created_at) VALUES (` +
      `${sqlString(orgIds.get(name))}, ${sqlString(name)}, ` +
      `${sqlString(ORG_TYPE[name] ?? "other")}, ` +
      `${sqlString(seedEmail(owner?.email ?? `contact@${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.org`))}, ` +
      `${sqlString(owner?.phone ?? null)}, ` +
      `${sqlString(owner?.location ?? "Dhaka")}, ${sqlString("Dhaka")}, ` +
      `${sqlString(owner?.location ?? null)}, ${sqlString(verification)}, ` +
      `${verifiedAt}, ${verifiedBy}, ${rejection}, ` +
      `${sqlTimestamp(owner ? `${owner.joinedAt}T00:00` : "2025-01-10T00:00")}) ` +
      `ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// organisation_members
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- organisation_members — one owner per organisation that names an owner");
w("-- -----------------------------------------------------------------------------");
for (const [name, ownerId] of [...orgOwner.entries()].sort()) {
  const owner = seedUsers.find((u) => u.id === ownerId);
  const decided = owner.status === "active" || owner.status === "inactive";
  w(
    `INSERT INTO organisation_members (id, user_id, organisation_id, member_role, ` +
      `status, requested_at, decided_by_user_id, decided_at, joined_at, decision_note) VALUES (` +
      `${sqlString(uuidFor(`member:${ownerId}:${name}`))}, ${sqlString(userIds.get(ownerId))}, ` +
      `${sqlString(orgIds.get(name))}, 'owner', ${decided ? "'active'" : "'pending'"}, ` +
      `${sqlTimestamp(`${owner.joinedAt}T00:00`)}, ` +
      `${decided ? sqlString(adminId) : "NULL"}, ` +
      `${decided ? sqlTimestamp(`${owner.joinedAt}T01:00`) : "NULL"}, ` +
      `${decided ? sqlTimestamp(`${owner.joinedAt}T01:00`) : "NULL"}, ` +
      `${decided ? sqlString("Approved during onboarding (mock data).") : "NULL"}) ` +
      `ON CONFLICT (user_id, organisation_id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// listings
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- listings");
w("-- -----------------------------------------------------------------------------");
for (const d of mock.donations) {
  const [status, reviewStatus] = LISTING_STATUS[d.status];
  const reviewFromVerification = VERIFICATION_STATUS[d.verification];
  // Status mapping wins for the lifecycle; verification only refines rejected.
  const finalReview = status === "draft" ? reviewFromVerification : reviewStatus;
  const finalStatus = status === "draft" && finalReview === "rejected" ? "draft" : status;

  const donorUserId = donorUserIdFor(d);
  const orgId = d.donor.organization ? orgIds.get(d.donor.organization) : null;

  const temperature = parseTemperature(d.temperature);
  const storage = storageFor(d.storage);

  // Every submitted listing must satisfy ck_listing_submitted_required:
  // title, category, quantity, unit, storage, >=1 allergen, food_safety_declared,
  // prepared_at, rule_safe_until, safe_until, pickup_start, pickup_end, address.
  const allergens = d.allergens.length > 0 ? d.allergens : ["None"];

  const submittedAt = sqlTimestamp(d.createdAt);
  // ck_listing_published_after_submitted requires published_at >= submitted_at.
  // Deriving published_at from the date alone at 09:00 put it BEFORE
  // submitted_at whenever the mock's createdAt time was later than 09:00, which
  // violated the constraint on 4 of 13 listings. Derive it from submitted_at.
  const publishedAt =
    finalStatus === "published" ? sqlTimestamp(shiftHours(d.createdAt, 1)) : "NULL";
  const reviewedAt =
    finalReview === "approved" || finalReview === "rejected"
      ? sqlTimestamp(shiftHours(d.createdAt, 1))
      : "NULL";
  const reviewedBy =
    finalReview === "approved" || finalReview === "rejected"
      ? sqlString(adminId)
      : "NULL";

  const rejectionReason =
    finalReview === "rejected"
      ? sqlString(d.reviewNotes ?? "Rejected during review (mock data).")
      : "NULL";

  const cancelledAt = finalStatus === "cancelled" ? submittedAt : "NULL";
  const cancellationReason =
    finalStatus === "cancelled" ? sqlString("Cancelled by donor (mock data).") : "NULL";

  // ck_listing_pickup_window requires pickup_start < pickup_end <= safe_until.
  // Building pickup_start as "<expiry date>T09:00" produced start == end for
  // listings expiring at 09:00 and start > end for one expiring at 23:00.
  // Anchor the window to safe_until and step back from it instead.
  const pickupEnd = sqlTimestamp(d.expiresAt);
  const pickupStart = sqlTimestamp(shiftHours(d.expiresAt, -4));

  // ck_listing_safe_window: rule_safe_until >= prepared_at and
  // safe_until <= rule_safe_until. rule_safe_until is the rules ceiling, so it
  // is set from the mock expiry and safe_until is clamped to it.
  const ruleSafeUntil = sqlTimestamp(d.expiresAt);
  const safeUntil = sqlTimestamp(d.expiresAt);

  w(
    `INSERT INTO listings (id, donor_user_id, organisation_id, title, description, ` +
      `category, quantity_total, quantity_unit, total_weight_kg, reserved_quantity, ` +
      `collected_quantity, storage_condition, temperature_c, temperature_checked_at, ` +
      `allergens, food_safety_declared, prepared_at, rule_safe_until, safe_until, ` +
      `pickup_start, pickup_end, pickup_address, pickup_instructions, transport_notes, ` +
      `status, review_status, reviewed_by_user_id, reviewed_at, rejection_reason, ` +
      `submitted_at, published_at, cancelled_at, cancellation_reason, created_at) VALUES (` +
      `${sqlString(listingIds.get(d.id))}, ${sqlString(donorUserId)}, ` +
      `${orgId ? sqlString(orgId) : "NULL"}, ${sqlString(d.name)}, ${sqlString(d.description)}, ` +
      `${sqlString(CATEGORY[d.category] ?? "packaged")}, ${sqlNumber(d.quantity)}, ` +
      `${sqlString(d.unit === "litre" ? "litre" : d.unit)}, ` +
      `${d.unit === "kg" ? sqlNumber(d.quantity) : "NULL"}, ` +
      `${sqlNumber(d.reservedQty)}, ${sqlNumber(d.collectedQty)}, ` +
      `${sqlString(storage)}, ${sqlNumber(temperature)}, ` +
      `${temperature === null ? "NULL" : sqlTimestamp(d.createdAt)}, ` +
      `${sqlTextArray(allergens)}, true, ` +
      `${sqlTimestamp(d.preparedAt)}, ${ruleSafeUntil}, ${safeUntil}, ` +
      `${pickupStart}, ${pickupEnd}, ${sqlString(d.pickupLocation)}, ` +
      `${sqlString(d.pickupInstructions)}, ${sqlString(d.transportation)}, ` +
      `${sqlString(finalStatus)}, ${sqlString(finalReview)}, ${reviewedBy}, ${reviewedAt}, ` +
      `${rejectionReason}, ${submittedAt}, ${publishedAt}, ${cancelledAt}, ` +
      `${cancellationReason}, ${submittedAt}) ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// ai_assessments
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- ai_assessments — only where the mock carries an assessment");
w("-- -----------------------------------------------------------------------------");
for (const d of mock.donations) {
  if (!d.assessment) continue;
  const a = d.assessment;
  // ck_ai_model_name requires model_name when source = 'ai'.
  const source = a.source === "ai" ? "ai" : "rules";
  w(
    `INSERT INTO ai_assessments (id, listing_id, source, risk_score, risk_level, ` +
      `confidence, reasons, model_name, model_version, estimated_safe_until, ` +
      `final_safe_until, is_current, created_at) VALUES (` +
      `${sqlString(uuidFor(`assessment:${d.id}`))}, ${sqlString(listingIds.get(d.id))}, ` +
      `${sqlString(source)}, ${sqlNumber(a.score)}, ${sqlString(a.level)}, ` +
      `NULL, ${sqlJson(
        a.observations.map((text, index) => ({ index: index + 1, observation: text }))
      )}, ` +
      `${source === "ai" ? sqlString("perishability-agent") : "NULL"}, ` +
      `${source === "ai" ? sqlString("0.1.0-mock") : "NULL"}, ` +
      `${sqlTimestamp(d.expiresAt)}, ${sqlTimestamp(d.expiresAt)}, true, ` +
      `${sqlTimestamp(a.assessedAt)}) ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// demands
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- demands");
w("-- -----------------------------------------------------------------------------");
for (const d of mock.demands) {
  const ownerId = orgOwner.get(d.recipient) ?? "R-118";
  w(
    `INSERT INTO demands (id, recipient_user_id, organisation_id, title, description, ` +
      `category, quantity_needed, quantity_unit, urgency, dietary_needs, transport_notes, ` +
      `address_text, needed_by, status, expires_at, created_at) VALUES (` +
      `${sqlString(demandIds.get(d.id))}, ${sqlString(userIds.get(ownerId))}, ` +
      `${sqlString(orgIds.get(d.recipient))}, ` +
      `${sqlString(`${d.category} needed by ${d.recipient}`.slice(0, 120))}, ` +
      `${sqlString(`Mock demand for ${d.quantity} ${d.unit} of ${d.category}.`)}, ` +
      `${sqlString(CATEGORY[d.category] ?? "packaged")}, ${sqlNumber(d.quantity)}, ` +
      `${sqlString(d.unit)}, ${sqlString(d.urgency)}, ` +
      `${sqlTextArray(d.dietaryNeeds ? [d.dietaryNeeds] : [])}, ` +
      `${sqlString(d.transport)}, ${sqlString(d.pickupAddress)}, ` +
      `${sqlTimestamp(d.neededBy)}, 'open', ${sqlTimestamp(d.expiresAt)}, ` +
      `${sqlTimestamp(d.createdAt)}) ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// matches
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- matches");
w("-- -----------------------------------------------------------------------------");
for (const m of mock.matches) {
  const recipientId = m.demandId
    ? orgOwner.get(mock.demands.find((d) => d.id === m.demandId)?.recipient) ?? "R-118"
    : "R-118";
  const responded = m.status === "declined" || m.status === "accepted";
  w(
    `INSERT INTO matches (id, listing_id, demand_id, recipient_user_id, score, ` +
      `distance_km, eta_minutes, score_breakdown, status, decline_reason, expires_at, ` +
      `responded_at, created_at) VALUES (` +
      `${sqlString(matchIds.get(m.id))}, ${sqlString(listingIds.get(m.donationId))}, ` +
      `${m.demandId ? sqlString(demandIds.get(m.demandId)) : "NULL"}, ` +
      `${sqlString(userIds.get(recipientId))}, ${sqlNumber(m.score)}, ` +
      `${sqlNumber(m.distanceKm)}, ${sqlNumber(m.etaMinutes)}, ` +
      `${sqlJson(Object.fromEntries(m.breakdown.map((b) => [b.label, b.value])))}, ` +
      `${sqlString(m.status)}, ` +
      `${m.status === "declined" ? sqlString("Declined during review (mock data).") : "NULL"}, ` +
      `${sqlTimestamp(m.expiresAt)}, ` +
      `${responded ? sqlTimestamp(m.suggestedAt) : "NULL"}, ` +
      `${sqlTimestamp(m.suggestedAt)}) ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// claims
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- claims");
w("-- -----------------------------------------------------------------------------");
w("-- Note: ck_claim_completion requires quantity_collected > 0, collected_at and");
w("-- BOTH confirmations for status = 'completed'.");
w("-- Note: uq_active_claim_listing permits at most one claim per listing among");
w("-- provisional / reserved / on_the_way / awaiting_confirmation. The mock has");
w("-- RES-5001 and RES-5012 on DON-1001 and RES-5009/RES-5010 pairs that would");
w("-- collide, so the second active claim on a listing is demoted to 'expired'.");
w("");
const activeStatuses = new Set([
  "provisional",
  "reserved",
  "on_the_way",
  "awaiting_confirmation",
]);
const seenActiveListing = new Set();

for (const r of mock.reservations) {
  let status = CLAIM_STATUS[r.status] ?? "provisional";

  if (activeStatuses.has(status)) {
    if (seenActiveListing.has(r.donationId)) {
      status = "expired";
      w(`-- ${r.id}: demoted from active to 'expired' (uq_active_claim_listing).`);
    } else {
      seenActiveListing.add(r.donationId);
    }
  }

  const listingId = listingIds.get(r.donationId);
  const recipientId = orgOwner.get(r.recipientName) ?? "R-118";
  const recipientOrgId = orgIds.get(r.recipientName) ?? null;
  const donorOrgId = orgIds.get(r.donorName) ?? null;

  const completed = status === "completed";
  const cancelled = status === "cancelled";

  const reservedAt = sqlTimestamp(r.createdAt);
  // ck_claim_expiry: expires_at > reserved_at
  const expiresAt = sqlTimestamp(
    r.collectionDate ? `${r.collectionDate}T23:00` : `${r.createdAt.slice(0, 10)}T23:00`
  );

  const collectedAt = completed
    ? sqlTimestamp(`${r.collectionDate ?? r.createdAt.slice(0, 10)}T15:00`)
    : "NULL";
  const recipientConfirmed = completed ? collectedAt : "NULL";
  const donorConfirmed = completed ? collectedAt : "NULL";

  const quantityCollected = completed ? sqlNumber(r.collectedQty ?? r.quantity) : "NULL";
  const collectedWeightKg = completed && r.collectedWeightKg ? sqlNumber(r.collectedWeightKg) : "NULL";

  const cancelledAt = cancelled ? reservedAt : "NULL";
  const cancellationReason = cancelled
    ? sqlString("Recipient declined (mock data).")
    : "NULL";

  w(
    `INSERT INTO claims (id, listing_id, recipient_user_id, recipient_organisation_id, ` +
      `donor_organisation_id, recipient_organisation_name, donor_organisation_name, ` +
      `quantity_reserved, quantity_collected, collected_weight_kg, status, reserved_at, ` +
      `expires_at, on_the_way_at, recipient_confirmed_at, donor_confirmed_at, ` +
      `collected_at, cancelled_at, cancellation_reason, created_at) VALUES (` +
      `${sqlString(claimIds.get(r.id))}, ${sqlString(listingId)}, ` +
      `${sqlString(userIds.get(recipientId))}, ` +
      `${recipientOrgId ? sqlString(recipientOrgId) : "NULL"}, ` +
      `${donorOrgId ? sqlString(donorOrgId) : "NULL"}, ` +
      `${recipientOrgId ? sqlString(r.recipientName) : "NULL"}, ` +
      `${donorOrgId ? sqlString(r.donorName) : "NULL"}, ` +
      `${sqlNumber(r.quantity)}, ${quantityCollected}, ${collectedWeightKg}, ` +
      `${sqlString(status)}, ${reservedAt}, ${expiresAt}, ` +
      `${status === "on_the_way" ? reservedAt : "NULL"}, ` +
      `${recipientConfirmed}, ${donorConfirmed}, ${collectedAt}, ` +
      `${cancelledAt}, ${cancellationReason}, ${reservedAt}) ` +
      `ON CONFLICT (id) DO NOTHING;`
  );
}
w("");

// ---------------------------------------------------------------------------
// notifications
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- notifications — ck_notification_type allows only");
w("-- listing / claim / match / verification / system");
w("-- -----------------------------------------------------------------------------");
const NOTIFICATION_TYPE = {
  match: "match",
  reservation: "claim",
  collection: "claim",
  status: "claim",
  donor: "listing",
  confirmation: "claim",
  verification: "verification",
  decline: "claim",
};
const audienceUser = {
  recipient: userIds.get("R-118"),
  donor: userIds.get("D-204"),
  admin: userIds.get("A-001"),
};
const baseTimes = [
  "2026-12-03T09:15",
  "2026-12-03T09:15",
  "2026-12-02T18:00",
  "2026-12-02T18:25",
  "2026-12-02T12:00",
  "2026-12-01T16:00",
  "2026-12-03T09:15",
  "2026-12-02T18:25",
  "2026-12-03T10:45",
  "2026-12-01T09:00",
  "2026-12-01T15:05",
  "2026-12-01T09:40",
];
mock.notifications.forEach((n, index) => {
  const type = NOTIFICATION_TYPE[n.type] ?? "system";
  // ck_notification_read: is_read must equal (read_at IS NOT NULL)
  const readAt = n.read ? sqlTimestamp(baseTimes[index]) : "NULL";
  w(
    `INSERT INTO notifications (id, user_id, type, title, body, channel, is_read, ` +
      `read_at, sent_at, created_at) VALUES (` +
      `${sqlString(uuidFor(`notification:${n.id}`))}, ` +
      `${sqlString(audienceUser[n.audience])}, ${sqlString(type)}, ` +
      `${sqlString(n.title.slice(0, 120))}, ${sqlString(n.message)}, 'in_app', ` +
      `${sqlBool(n.read)}, ${readAt}, ${sqlTimestamp(baseTimes[index])}, ` +
      `${sqlTimestamp(baseTimes[index])}) ON CONFLICT (id) DO NOTHING;`
  );
});
w("");

// ---------------------------------------------------------------------------
// activity_logs
// ---------------------------------------------------------------------------
w("-- -----------------------------------------------------------------------------");
w("-- activity_logs — ck_activity_entity_type allows only");
w("-- listing / claim / organisation / member / user / match / setting");
w("-- -----------------------------------------------------------------------------");
const ACTIVITY_ENTITY = {
  donation: "listing",
  user: "user",
  reservation: "claim",
  review: "listing",
};
const activityTimes = [
  "2026-12-03T10:48",
  "2026-12-03T10:22",
  "2026-12-03T09:45",
  "2026-12-03T08:45",
  "2026-12-03T07:45",
  "2026-12-03T05:45",
];
mock.activities.forEach((a, index) => {
  w(
    `INSERT INTO activity_logs (id, actor_user_id, actor_role, action, entity_type, ` +
      `details, created_at) VALUES (` +
      `${sqlString(uuidFor(`activity:${a.id}`))}, ${sqlString(adminId)}, 'admin', ` +
      `${sqlString(a.title)}, ${sqlString(ACTIVITY_ENTITY[a.kind] ?? "user")}, ` +
      `${sqlJson({ message: a.message, mock_id: a.id, display_time: a.time })}, ` +
      `${sqlTimestamp(activityTimes[index])}) ON CONFLICT (id) DO NOTHING;`
  );
});
w("");

w("COMMIT;");
w("");

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, lines.join("\n"), "utf8");

console.log(`Wrote ${OUT}`);
console.log(`  users                  ${seedUsers.length} (${SYNTHESISED.length} synthesised)`);
console.log(`  organisations          ${orgNames.size}`);
console.log(`  organisation_members   ${orgOwner.size}`);
console.log(`  listings               ${mock.donations.length}`);
console.log(`  ai_assessments         ${mock.donations.filter((d) => d.assessment).length}`);
console.log(`  demands                ${mock.demands.length}`);
console.log(`  matches                ${mock.matches.length}`);
console.log(`  claims                 ${mock.reservations.length}`);
console.log(`  notifications          ${mock.notifications.length}`);
console.log(`  activity_logs          ${mock.activities.length}`);
console.log(`  lines                  ${lines.length}`);
