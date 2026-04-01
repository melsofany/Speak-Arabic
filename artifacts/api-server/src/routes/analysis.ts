import { Router, type IRouter } from "express";
import {
  analyzeTechnicalIndicators,
  analyzeSentiment,
  generateAlerts,
  calculateRSI,
  calculateSMA,
  calculateEMA,
  calculateMACD,
  calculateBollingerBands,
  calculateATR,
  calculateStochastic,
  calculateOBV,
  calculateADX,
  type PriceData,
} from "../lib/aiAnalysisEngine";

const router: IRouter = Router();

/**
 * POST /api/analysis/technical
 * تحليل المؤشرات الفنية الشاملة
 * Comprehensive technical analysis
 */
router.post("/technical", async (req, res) => {
  try {
    const { symbol, priceData } = req.body;

    if (!symbol || !Array.isArray(priceData) || priceData.length === 0) {
      res.status(400).json({
        error: "symbol and priceData array are required",
      });
      return;
    }

    const indicators = analyzeTechnicalIndicators(symbol, priceData as PriceData[]);
    res.json(indicators);
  } catch (err) {
    req.log.error({ err }, "Error analyzing technical indicators");
    res.status(500).json({
      error: "Failed to analyze technical indicators",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/sentiment
 * تحليل المشاعر والتوقعات
 * Sentiment analysis
 */
router.post("/sentiment", async (req, res) => {
  try {
    const { symbol, priceData } = req.body;

    if (!symbol || !Array.isArray(priceData) || priceData.length === 0) {
      res.status(400).json({
        error: "symbol and priceData array are required",
      });
      return;
    }

    const technicalIndicators = analyzeTechnicalIndicators(symbol, priceData as PriceData[]);
    const sentiment = analyzeSentiment(symbol, priceData as PriceData[], technicalIndicators);

    res.json(sentiment);
  } catch (err) {
    req.log.error({ err }, "Error analyzing sentiment");
    res.status(500).json({
      error: "Failed to analyze sentiment",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/alerts
 * توليد التنبيهات الذكية
 * Generate smart alerts
 */
router.post("/alerts", async (req, res) => {
  try {
    const { symbol, priceData } = req.body;

    if (!symbol || !Array.isArray(priceData) || priceData.length === 0) {
      res.status(400).json({
        error: "symbol and priceData array are required",
      });
      return;
    }

    const technicalIndicators = analyzeTechnicalIndicators(symbol, priceData as PriceData[]);
    const sentiment = analyzeSentiment(symbol, priceData as PriceData[], technicalIndicators);
    const alerts = generateAlerts(symbol, technicalIndicators, sentiment);

    res.json({
      symbol,
      timestamp: Date.now(),
      alerts,
      technicalIndicators,
      sentiment,
    });
  } catch (err) {
    req.log.error({ err }, "Error generating alerts");
    res.status(500).json({
      error: "Failed to generate alerts",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/rsi
 * حساب مؤشر القوة النسبية
 * Calculate RSI
 */
router.post("/rsi", async (req, res) => {
  try {
    const { prices, period } = req.body;

    if (!Array.isArray(prices) || prices.length === 0) {
      res.status(400).json({ error: "prices array is required" });
      return;
    }

    const rsi = calculateRSI(prices, period || 14);
    res.json({ rsi });
  } catch (err) {
    req.log.error({ err }, "Error calculating RSI");
    res.status(500).json({
      error: "Failed to calculate RSI",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/sma
 * حساب المتوسط المتحرك البسيط
 * Calculate SMA
 */
router.post("/sma", async (req, res) => {
  try {
    const { prices, period } = req.body;

    if (!Array.isArray(prices) || prices.length === 0 || !period) {
      res.status(400).json({ error: "prices array and period are required" });
      return;
    }

    const sma = calculateSMA(prices, period);
    res.json({ sma });
  } catch (err) {
    req.log.error({ err }, "Error calculating SMA");
    res.status(500).json({
      error: "Failed to calculate SMA",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/ema
 * حساب المتوسط المتحرك الأسي
 * Calculate EMA
 */
router.post("/ema", async (req, res) => {
  try {
    const { prices, period } = req.body;

    if (!Array.isArray(prices) || prices.length === 0 || !period) {
      res.status(400).json({ error: "prices array and period are required" });
      return;
    }

    const ema = calculateEMA(prices, period);
    res.json({ ema });
  } catch (err) {
    req.log.error({ err }, "Error calculating EMA");
    res.status(500).json({
      error: "Failed to calculate EMA",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/macd
 * حساب MACD
 * Calculate MACD
 */
router.post("/macd", async (req, res) => {
  try {
    const { prices } = req.body;

    if (!Array.isArray(prices) || prices.length === 0) {
      res.status(400).json({ error: "prices array is required" });
      return;
    }

    const macd = calculateMACD(prices);
    res.json(macd);
  } catch (err) {
    req.log.error({ err }, "Error calculating MACD");
    res.status(500).json({
      error: "Failed to calculate MACD",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/bollinger-bands
 * حساب Bollinger Bands
 * Calculate Bollinger Bands
 */
router.post("/bollinger-bands", async (req, res) => {
  try {
    const { prices, period, stdDevMultiplier } = req.body;

    if (!Array.isArray(prices) || prices.length === 0) {
      res.status(400).json({ error: "prices array is required" });
      return;
    }

    const bands = calculateBollingerBands(
      prices,
      period || 20,
      stdDevMultiplier || 2
    );
    res.json(bands);
  } catch (err) {
    req.log.error({ err }, "Error calculating Bollinger Bands");
    res.status(500).json({
      error: "Failed to calculate Bollinger Bands",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/atr
 * حساب متوسط النطاق الحقيقي
 * Calculate ATR
 */
router.post("/atr", async (req, res) => {
  try {
    const { priceData, period } = req.body;

    if (!Array.isArray(priceData) || priceData.length === 0) {
      res.status(400).json({ error: "priceData array is required" });
      return;
    }

    const atr = calculateATR(priceData as PriceData[], period || 14);
    res.json({ atr });
  } catch (err) {
    req.log.error({ err }, "Error calculating ATR");
    res.status(500).json({
      error: "Failed to calculate ATR",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/stochastic
 * حساب مؤشر Stochastic
 * Calculate Stochastic Oscillator
 */
router.post("/stochastic", async (req, res) => {
  try {
    const { priceData, period } = req.body;

    if (!Array.isArray(priceData) || priceData.length === 0) {
      res.status(400).json({ error: "priceData array is required" });
      return;
    }

    const stochastic = calculateStochastic(priceData as PriceData[], period || 14);
    res.json(stochastic);
  } catch (err) {
    req.log.error({ err }, "Error calculating Stochastic");
    res.status(500).json({
      error: "Failed to calculate Stochastic",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/obv
 * حساب مؤشر On-Balance Volume
 * Calculate OBV
 */
router.post("/obv", async (req, res) => {
  try {
    const { priceData } = req.body;

    if (!Array.isArray(priceData) || priceData.length === 0) {
      res.status(400).json({ error: "priceData array is required" });
      return;
    }

    const obv = calculateOBV(priceData as PriceData[]);
    res.json({ obv });
  } catch (err) {
    req.log.error({ err }, "Error calculating OBV");
    res.status(500).json({
      error: "Failed to calculate OBV",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/analysis/adx
 * حساب مؤشر Average Directional Index
 * Calculate ADX
 */
router.post("/adx", async (req, res) => {
  try {
    const { priceData, period } = req.body;

    if (!Array.isArray(priceData) || priceData.length === 0) {
      res.status(400).json({ error: "priceData array is required" });
      return;
    }

    const adx = calculateADX(priceData as PriceData[], period || 14);
    res.json({ adx });
  } catch (err) {
    req.log.error({ err }, "Error calculating ADX");
    res.status(500).json({
      error: "Failed to calculate ADX",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

export default router;
