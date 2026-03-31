import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { userSettingsTable, apiKeysTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

const router: IRouter = Router();

// Encrypt/decrypt using AES-256-CBC
const ENCRYPTION_KEY = process.env.SESSION_SECRET ?? "default-dev-key-change-in-prod!!";

function encrypt(text: string): string {
  const key = scryptSync(ENCRYPTION_KEY, "salt", 32);
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return iv.toString("hex") + ":" + encrypted.toString("hex");
}

function decrypt(text: string): string {
  const [ivHex, encHex] = text.split(":");
  const key = scryptSync(ENCRYPTION_KEY, "salt", 32);
  const iv = Buffer.from(ivHex, "hex");
  const encrypted = Buffer.from(encHex, "hex");
  const decipher = createDecipheriv("aes-256-cbc", key, iv);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

function maskKey(key: string): string {
  if (key.length <= 6) return "****";
  return "****" + key.slice(-6);
}

// GET /api/settings
router.get("/", async (req, res) => {
  try {
    // Upsert default settings
    await db.insert(userSettingsTable).values({ id: 1 }).onConflictDoNothing();
    const [settings] = await db.select().from(userSettingsTable).where(eq(userSettingsTable.id, 1));
    const apiKeys = await db.select().from(apiKeysTable);

    res.json({
      minProfitPercent: settings.minProfitPercent,
      minLiquidityScore: settings.minLiquidityScore,
      maxSlippagePercent: settings.maxSlippagePercent,
      autoScanIntervalSeconds: settings.autoScanIntervalSeconds,
      trackedSymbols: settings.trackedSymbols.split(",").filter(Boolean),
      apiKeys: apiKeys.map(k => ({
        exchange: k.exchange,
        hasKey: true,
        maskedKey: k.maskedKey,
        addedAt: k.addedAt?.toISOString(),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Error getting settings");
    res.status(500).json({ error: "Failed to get settings" });
  }
});

// PUT /api/settings
router.put("/", async (req, res) => {
  try {
    const body = req.body;
    const updates: Partial<typeof userSettingsTable.$inferInsert> = {};

    if (typeof body.minProfitPercent === "number") updates.minProfitPercent = body.minProfitPercent;
    if (typeof body.minLiquidityScore === "number") updates.minLiquidityScore = body.minLiquidityScore;
    if (typeof body.maxSlippagePercent === "number") updates.maxSlippagePercent = body.maxSlippagePercent;
    if (typeof body.autoScanIntervalSeconds === "number") updates.autoScanIntervalSeconds = body.autoScanIntervalSeconds;
    if (Array.isArray(body.trackedSymbols)) updates.trackedSymbols = body.trackedSymbols.join(",");

    await db.insert(userSettingsTable).values({ id: 1, ...updates }).onConflictDoUpdate({
      target: userSettingsTable.id,
      set: { ...updates, updatedAt: new Date() },
    });

    const [settings] = await db.select().from(userSettingsTable).where(eq(userSettingsTable.id, 1));
    const apiKeys = await db.select().from(apiKeysTable);

    res.json({
      minProfitPercent: settings.minProfitPercent,
      minLiquidityScore: settings.minLiquidityScore,
      maxSlippagePercent: settings.maxSlippagePercent,
      autoScanIntervalSeconds: settings.autoScanIntervalSeconds,
      trackedSymbols: settings.trackedSymbols.split(",").filter(Boolean),
      apiKeys: apiKeys.map(k => ({
        exchange: k.exchange,
        hasKey: true,
        maskedKey: k.maskedKey,
        addedAt: k.addedAt?.toISOString(),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Error updating settings");
    res.status(500).json({ error: "Failed to update settings" });
  }
});

// POST /api/settings/api-keys
router.post("/api-keys", async (req, res) => {
  try {
    const { exchange, apiKey, apiSecret } = req.body;
    if (!exchange || !apiKey || !apiSecret) {
      res.status(400).json({ error: "exchange, apiKey, and apiSecret are required" });
      return;
    }

    const encryptedKey = encrypt(apiKey);
    const encryptedSecret = encrypt(apiSecret);
    const maskedKey = maskKey(apiKey);

    await db.insert(apiKeysTable).values({
      exchange,
      encryptedKey,
      encryptedSecret,
      maskedKey,
    }).onConflictDoUpdate({
      target: apiKeysTable.exchange,
      set: { encryptedKey, encryptedSecret, maskedKey, addedAt: new Date() },
    });

    res.json({
      exchange,
      hasKey: true,
      maskedKey,
      addedAt: new Date().toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Error saving API key");
    res.status(500).json({ error: "Failed to save API key" });
  }
});

// DELETE /api/settings/api-keys/:exchange
router.delete("/api-keys/:exchange", async (req, res) => {
  try {
    const { exchange } = req.params;
    await db.delete(apiKeysTable).where(eq(apiKeysTable.exchange, exchange));
    res.json({ exchange, hasKey: false });
  } catch (err) {
    req.log.error({ err }, "Error deleting API key");
    res.status(500).json({ error: "Failed to delete API key" });
  }
});

export default router;
