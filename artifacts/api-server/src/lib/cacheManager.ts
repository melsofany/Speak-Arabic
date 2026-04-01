import { logger } from "./logger";

/**
 * نظام إدارة الذاكرة المؤقتة (Cache) باستخدام Redis
 * Redis Cache Manager for Real-time Price Data
 * يدعم التخزين المؤقت للأسعار والبيانات التاريخية والنتائج المحسوبة
 */

export interface CacheConfig {
  host: string;
  port: number;
  password?: string;
  db: number;
  ttl: number; // Time to live in seconds
}

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

/**
 * نظام Cache محلي (في الذاكرة) - بديل عن Redis للتطوير
 * In-memory cache system (alternative to Redis for development)
 */
class InMemoryCache {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // تنظيف البيانات المنتهية الصلاحية كل 60 ثانية
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60000);
  }

  /**
   * حفظ بيانات في الذاكرة المؤقتة
   * Set cache entry
   */
  set<T>(key: string, value: T, ttl: number = 300): void {
    this.cache.set(key, {
      data: value,
      timestamp: Date.now(),
      ttl,
    });
    logger.debug({ key, ttl }, "تم حفظ البيانات في الذاكرة المؤقتة");
  }

  /**
   * الحصول على بيانات من الذاكرة المؤقتة
   * Get cache entry
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    // التحقق من انتهاء الصلاحية
    const age = (Date.now() - entry.timestamp) / 1000;
    if (age > entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * حذف بيانات من الذاكرة المؤقتة
   * Delete cache entry
   */
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * حذف جميع البيانات التي تطابق نمط معين
   * Delete entries matching pattern
   */
  deletePattern(pattern: string): number {
    const regex = new RegExp(pattern);
    let count = 0;

    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        this.cache.delete(key);
        count++;
      }
    }

    return count;
  }

  /**
   * مسح جميع البيانات
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
    logger.info("تم مسح جميع بيانات الذاكرة المؤقتة");
  }

  /**
   * الحصول على إحصائيات الذاكرة المؤقتة
   * Get cache statistics
   */
  getStats(): {
    size: number;
    keys: string[];
  } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }

  /**
   * تنظيف البيانات المنتهية الصلاحية
   * Cleanup expired entries
   */
  private cleanup(): void {
    let cleaned = 0;
    const now = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      const age = (now - entry.timestamp) / 1000;
      if (age > entry.ttl) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.debug({ cleaned }, "تم تنظيف البيانات المنتهية الصلاحية");
    }
  }

  /**
   * إيقاف نظام التنظيف
   * Stop cleanup interval
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
    this.clear();
  }
}

// إنشاء مثيل واحد من الـ cache
const cacheManager = new InMemoryCache();

/**
 * حفظ سعر العملة في الذاكرة المؤقتة
 * Cache exchange price
 */
export function cachePrice(
  exchange: string,
  symbol: string,
  price: {
    bid: number;
    ask: number;
    timestamp: number;
  },
  ttl: number = 6
): void {
  const key = `price:${exchange}:${symbol}`;
  cacheManager.set(key, price, ttl);
}

/**
 * الحصول على سعر العملة من الذاكرة المؤقتة
 * Get cached exchange price
 */
export function getCachedPrice(
  exchange: string,
  symbol: string
): { bid: number; ask: number; timestamp: number } | null {
  const key = `price:${exchange}:${symbol}`;
  return cacheManager.get(key);
}

/**
 * حفظ فرص المراجعة في الذاكرة المؤقتة
 * Cache arbitrage opportunities
 */
export function cacheArbitrageOpportunities(
  opportunities: any[],
  ttl: number = 30
): void {
  const key = "arbitrage:opportunities";
  cacheManager.set(key, opportunities, ttl);
}

/**
 * الحصول على فرص المراجعة من الذاكرة المؤقتة
 * Get cached arbitrage opportunities
 */
export function getCachedArbitrageOpportunities(): any[] | null {
  const key = "arbitrage:opportunities";
  return cacheManager.get(key);
}

/**
 * حفظ بيانات تاريخية في الذاكرة المؤقتة
 * Cache historical price data
 */
