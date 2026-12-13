import {
  mysqlTable, int, bigint, varchar, text, mediumtext, json, boolean, datetime, decimal, mysqlEnum, index, uniqueIndex, char,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import type { EstimateAck, CatalogAttrs, Measurements, Selections, QuoteResult, PriceSnapshot, RefTags, PackageDefaults } from "@/domain/types";

const now = () => datetime("created_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`);
const updated = () => datetime("updated_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`).$onUpdate(() => new Date());

export const LANGS = ["en", "pt", "es"] as const;
export const ROLES = ["admin", "seller"] as const;
export const LOCATIONS = ["kitchen", "hallway", "pantry", "under_stairs", "foyer", "dining", "game_room", "other"] as const;
export const STATUSES = ["draft", "sent", "accepted", "deposit_paid", "scheduled", "installed", "lost"] as const;
export const PROJECT_SOURCES = ["seller", "web"] as const;
export const CATALOG_TYPES = ["wood", "rack", "display", "door", "lighting", "cooling", "addon"] as const;
/** "door" = closet door closed; "door_open" = same view with the door open. */
export const SHOT_TYPES = ["door", "door_open", "inside", "left", "right", "ceiling", "other"] as const;

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 190 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  passwordHash: varchar("password_hash", { length: 255 }),
  role: mysqlEnum("role", ROLES).notNull().default("seller"),
  locale: mysqlEnum("locale", LANGS).notNull().default("en"),
  active: boolean("active").notNull().default(true),
  tokenVersion: int("token_version").notNull().default(0),
  lastLoginAt: datetime("last_login_at", { mode: "date" }),
  /** Code in the seller's self-service link (/start?s=<code>). */
  webCode: varchar("web_code", { length: 16 }),
  createdAt: now(),
  updatedAt: updated(),
}, (t) => [uniqueIndex("users_email").on(t.email), uniqueIndex("users_web_code").on(t.webCode)]);

export const sessions = mysqlTable("sessions", {
  id: char("id", { length: 32 }).primaryKey(),
  userId: int("user_id").notNull(),
  ip: varchar("ip", { length: 64 }),
  userAgent: varchar("user_agent", { length: 255 }),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
  revokedAt: datetime("revoked_at", { mode: "date" }),
  lastSeenAt: datetime("last_seen_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  createdAt: now(),
}, (t) => [index("sessions_user").on(t.userId)]);

/** Password reset and invite links (one-time, hashed). */
export const passwordTokens = mysqlTable("password_tokens", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id").notNull(),
  tokenHash: char("token_hash", { length: 64 }).notNull(),
  purpose: mysqlEnum("purpose", ["reset", "invite"]).notNull(),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
  usedAt: datetime("used_at", { mode: "date" }),
  createdAt: now(),
}, (t) => [uniqueIndex("password_tokens_hash").on(t.tokenHash)]);

export const clients = mysqlTable("clients", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  email: varchar("email", { length: 190 }),
  address: varchar("address", { length: 300 }),
  language: mysqlEnum("language", LANGS).notNull().default("en"),
  createdAt: now(),
  updatedAt: updated(),
});

export const projects = mysqlTable("projects", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("client_id").notNull(),
  sellerId: int("seller_id").notNull(),
  location: mysqlEnum("location", LOCATIONS).notNull().default("hallway"),
  packageId: int("package_id"),
  status: mysqlEnum("status", STATUSES).notNull().default("draft"),
  notes: text("notes"),
  libraryConsent: boolean("library_consent").notNull().default(false),
  measurements: json("measurements").$type<Measurements>(),
  selections: json("selections").$type<Selections>(),
  discountPct: decimal("discount_pct", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
  styleRefId: int("style_ref_id"),
  publicToken: varchar("public_token", { length: 32 }).notNull(),
  /** "web" = created by the client through the self-service estimate. */
  source: mysqlEnum("source", PROJECT_SOURCES).notNull().default("seller"),
  visitRequestedAt: datetime("visit_requested_at", { mode: "date" }),
  /** Evidence the client acknowledged the estimate terms: { at, ip, userAgent, termsVersion, lang }. */
  estimateAck: json("estimate_ack").$type<EstimateAck>(),
  /** Affiliate who referred the client (/start?a=<code>, or set by an admin). */
  affiliateId: int("affiliate_id"),
  /** Commission fixed when the project reaches Deposit paid; cleared if it goes back before being paid. */
  affiliateCommission: decimal("affiliate_commission", { precision: 10, scale: 2, mode: "number" }),
  affiliateEarnedAt: datetime("affiliate_earned_at", { mode: "date" }),
  affiliatePaidAt: datetime("affiliate_paid_at", { mode: "date" }),
  createdAt: now(),
  updatedAt: updated(),
}, (t) => [uniqueIndex("projects_token").on(t.publicToken), index("projects_seller").on(t.sellerId), index("projects_status").on(t.status), index("projects_affiliate").on(t.affiliateId)]);

