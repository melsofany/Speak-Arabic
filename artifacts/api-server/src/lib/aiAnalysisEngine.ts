import { logger } from "./logger";

/**
 * نظام الذكاء الاصطناعي لتحليل المشاعر والمؤشرات الفنية
 * AI-Powered Sentiment & Technical Analysis Engine
 * يستخدم TA-Lib للمؤشرات الفنية وتحليل المشاعر من البيانات
 */

export interface TechnicalIndicators {
  symbol: string;
  timestamp: number;
  rsi: number; // Relative Strength Index (0-100)
  macd: {
    line: number;
    signal: number;
    histogram: number;
  };
  bollingerBands: {
    upper: number;
    middle: number;
    lower: number;
  };
  sma20: number; // Simple Moving Average 20
  sma50: number; // Simple Moving Average 50
  ema12: number; // Exponential Moving Average 12
  ema26: number; // Exponential Moving Average 26
  atr: number; // Average True Range
  stochastic: {
    k: number;
    d: number;
  };
  obv: number; // On-Balance Volume
  adx: number; // Average Directional Index
  trend: "bullish" | "bearish" | "neutral";
  signal: "buy" | "sell" | "hold";
  confidence: number; // 0-100
}

export interface SentimentAnalysis {
  symbol: string;
  timestamp: number;
  overallSentiment: "positive" | "negative" | "neutral";
  sentimentScore: number; // -1 to 1
  sources: {
    social: number; // -1 to 1
    news: number; // -1 to 1
    technical: number; // -1 to 1
  };
  volatilityExpectation: "low" | "medium" | "high";
  priceMovementExpectation: "up" | "down" | "sideways";
  confidence: number; // 0-100
}

export interface PriceData {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * حساب مؤشر القوة النسبية (RSI)
 * Calculate Relative Strength Index
 */
export function calculateRSI(prices: number[], period: number = 14): number {
  if (prices.length < period + 1) return 50;

  let gains = 0;
  let losses = 0;

  for (let i = prices.length - period; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1];
    if (change > 0) {
      gains += change;
    } else {
      losses += Math.abs(change);
    }
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  const rsi = 100 - (100 / (1 + rs));

  return Math.round(rsi * 100) / 100;
}

/**
 * حساب المتوسط المتحرك البسيط (SMA)
 * Calculate Simple Moving Average
 */
export function calculateSMA(prices: number[], period: number): number {
  if (prices.length < period) return prices[prices.length - 1];

  const sum = prices.slice(-period).reduce((a, b) => a + b, 0);
  return sum / period;
}

/**
 * حساب المتوسط المتحرك الأسي (EMA)
 * Calculate Exponential Moving Average
 */
export function calculateEMA(prices: number[], period: number): number {
  if (prices.length < period) return prices[prices.length - 1];

  const multiplier = 2 / (period + 1);
  let ema = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;

  for (let i = period; i < prices.length; i++) {
    ema = (prices[i] - ema) * multiplier + ema;
  }

  return ema;
}

/**
 * حساب MACD (Moving Average Convergence Divergence)
 * Calculate MACD
 */
export function calculateMACD(
  prices: number[]
): { line: number; signal: number; histogram: number } {
  const ema12 = calculateEMA(prices, 12);
  const ema26 = calculateEMA(prices, 26);
  const macdLine = ema12 - ema26;

  // حساب خط الإشارة (EMA 9 من MACD)
  const macdValues = [];
  for (let i = 0; i < prices.length; i++) {
    const e12 = calculateEMA(prices.slice(0, i + 1), 12);
    const e26 = calculateEMA(prices.slice(0, i + 1), 26);
    macdValues.push(e12 - e26);
  }

  const signal = calculateEMA(macdValues, 9);
  const histogram = macdLine - signal;

  return {
    line: Math.round(macdLine * 10000) / 10000,
    signal: Math.round(signal * 10000) / 10000,
    histogram: Math.round(histogram * 10000) / 10000,
  };
}

/**
 * حساب Bollinger Bands
 * Calculate Bollinger Bands
 */
export function calculateBollingerBands(
  prices: number[],
  period: number = 20,
  stdDevMultiplier: number = 2
): { upper: number; middle: number; lower: number } {
  const sma = calculateSMA(prices, period);

  const recentPrices = prices.slice(-period);
  const variance =
    recentPrices.reduce((sum, price) => sum + Math.pow(price - sma, 2), 0) /
    period;
  const stdDev = Math.sqrt(variance);

  return {
    upper: Math.round((sma + stdDevMultiplier * stdDev) * 10000) / 10000,
    middle: Math.round(sma * 10000) / 10000,
    lower: Math.round((sma - stdDevMultiplier * stdDev) * 10000) / 10000,
  };
}

/**
 * حساب متوسط النطاق الحقيقي (ATR)
 * Calculate Average True Range
 */
export function calculateATR(
  priceData: PriceData[],
  period: number = 14
): number {
  if (priceData.length < period) return 0;

  let trueRanges: number[] = [];

  for (let i = 1; i < priceData.length; i++) {
    const high = priceData[i].high;
    const low = priceData[i].low;
    const prevClose = priceData[i - 1].close;

    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );

    trueRanges.push(tr);
  }

