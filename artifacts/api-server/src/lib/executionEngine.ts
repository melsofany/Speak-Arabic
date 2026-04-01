import { logger } from "./logger";
import ccxt from "ccxt";
import { db } from "@workspace/db";
import { apiKeysTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { createDecipheriv, scryptSync } from "crypto";

/**
 * نظام التنفيذ الآلي للصفقات
 * Automated Trading Execution Engine
 * يدعم التنفيذ الفوري للصفقات عبر CCXT مع إدارة الطلبات والمحافظ
 */

export interface ExecutionOrder {
  id: string;
  exchange: string;
  symbol: string;
  side: "buy" | "sell";
  amount: number;
  price?: number;
  orderType: "market" | "limit";
  status: "pending" | "filled" | "partial" | "cancelled" | "failed";
  filledAmount: number;
  filledPrice: number;
  fee: number;
  timestamp: number;
  expiresAt?: number;
  notes?: string;
}

export interface ExecutionResult {
  success: boolean;
  orderId?: string;
  exchange: string;
  symbol: string;
  side: "buy" | "sell";
  amount: number;
  filledAmount: number;
  averagePrice: number;
  totalCost: number;
  fee: number;
  status: string;
  error?: string;
  timestamp: number;
}

export interface WalletBalance {
  exchange: string;
  currency: string;
  free: number;
  used: number;
  total: number;
  percentage: number;
}

// Cache for exchange instances
const exchangeInstances: Map<string, any> = new Map();
const ENCRYPTION_KEY = process.env.SESSION_SECRET ?? "default-dev-key-change-in-prod!!";

/**
 * فك تشفير مفتاح API المخزن
 * Decrypt stored API key
 */
function decrypt(text: string): string {
  const [ivHex, encHex] = text.split(":");
  const key = scryptSync(ENCRYPTION_KEY, "salt", 32);
  const iv = Buffer.from(ivHex, "hex");
  const encrypted = Buffer.from(encHex, "hex");
  const decipher = createDecipheriv("aes-256-cbc", key, iv);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/**
 * الحصول على مثيل من منصة التداول
 * Get or create exchange instance
 */
async function getExchangeInstance(exchangeName: string): Promise<any> {
  if (exchangeInstances.has(exchangeName)) {
    return exchangeInstances.get(exchangeName);
  }

  try {
    // البحث عن مفاتيح API المخزنة
    const apiKeyRow = await db.select().from(apiKeysTable).where(eq(apiKeysTable.exchange, exchangeName));
    
    if (apiKeyRow.length === 0) {
      throw new Error(`لم يتم العثور على مفاتيح API للمنصة: ${exchangeName}`);
    }

    const { encryptedKey, encryptedSecret } = apiKeyRow[0];
    const apiKey = decrypt(encryptedKey);
    const apiSecret = decrypt(encryptedSecret);

    // إنشاء مثيل من CCXT
    const ExchangeClass = (ccxt as any)[exchangeName];
    if (!ExchangeClass) {
      throw new Error(`المنصة غير مدعومة: ${exchangeName}`);
    }

    const exchange = new ExchangeClass({
      apiKey,
      secret: apiSecret,
      enableRateLimit: true,
      options: {
        defaultType: "spot",
      },
    });

    exchangeInstances.set(exchangeName, exchange);
    logger.info({ exchange: exchangeName }, "تم إنشاء مثيل المنصة بنجاح");
    
    return exchange;
  } catch (err) {
    logger.error({ err, exchange: exchangeName }, "فشل في إنشاء مثيل المنصة");
    throw err;
  }
}

/**
 * تنفيذ أمر شراء أو بيع فوري
 * Execute market order (buy/sell)
 */
export async function executeMarketOrder(
  exchange: string,
  symbol: string,
  side: "buy" | "sell",
  amount: number,
  maxSlippagePercent: number = 0.5
): Promise<ExecutionResult> {
  const startTime = Date.now();
  const orderId = `${exchange}:${symbol}:${side}:${startTime}`;

  try {
    const exchangeInstance = await getExchangeInstance(exchange);

    // الحصول على السعر الحالي
    const ticker = await exchangeInstance.fetchTicker(symbol);
    const currentPrice = side === "buy" ? ticker.ask : ticker.bid;

    if (!currentPrice) {
      throw new Error("لم يتمكن من الحصول على السعر الحالي");
    }

    // حساب السعر مع الانزلاق المسموح
    const slippageAmount = (currentPrice * maxSlippagePercent) / 100;
    const limitPrice = side === "buy" 
      ? currentPrice + slippageAmount 
      : currentPrice - slippageAmount;

    logger.info(
      { exchange, symbol, side, amount, currentPrice, limitPrice },
      "جاري تنفيذ أمر السوق"
    );

    // تنفيذ الأمر
    const order = await exchangeInstance.createMarketOrder(
      symbol,
      side,
      amount,
      currentPrice
    );

    const filledAmount = order.filled || amount;
    const averagePrice = order.average || currentPrice;
    const totalCost = filledAmount * averagePrice;
    const fee = order.fee?.cost || 0;

    const result: ExecutionResult = {
      success: true,
      orderId: order.id,
      exchange,
      symbol,
      side,
      amount,
      filledAmount,
      averagePrice,
      totalCost,
      fee,
      status: order.status,
      timestamp: Date.now(),
    };

    logger.info(result, "تم تنفيذ الأمر بنجاح");
    return result;
  } catch (err) {
    logger.error({ err, exchange, symbol, side, amount }, "فشل في تنفيذ الأمر");
    
    return {
      success: false,
      exchange,
      symbol,
      side,
      amount,
      filledAmount: 0,
      averagePrice: 0,
      totalCost: 0,
      fee: 0,
      status: "failed",
      error: err instanceof Error ? err.message : "خطأ غير معروف",
      timestamp: Date.now(),
    };
  }
}

/**
 * تنفيذ أمر محدد السعر
 * Execute limit order
 */
export async function executeLimitOrder(
  exchange: string,
  symbol: string,
  side: "buy" | "sell",
  amount: number,
  price: number,
  timeInForce: "GTC" | "IOC" | "FOK" = "GTC"
): Promise<ExecutionResult> {
  const startTime = Date.now();
  const orderId = `${exchange}:${symbol}:${side}:limit:${startTime}`;

  try {
    const exchangeInstance = await getExchangeInstance(exchange);

    logger.info(
      { exchange, symbol, side, amount, price, timeInForce },
      "جاري تنفيذ أمر محدد السعر"
    );

    const order = await exchangeInstance.createLimitOrder(
      symbol,
      side,
      amount,
      price,
      { timeInForce }
    );

    const filledAmount = order.filled || 0;
    const averagePrice = order.average || price;
    const totalCost = filledAmount * averagePrice;
    const fee = order.fee?.cost || 0;

    const result: ExecutionResult = {
      success: order.status === "closed",
      orderId: order.id,
      exchange,
      symbol,
      side,
      amount,
      filledAmount,
      averagePrice,
      totalCost,
      fee,
      status: order.status,
      timestamp: Date.now(),
    };

    logger.info(result, "تم تنفيذ أمر محدد السعر");
    return result;
  } catch (err) {
    logger.error({ err, exchange, symbol, side, amount, price }, "فشل في تنفيذ أمر محدد السعر");
    
    return {
      success: false,
      exchange,
      symbol,
      side,
      amount,
      filledAmount: 0,
      averagePrice: 0,
      totalCost: 0,
      fee: 0,
      status: "failed",
      error: err instanceof Error ? err.message : "خطأ غير معروف",
      timestamp: Date.now(),
    };
  }
}

/**
 * تنفيذ صفقة مراجعة ثنائية (شراء من منصة وبيع في أخرى)
 * Execute arbitrage trade (buy from one exchange, sell to another)
 */
export async function executeArbitrageTrade(
  buyExchange: string,
  sellExchange: string,
  symbol: string,
  amount: number,
  maxSlippagePercent: number = 0.5
): Promise<{
  success: boolean;
  buyResult: ExecutionResult;
  sellResult: ExecutionResult;
  netProfit: number;
  netProfitPercent: number;
  error?: string;
}> {
  try {
    logger.info(
      { buyExchange, sellExchange, symbol, amount },
      "جاري تنفيذ صفقة المراجعة"
    );

    // تنفيذ الشراء
    const buyResult = await executeMarketOrder(
      buyExchange,
      symbol,
      "buy",
      amount,
      maxSlippagePercent
    );

    if (!buyResult.success) {
      return {
        success: false,
        buyResult,
        sellResult: {
          success: false,
          exchange: sellExchange,
          symbol,
          side: "sell",
          amount,
          filledAmount: 0,
          averagePrice: 0,
          totalCost: 0,
          fee: 0,
          status: "failed",
          error: "لم يتم تنفيذ الشراء",
          timestamp: Date.now(),
        },
        netProfit: 0,
        netProfitPercent: 0,
        error: "فشل الشراء",
      };
    }

    // انتظار قليل قبل البيع
    await new Promise(resolve => setTimeout(resolve, 1000));

    // تنفيذ البيع
    const sellResult = await executeMarketOrder(
      sellExchange,
      symbol,
      "sell",
      buyResult.filledAmount,
      maxSlippagePercent
    );

    const totalCost = buyResult.totalCost + buyResult.fee;
    const totalRevenue = sellResult.totalCost - sellResult.fee;
    const netProfit = totalRevenue - totalCost;
    const netProfitPercent = (netProfit / totalCost) * 100;

    const result = {
      success: sellResult.success,
      buyResult,
      sellResult,
      netProfit,
      netProfitPercent,
    };

    logger.info(result, "تم إكمال صفقة المراجعة");
    return result;
  } catch (err) {
    logger.error({ err, buyExchange, sellExchange, symbol, amount }, "فشل في تنفيذ صفقة المراجعة");
    
    return {
      success: false,
      buyResult: {
        success: false,
        exchange: buyExchange,
        symbol,
        side: "buy",
        amount,
        filledAmount: 0,
        averagePrice: 0,
        totalCost: 0,
        fee: 0,
        status: "failed",
        error: err instanceof Error ? err.message : "خطأ غير معروف",
        timestamp: Date.now(),
      },
      sellResult: {
        success: false,
        exchange: sellExchange,
        symbol,
        side: "sell",
        amount,
        filledAmount: 0,
        averagePrice: 0,
        totalCost: 0,
        fee: 0,
        status: "failed",
        error: "لم يتم تنفيذ البيع",
        timestamp: Date.now(),
      },
      netProfit: 0,
      netProfitPercent: 0,
      error: err instanceof Error ? err.message : "خطأ غير معروف",
    };
  }
}

/**
 * الحصول على أرصدة المحفظة
 * Get wallet balances
 */
export async function getWalletBalance(exchange: string): Promise<WalletBalance[]> {
  try {
    const exchangeInstance = await getExchangeInstance(exchange);
    const balance = await exchangeInstance.fetchBalance();

    const balances: WalletBalance[] = [];
    const totalValue = Object.values(balance).reduce((sum: number, curr: any) => {
      return sum + (curr.total || 0) * (curr.price || 1);
    }, 0);

    for (const [currency, data] of Object.entries(balance)) {
      if (currency === "free" || currency === "used" || currency === "total") continue;

      const currencyData = data as any;
      const total = currencyData.total || 0;
      const percentage = totalValue > 0 ? (total / totalValue) * 100 : 0;

      balances.push({
        exchange,
        currency,
        free: currencyData.free || 0,
        used: currencyData.used || 0,
        total,
        percentage,
      });
    }

    logger.info({ exchange, balanceCount: balances.length }, "تم جلب أرصدة المحفظة");
    return balances;
  } catch (err) {
    logger.error({ err, exchange }, "فشل في جلب أرصدة المحفظة");
    return [];
  }
}

/**
 * إلغاء أمر مفتوح
 * Cancel open order
 */
export async function cancelOrder(
  exchange: string,
  symbol: string,
  orderId: string
): Promise<boolean> {
  try {
    const exchangeInstance = await getExchangeInstance(exchange);
    await exchangeInstance.cancelOrder(orderId, symbol);
    logger.info({ exchange, symbol, orderId }, "تم إلغاء الأمر بنجاح");
    return true;
  } catch (err) {
    logger.error({ err, exchange, symbol, orderId }, "فشل في إلغاء الأمر");
    return false;
  }
}

/**
 * الحصول على حالة الأمر
 * Get order status
 */
export async function getOrderStatus(
  exchange: string,
  symbol: string,
  orderId: string
): Promise<ExecutionOrder | null> {
  try {
    const exchangeInstance = await getExchangeInstance(exchange);
    const order = await exchangeInstance.fetchOrder(orderId, symbol);

    return {
      id: order.id,
      exchange,
      symbol,
      side: order.side,
      amount: order.amount,
      price: order.price,
      orderType: order.type,
      status: order.status,
      filledAmount: order.filled || 0,
      filledPrice: order.average || 0,
      fee: order.fee?.cost || 0,
      timestamp: order.timestamp || Date.now(),
    };
  } catch (err) {
    logger.error({ err, exchange, symbol, orderId }, "فشل في جلب حالة الأمر");
    return null;
  }
}

/**
 * تنظيف ذاكرة التخزين المؤقت
 * Clear exchange cache
 */
export function clearExchangeCache(exchange?: string): void {
  if (exchange) {
    exchangeInstances.delete(exchange);
    logger.info({ exchange }, "تم مسح ذاكرة التخزين المؤقت للمنصة");
  } else {
    exchangeInstances.clear();
    logger.info("تم مسح جميع ذاكرات التخزين المؤقت");
  }
}