export const COMMISSION_MODES = ["percent", "fixed"] as const;

/** Referral partners. `code` goes in the estimate link (/start?a=<code>); `publicUid` opens their status page (/r/<uid>). */
export const affiliates = mysqlTable("affiliates", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 3 }).notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 190 }),
  phone: varchar("phone", { length: 40 }),
  language: mysqlEnum("language", LANGS).notNull().default("en"),
  commissionMode: mysqlEnum("commission_mode", COMMISSION_MODES).notNull().default("percent"),
  commissionPct: decimal("commission_pct", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
  /** Fixed commission per package: { [packageId]: amount }. */
  commissionFixed: json("commission_fixed").$type<Record<string, number>>(),
  notes: text("notes"),
  publicUid: varchar("public_uid", { length: 32 }).notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: now(),
  updatedAt: updated(),
}, (t) => [uniqueIndex("affiliates_code").on(t.code), uniqueIndex("affiliates_uid").on(t.publicUid)]);

export const photos = mysqlTable("photos", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  shotType: mysqlEnum("shot_type", SHOT_TYPES).notNull(),
  fileKey: varchar("file_key", { length: 255 }).notNull(),
  thumbKey: varchar("thumb_key", { length: 255 }).notNull(),
  width: int("width"),
  height: int("height"),
  createdAt: now(),
}, (t) => [index("photos_project").on(t.projectId)]);

export const catalogItems = mysqlTable("catalog_items", {
  id: int("id").autoincrement().primaryKey(),
  type: mysqlEnum("type", CATALOG_TYPES).notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  /** Type-specific fields (see CatalogAttrs). */
  attrs: json("attrs").$type<CatalogAttrs>().notNull(),
  /** Selling price (per sq ft for wood, per unit for racks, per basis for add-ons). */
  price: decimal("price", { precision: 10, scale: 2, mode: "number" }).notNull().default(0),
  /** Our cost on the same basis (admin only). */
  cost: decimal("cost", { precision: 10, scale: 2, mode: "number" }),
  renderDescription: varchar("render_description", { length: 400 }).notNull().default(""),
  images: json("images").$type<string[]>().notNull(),
  active: boolean("active").notNull().default(true),
  sort: int("sort").notNull().default(0),
  placeholder: boolean("placeholder").notNull().default(false),
  /** Soft delete: hidden from the admin and from every chooser; kept so existing projects and quotes keep their names and prices. */
  deletedAt: datetime("deleted_at", { mode: "date" }),
  createdAt: now(),
  updatedAt: updated(),
}, (t) => [index("catalog_type").on(t.type, t.active, t.sort)]);

export const packages = mysqlTable("packages", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 40 }).notNull(),
  name: varchar("name", { length: 80 }).notNull(),
  /** Short descriptions + "what's included" per language. */
  copy: json("copy").$type<Record<string, { summary: string; includes: string[] }>>().notNull(),
  climate: boolean("climate").notNull().default(false),
  minPrice: decimal("min_price", { precision: 10, scale: 2, mode: "number" }).notNull().default(0),
  defaults: json("defaults").$type<PackageDefaults>().notNull(),
  installDays: varchar("install_days", { length: 40 }).notNull().default("1–2"),
  active: boolean("active").notNull().default(true),
  sort: int("sort").notNull().default(0),
  createdAt: now(),
  updatedAt: updated(),
}, (t) => [uniqueIndex("packages_code").on(t.code)]);

export const settings = mysqlTable("settings", {
  key: varchar("skey", { length: 60 }).primaryKey(),
  value: json("value").notNull(),
  updatedAt: updated(),
});

export const quotes = mysqlTable("quotes", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  version: int("version").notNull(),
  source: mysqlEnum("source", ["seller", "client"]).notNull().default("seller"),
  result: json("result").$type<QuoteResult>().notNull(),
  snapshot: json("snapshot").$type<PriceSnapshot>().notNull(),
  total: decimal("total", { precision: 10, scale: 2, mode: "number" }).notNull(),
  sentAt: datetime("sent_at", { mode: "date" }),
  acceptedAt: datetime("accepted_at", { mode: "date" }),
  validUntil: datetime("valid_until", { mode: "date" }),
  createdAt: now(),
}, (t) => [uniqueIndex("quotes_project_version").on(t.projectId, t.version)]);

