import { Router, type IRouter } from "express";
import {
  getUniswapV2Price,
  executeUniswapV2Swap,
  getPairLiquidity,
  calculatePriceImpact,
  clearProviderCache,
} from "../lib/dexEngine";

const router: IRouter = Router();

/**
 * GET /api/dex/price
 * الحصول على سعر الصرف من Uniswap V2
 * Get swap price from Uniswap V2
 */
router.get("/price", async (req, res) => {
  try {
    const { chain, tokenIn, tokenOut, amountIn } = req.query;

    if (!chain || !tokenIn || !tokenOut || !amountIn) {
      res.status(400).json({
        error: "chain, tokenIn, tokenOut, and amountIn query parameters are required",
      });
      return;
    }

    const price = await getUniswapV2Price(
      chain as string,
      tokenIn as string,
      tokenOut as string,
      amountIn as string
    );

    if (!price) {
      res.status(400).json({ error: "Failed to get price from DEX" });
      return;
    }

    res.json(price);
  } catch (err) {
    req.log.error({ err }, "Error getting DEX price");
    res.status(500).json({
      error: "Failed to get DEX price",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/dex/swap
 * تنفيذ عملية تبديل على Uniswap V2
 * Execute swap on Uniswap V2
 */
router.post("/swap", async (req, res) => {
  try {
    const { chain, privateKey, tokenIn, tokenOut, amountIn, slippagePercent } = req.body;

    if (!chain || !privateKey || !tokenIn || !tokenOut || !amountIn) {
      res.status(400).json({
        error: "chain, privateKey, tokenIn, tokenOut, and amountIn are required",
      });
      return;
    }

    const result = await executeUniswapV2Swap(
      chain,
      privateKey,
      tokenIn,
      tokenOut,
      amountIn,
      slippagePercent || 0.5
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error executing DEX swap");
    res.status(500).json({
      error: "Failed to execute DEX swap",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * GET /api/dex/liquidity/:chain/:pairAddress
 * الحصول على معلومات السيولة
 * Get liquidity info
 */
router.get("/liquidity/:chain/:pairAddress", async (req, res) => {
  try {
    const { chain, pairAddress } = req.params;

    if (!chain || !pairAddress) {
      res.status(400).json({
        error: "chain and pairAddress parameters are required",
      });
      return;
    }

    const liquidity = await getPairLiquidity(chain, pairAddress);

    if (!liquidity) {
      res.status(400).json({ error: "Failed to get liquidity info" });
      return;
    }

    res.json(liquidity);
  } catch (err) {
    req.log.error({ err }, "Error getting liquidity info");
    res.status(500).json({
      error: "Failed to get liquidity info",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/dex/price-impact
 * حساب نسبة التأثير على السعر
 * Calculate price impact
 */
router.post("/price-impact", async (req, res) => {
  try {
    const { reserveIn, reserveOut, amountIn } = req.body;

    if (reserveIn === undefined || reserveOut === undefined || amountIn === undefined) {
      res.status(400).json({
        error: "reserveIn, reserveOut, and amountIn are required",
      });
      return;
    }

    const priceImpact = calculatePriceImpact(
      parseFloat(reserveIn),
      parseFloat(reserveOut),
      parseFloat(amountIn)
    );

    res.json({ priceImpact });
  } catch (err) {
    req.log.error({ err }, "Error calculating price impact");
    res.status(500).json({
      error: "Failed to calculate price impact",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/dex/clear-cache
 * تنظيف ذاكرة التخزين المؤقت
 * Clear provider cache
 */
router.post("/clear-cache", async (req, res) => {
  try {
    const { chain } = req.body;

    clearProviderCache(chain);

    res.json({
      success: true,
      message: chain
        ? `Cache cleared for ${chain}`
        : "All DEX provider caches cleared",
    });
  } catch (err) {
    req.log.error({ err }, "Error clearing DEX cache");
    res.status(500).json({
      error: "Failed to clear DEX cache",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

export default router;