export function cacheHistoricalData(
  symbol: string,
  timeframe: string,
  data: any[],
  ttl: number = 3600
): void {
  const key = `history:${symbol}:${timeframe}`;
  cacheManager.set(key, data, ttl);
}

/**
 * الحصول على بيانات تاريخية من الذاكرة المؤقتة
 * Get cached historical data
 */
export function getCachedHistoricalData(
  symbol: string,
  timeframe: string
): any[] | null {
  const key = `history:${symbol}:${timeframe}`;
  return cacheManager.get(key);
}

/**
 * حفظ نتائج التحليل في الذاكرة المؤقتة
 * Cache analysis results
 */
export function cacheAnalysisResults(
  symbol: string,
  analysisType: string,
  results: any,
  ttl: number = 300
): void {
  const key = `analysis:${symbol}:${analysisType}`;
  cacheManager.set(key, results, ttl);
}

/**
 * الحصول على نتائج التحليل من الذاكرة المؤقتة
 * Get cached analysis results
 */
export function getCachedAnalysisResults(
  symbol: string,
  analysisType: string
): any | null {
  const key = `analysis:${symbol}:${analysisType}`;
  return cacheManager.get(key);
}

/**
 * حفظ بيانات المحفظة في الذاكرة المؤقتة
 * Cache wallet balance
 */
export function cacheWalletBalance(
  exchange: string,
  balance: any,
  ttl: number = 60
): void {
  const key = `wallet:${exchange}`;
  cacheManager.set(key, balance, ttl);
}

/**
 * الحصول على بيانات المحفظة من الذاكرة المؤقتة
 * Get cached wallet balance
 */
export function getCachedWalletBalance(exchange: string): any | null {
  const key = `wallet:${exchange}`;
  return cacheManager.get(key);
}

/**
 * حفظ حالة الطلب في الذاكرة المؤقتة
 * Cache order status
 */
export function cacheOrderStatus(
  exchange: string,
  orderId: string,
  status: any,
  ttl: number = 300
): void {
  const key = `order:${exchange}:${orderId}`;
  cacheManager.set(key, status, ttl);
}

/**
 * الحصول على حالة الطلب من الذاكرة المؤقتة
 * Get cached order status
 */
export function getCachedOrderStatus(
  exchange: string,
  orderId: string
): any | null {
  const key = `order:${exchange}:${orderId}`;
  return cacheManager.get(key);
}

/**
 * حذف جميع أسعار العملات من الذاكرة المؤقتة
 * Clear all prices from cache
 */
export function clearPriceCache(): number {
  return cacheManager.deletePattern("^price:");
}

/**
 * حذف جميع بيانات المحفظة من الذاكرة المؤقتة
 * Clear all wallet data from cache
 */
export function clearWalletCache(): number {
  return cacheManager.deletePattern("^wallet:");
}

/**
 * حذف جميع بيانات الطلبات من الذاكرة المؤقتة
 * Clear all orders from cache
 */
export function clearOrderCache(): number {
  return cacheManager.deletePattern("^order:");
}

/**
 * حذف جميع البيانات التاريخية من الذاكرة المؤقتة
 * Clear all historical data from cache
 */
export function clearHistoryCache(): number {
  return cacheManager.deletePattern("^history:");
}

/**
 * حذف جميع نتائج التحليل من الذاكرة المؤقتة
 * Clear all analysis results from cache
 */
export function clearAnalysisCache(): number {
  return cacheManager.deletePattern("^analysis:");
}

/**
 * مسح الذاكرة المؤقتة بالكامل
 * Clear entire cache
 */
export function clearAllCache(): void {
  cacheManager.clear();
}

/**
 * الحصول على إحصائيات الذاكرة المؤقتة
 * Get cache statistics
 */
export function getCacheStats(): {
  size: number;
  keys: string[];
} {
  return cacheManager.getStats();
}

/**
 * إيقاف نظام الذاكرة المؤقتة
 * Shutdown cache system
 */
export function shutdownCache(): void {
  cacheManager.destroy();
}

export default cacheManager;
