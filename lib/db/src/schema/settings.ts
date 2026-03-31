import { pgTable, text, real, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const userSettingsTable = pgTable("user_settings", {
  id: integer("id").primaryKey().default(1),
  minProfitPercent: real("min_profit_percent").notNull().default(0.3),
  minLiquidityScore: real("min_liquidity_score").notNull().default(40),
  maxSlippagePercent: real("max_slippage_percent").notNull().default(0.5),
  autoScanIntervalSeconds: integer("auto_scan_interval_seconds").notNull().default(10),
  trackedSymbols: text("tracked_symbols").notNull().default("BTC/USDT,ETH/USDT,BNB/USDT,SOL/USDT,XRP/USDT,USDC/USDT"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const apiKeysTable = pgTable("api_keys", {
  id: integer("id").primaryKey().generatedByDefaultAsIdentity(),
  exchange: text("exchange").notNull().unique(),
  encryptedKey: text("encrypted_key").notNull(),
  encryptedSecret: text("encrypted_secret").notNull(),
  maskedKey: text("masked_key").notNull(),
  addedAt: timestamp("added_at").defaultNow(),
});

export const scanHistoryTable = pgTable("scan_history", {
  id: text("id").primaryKey(),
  scannedAt: timestamp("scanned_at").defaultNow(),
  opportunitiesFound: integer("opportunities_found").notNull().default(0),
  bestProfit: real("best_profit").notNull().default(0),
  symbol: text("symbol"),
  duration: integer("duration").notNull().default(0),
});

export const profitHistoryTable = pgTable("profit_history", {
  id: integer("id").primaryKey().generatedByDefaultAsIdentity(),
  timestamp: timestamp("timestamp").defaultNow(),
  bestOpportunityPercent: real("best_opportunity_percent").notNull().default(0),
  avgOpportunityPercent: real("avg_opportunity_percent").notNull().default(0),
  opportunityCount: integer("opportunity_count").notNull().default(0),
});

export const insertSettingsSchema = createInsertSchema(userSettingsTable).omit({ id: true, updatedAt: true });
export const insertApiKeySchema = createInsertSchema(apiKeysTable).omit({ id: true, addedAt: true });
export const insertScanHistorySchema = createInsertSchema(scanHistoryTable).omit({ scannedAt: true });
export const insertProfitHistorySchema = createInsertSchema(profitHistoryTable).omit({ id: true, timestamp: true });

export type UserSettings = typeof userSettingsTable.$inferSelect;
export type ApiKey = typeof apiKeysTable.$inferSelect;
export type ScanHistory = typeof scanHistoryTable.$inferSelect;
export type ProfitHistory = typeof profitHistoryTable.$inferSelect;