export const quoteEvents = mysqlTable("quote_events", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  type: varchar("type", { length: 40 }).notNull(),
  data: json("data").$type<Record<string, unknown>>(),
  createdAt: now(),
}, (t) => [index("quote_events_project").on(t.projectId)]);

export const renderings = mysqlTable("renderings", {
  id: int("id").autoincrement().primaryKey(),
  projectId: int("project_id").notNull(),
  batchId: varchar("batch_id", { length: 32 }).notNull(),
  status: mysqlEnum("status", ["queued", "running", "done", "failed"]).notNull().default("queued"),
  prompt: mediumtext("prompt").notNull(),
  model: varchar("model", { length: 120 }).notNull(),
  params: json("params").$type<Record<string, unknown>>().notNull(),
  doorState: mysqlEnum("door_state", ["open", "closed"]).notNull().default("closed"),
  aspect: mysqlEnum("aspect", ["square", "portrait"]).notNull().default("square"),
  labeled: boolean("labeled").notNull().default(true),
  predictionId: varchar("prediction_id", { length: 80 }),
  fileKey: varchar("file_key", { length: 255 }),
  thumbKey: varchar("thumb_key", { length: 255 }),
  costUsd: decimal("cost_usd", { precision: 8, scale: 4, mode: "number" }).notNull().default(0),
  favorite: boolean("favorite").notNull().default(false),
  deletedAt: datetime("deleted_at", { mode: "date" }),
  error: text("error"),
  createdBy: int("created_by"),
  createdAt: now(),
  updatedAt: updated(),
}, (t) => [index("renderings_project").on(t.projectId), index("renderings_created").on(t.createdAt)]);

export const referenceImages = mysqlTable("reference_images", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 160 }).notNull().default(""),
  fileKey: varchar("file_key", { length: 255 }).notNull(),
  thumbKey: varchar("thumb_key", { length: 255 }).notNull(),
  kind: mysqlEnum("kind", ["real", "concept"]).notNull().default("concept"),
  tags: json("tags").$type<RefTags>().notNull(),
  sourceProjectId: int("source_project_id"),
  sourceRenderingId: int("source_rendering_id"),
  active: boolean("active").notNull().default(true),
  createdAt: now(),
});

export const notifications = mysqlTable("notifications", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  userId: int("user_id").notNull(),
  projectId: int("project_id"),
  type: varchar("type", { length: 40 }).notNull(),
  data: json("data").$type<Record<string, unknown>>(),
  readAt: datetime("read_at", { mode: "date" }),
  createdAt: now(),
}, (t) => [index("notifications_user").on(t.userId, t.readAt)]);

export const messagesLog = mysqlTable("messages_log", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  channel: varchar("channel", { length: 20 }).notNull(),
  toAddr: varchar("to_addr", { length: 190 }).notNull(),
  subject: varchar("subject", { length: 255 }),
  status: varchar("status", { length: 20 }).notNull(),
  error: text("error"),
  projectId: int("project_id"),
  createdAt: now(),
});

export const jobs = mysqlTable("jobs", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  type: varchar("type", { length: 60 }).notNull(),
  payload: json("payload").notNull(),
  status: mysqlEnum("status", ["pending", "running", "done", "failed"]).notNull().default("pending"),
  attempts: int("attempts").notNull().default(0),
  runAt: datetime("run_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  lockedUntil: datetime("locked_until", { mode: "date" }),
  lastError: text("last_error"),
  dedupeKey: varchar("dedupe_key", { length: 160 }),
  createdAt: now(),
}, (t) => [index("jobs_due").on(t.status, t.runAt), uniqueIndex("jobs_dedupe").on(t.dedupeKey)]);

export const rateLimits = mysqlTable("rate_limits", {
  key: varchar("rl_key", { length: 191 }).primaryKey(),
  count: int("count").notNull().default(0),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
});

/** Cache of hard email checks (self-service estimates). */
export const emailChecks = mysqlTable("email_checks", {
  email: varchar("email", { length: 254 }).primaryKey(),
  ok: boolean("ok").notNull(),
  reason: varchar("reason", { length: 120 }).notNull().default(""),
  checkedAt: datetime("checked_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`),
});