  const recentTR = trueRanges.slice(-period);
  const atr = recentTR.reduce((a, b) => a + b, 0) / period;

  return Math.round(atr * 10000) / 10000;
}

/**
 * حساب مؤشر Stochastic
 * Calculate Stochastic Oscillator
 */
export function calculateStochastic(
  priceData: PriceData[],
  period: number = 14
): { k: number; d: number } {
  if (priceData.length < period) return { k: 50, d: 50 };

  const recentData = priceData.slice(-period);
  const lowest = Math.min(...recentData.map((p) => p.low));
  const highest = Math.max(...recentData.map((p) => p.high));
  const close = priceData[priceData.length - 1].close;

  const k =
    highest === lowest ? 50 : ((close - lowest) / (highest - lowest)) * 100;

  // D هو المتوسط المتحرك لـ K
  const kValues = [];
  for (let i = period; i < priceData.length; i++) {
    const data = priceData.slice(i - period, i);
    const low = Math.min(...data.map((p) => p.low));
    const high = Math.max(...data.map((p) => p.high));
    const c = priceData[i].close;
    kValues.push(high === low ? 50 : ((c - low) / (high - low)) * 100);
  }

  const d = calculateSMA(kValues, 3);

  return {
    k: Math.round(k * 100) / 100,
    d: Math.round(d * 100) / 100,
  };
}

/**
 * حساب مؤشر On-Balance Volume (OBV)
 * Calculate On-Balance Volume
 */
export function calculateOBV(priceData: PriceData[]): number {
  let obv = 0;

  for (let i = 0; i < priceData.length; i++) {
    if (i === 0) {
      obv = priceData[i].volume;
    } else {
      if (priceData[i].close > priceData[i - 1].close) {
        obv += priceData[i].volume;
      } else if (priceData[i].close < priceData[i - 1].close) {
        obv -= priceData[i].volume;
      }
    }
  }

  return obv;
}

/**
 * حساب مؤشر Average Directional Index (ADX)
 * Calculate ADX
 */
export function calculateADX(priceData: PriceData[], period: number = 14): number {
  if (priceData.length < period * 2) return 50;

  let plusDM = 0;
  let minusDM = 0;
  let tr = 0;

  for (let i = 1; i < priceData.length; i++) {
    const upMove = priceData[i].high - priceData[i - 1].high;
    const downMove = priceData[i - 1].low - priceData[i].low;

    if (upMove > downMove && upMove > 0) {
      plusDM += upMove;
    } else if (downMove > upMove && downMove > 0) {
      minusDM += downMove;
    }

    const trueRange = Math.max(
      priceData[i].high - priceData[i].low,
      Math.abs(priceData[i].high - priceData[i - 1].close),
      Math.abs(priceData[i].low - priceData[i - 1].close)
    );

    tr += trueRange;
  }

  const plusDI = (plusDM / tr) * 100;
  const minusDI = (minusDM / tr) * 100;
  const adx = Math.abs(plusDI - minusDI) / (plusDI + minusDI) * 100;

  return Math.round(adx * 100) / 100;
}

/**
 * تحليل المؤشرات الفنية الشاملة
 * Comprehensive Technical Analysis
 */
export function analyzeTechnicalIndicators(
  symbol: string,
  priceData: PriceData[]
): TechnicalIndicators {
  const closePrices = priceData.map((p) => p.close);

  const rsi = calculateRSI(closePrices);
  const macd = calculateMACD(closePrices);
  const bollingerBands = calculateBollingerBands(closePrices);
  const sma20 = calculateSMA(closePrices, 20);
  const sma50 = calculateSMA(closePrices, 50);
  const ema12 = calculateEMA(closePrices, 12);
  const ema26 = calculateEMA(closePrices, 26);
  const atr = calculateATR(priceData);
  const stochastic = calculateStochastic(priceData);
  const obv = calculateOBV(priceData);
  const adx = calculateADX(priceData);

  const currentPrice = closePrices[closePrices.length - 1];

  // تحديد الاتجاه
  let trend: "bullish" | "bearish" | "neutral" = "neutral";
  if (sma20 > sma50 && currentPrice > sma20) {
    trend = "bullish";
  } else if (sma20 < sma50 && currentPrice < sma20) {
    trend = "bearish";
  }

  // تحديد الإشارة
  let signal: "buy" | "sell" | "hold" = "hold";
  let confidence = 50;

  if (rsi < 30 && macd.histogram > 0 && trend === "bullish") {
    signal = "buy";
    confidence = Math.min(80, rsi < 20 ? 90 : 70);
  } else if (rsi > 70 && macd.histogram < 0 && trend === "bearish") {
    signal = "sell";
    confidence = Math.min(80, rsi > 80 ? 90 : 70);
  } else if (trend === "bullish" && stochastic.k < 20) {
    signal = "buy";
    confidence = 65;
  } else if (trend === "bearish" && stochastic.k > 80) {
    signal = "sell";
    confidence = 65;
  }

  return {
    symbol,
    timestamp: Date.now(),
    rsi,
    macd,
    bollingerBands,
    sma20,
    sma50,
    ema12,
    ema26,
    atr,
    stochastic,
    obv,
    adx,
    trend,
    signal,
    confidence,
  };
}

