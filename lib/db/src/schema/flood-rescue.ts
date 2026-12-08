import { createInsertSchema } from "drizzle-zod";
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const systemSettingsTable = pgTable("system_settings", {
  id: integer("id").primaryKey(),
  settings: jsonb("settings").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertSystemSettingsSchema = createInsertSchema(
  systemSettingsTable,
).omit({ updatedAt: true });
export type InsertSystemSettings = z.infer<typeof insertSystemSettingsSchema>;

export const alertAcknowledgementsTable = pgTable("alert_acknowledgements", {
  id: text("id").primaryKey(),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertAlertAcknowledgementSchema = createInsertSchema(
  alertAcknowledgementsTable,
).omit({ acknowledgedAt: true });
export type InsertAlertAcknowledgement = z.infer<
  typeof insertAlertAcknowledgementSchema
>;

export const telemetryEventsTable = pgTable("telemetry_events", {
  id: serial("id").primaryKey(),
  deviceId: text("device_id").notNull(),
  observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
});