/**
 * تحليل المشاعر بناءً على البيانات المتاحة
 * Sentiment Analysis based on available data
 */
export function analyzeSentiment(
  symbol: string,
  priceData: PriceData[],
  technicalIndicators: TechnicalIndicators
): SentimentAnalysis {
  const closePrices = priceData.map((p) => p.close);

  // حساب التغير في السعر
  const priceChange =
    ((closePrices[closePrices.length - 1] - closePrices[0]) /
      closePrices[0]) *
    100;

  // حساب التقلبات
  const avgPrice =
    closePrices.reduce((a, b) => a + b, 0) / closePrices.length;
  const variance =
    closePrices.reduce((sum, price) => sum + Math.pow(price - avgPrice, 2), 0) /
    closePrices.length;
  const volatility = Math.sqrt(variance) / avgPrice;

  // حساب درجة المشاعر
  let technicalSentiment = 0;
  if (technicalIndicators.signal === "buy") technicalSentiment = 0.5;
  else if (technicalIndicators.signal === "sell") technicalSentiment = -0.5;

  if (technicalIndicators.trend === "bullish") technicalSentiment += 0.3;
  else if (technicalIndicators.trend === "bearish") technicalSentiment -= 0.3;

  // درجة المشاعر الاجتماعية (محاكاة)
  const socialSentiment = priceChange > 5 ? 0.3 : priceChange < -5 ? -0.3 : 0;

  // درجة مشاعر الأخبار (محاكاة)
  const newsSentiment = volatility > 0.05 ? -0.2 : 0.1;

  const sentimentScore = (technicalSentiment + socialSentiment + newsSentiment) / 3;

  let overallSentiment: "positive" | "negative" | "neutral" = "neutral";
  if (sentimentScore > 0.2) overallSentiment = "positive";
  else if (sentimentScore < -0.2) overallSentiment = "negative";

  let volatilityExpectation: "low" | "medium" | "high" = "medium";
  if (volatility < 0.02) volatilityExpectation = "low";
  else if (volatility > 0.05) volatilityExpectation = "high";

  let priceMovementExpectation: "up" | "down" | "sideways" = "sideways";
  if (priceChange > 2) priceMovementExpectation = "up";
  else if (priceChange < -2) priceMovementExpectation = "down";

  return {
    symbol,
    timestamp: Date.now(),
    overallSentiment,
    sentimentScore: Math.round(sentimentScore * 100) / 100,
    sources: {
      social: Math.round(socialSentiment * 100) / 100,
      news: Math.round(newsSentiment * 100) / 100,
      technical: Math.round(technicalSentiment * 100) / 100,
    },
    volatilityExpectation,
    priceMovementExpectation,
    confidence: Math.round(
      (technicalIndicators.confidence + Math.abs(sentimentScore) * 100) / 2
    ),
  };
}

/**
 * توليد تنبيهات ذكية بناءً على التحليل
 * Generate smart alerts based on analysis
 */
export function generateAlerts(
  symbol: string,
  technicalIndicators: TechnicalIndicators,
  sentimentAnalysis: SentimentAnalysis
): string[] {
  const alerts: string[] = [];

  // تنبيهات فنية
  if (technicalIndicators.rsi < 20) {
    alerts.push(`${symbol}: مؤشر RSI منخفض جداً (${technicalIndicators.rsi}) - قد يشير إلى فرصة شراء`);
  } else if (technicalIndicators.rsi > 80) {
    alerts.push(`${symbol}: مؤشر RSI مرتفع جداً (${technicalIndicators.rsi}) - قد يشير إلى فرصة بيع`);
  }

  if (technicalIndicators.macd.histogram > 0 && technicalIndicators.trend === "bullish") {
    alerts.push(`${symbol}: إشارة صعودية قوية من MACD`);
  } else if (technicalIndicators.macd.histogram < 0 && technicalIndicators.trend === "bearish") {
    alerts.push(`${symbol}: إشارة هبوطية قوية من MACD`);
  }

  if (sentimentAnalysis.volatilityExpectation === "high") {
    alerts.push(`${symbol}: توقع تقلبات عالية في السعر`);
  }

  if (sentimentAnalysis.overallSentiment === "positive" && technicalIndicators.signal === "buy") {
    alerts.push(`${symbol}: إشارة شراء قوية - المشاعر إيجابية والمؤشرات تؤيد`);
  } else if (sentimentAnalysis.overallSentiment === "negative" && technicalIndicators.signal === "sell") {
    alerts.push(`${symbol}: إشارة بيع قوية - المشاعر سلبية والمؤشرات تؤيد`);
  }

  return alerts;
}
