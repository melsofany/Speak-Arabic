# دليل التطوير التقني - Speak-Arabic Trading Platform
# Technical Development Guide - Speak-Arabic Trading Platform

## نظرة عامة
## Overview

تم تطوير منصة Speak-Arabic من لوحة تحكم بسيطة إلى منصة تداول متكاملة تجمع بين:

- **التنفيذ الآلي للصفقات** عبر CCXT (100+ منصة)
- **التداول عبر DEX** باستخدام Ethers.js (Uniswap, PancakeSwap, إلخ)
- **الذكاء الاصطناعي** لتحليل المشاعر والمؤشرات الفنية
- **البنية التحتية المتقدمة** مع Redis و Docker

---

## 1. طبقة التنفيذ الآلي (Execution Layer)

### ملف: `executionEngine.ts`

يوفر واجهة موحدة للتنفيذ الآلي للصفقات عبر CCXT:

#### الدوال الرئيسية:

```typescript
// تنفيذ أمر شراء أو بيع فوري
executeMarketOrder(exchange, symbol, side, amount, maxSlippagePercent)

// تنفيذ أمر محدد السعر
executeLimitOrder(exchange, symbol, side, amount, price, timeInForce)

// تنفيذ صفقة مراجعة ثنائية
executeArbitrageTrade(buyExchange, sellExchange, symbol, amount)

// الحصول على أرصدة المحفظة
getWalletBalance(exchange)

// إلغاء أمر مفتوح
cancelOrder(exchange, symbol, orderId)

// الحصول على حالة الأمر
getOrderStatus(exchange, symbol, orderId)
```

#### نقاط الأمان:

- تشفير مفاتيح API باستخدام AES-256-CBC
- فك التشفير عند الاستخدام فقط
- عدم تخزين المفاتيح بصيغة نصية

#### المنصات المدعومة:

- Binance, OKX, KuCoin, Huobi, MEXC, Bybit, وأكثر من 95 منصة أخرى

---

## 2. محرك التداول عبر DEX (DEX Engine)

### ملف: `dexEngine.ts`

يدعم التداول عبر المنصات اللامركزية:

#### الدوال الرئيسية:

```typescript
// الحصول على سعر الصرف من Uniswap V2
getUniswapV2Price(chain, tokenIn, tokenOut, amountIn)

// تنفيذ عملية تبديل على Uniswap V2
executeUniswapV2Swap(chain, privateKey, tokenIn, tokenOut, amountIn, slippagePercent)

// الحصول على معلومات السيولة
getPairLiquidity(chain, pairAddress)

// مراقبة أحداث إنشاء أزواج جديدة
monitorNewPairs(chain, factoryAddress, callback)

// حساب نسبة التأثير على السعر
calculatePriceImpact(reserveIn, reserveOut, amountIn)
```

#### السلاسل المدعومة:

- Ethereum (ETH)
- Binance Smart Chain (BSC)
- Polygon
- Arbitrum

#### المنصات المدعومة:

- Uniswap V2/V3
- PancakeSwap
- QuickSwap
- وغيرها

---

## 3. محرك الذكاء الاصطناعي (AI Analysis Engine)

### ملف: `aiAnalysisEngine.ts`

يوفر تحليلاً شاملاً للمؤشرات الفنية والمشاعر:

#### المؤشرات الفنية المدعومة:

| المؤشر | الرمز | الوصف |
|--------|------|-------|
| Relative Strength Index | RSI | يقيس قوة الاتجاه (0-100) |
| Moving Average Convergence Divergence | MACD | يكتشف تغييرات الاتجاه |
| Bollinger Bands | BB | يحدد مستويات الدعم والمقاومة |
| Simple Moving Average | SMA | متوسط السعر البسيط |
| Exponential Moving Average | EMA | متوسط السعر الأسي |
| Average True Range | ATR | يقيس التقلبات |
| Stochastic Oscillator | SO | يقيس الزخم |
| On-Balance Volume | OBV | يحلل حجم التداول |
| Average Directional Index | ADX | يقيس قوة الاتجاه |

#### الدوال الرئيسية:

```typescript
// تحليل شامل للمؤشرات الفنية
analyzeTechnicalIndicators(symbol, priceData): TechnicalIndicators

// تحليل المشاعر
analyzeSentiment(symbol, priceData, technicalIndicators): SentimentAnalysis

// توليد تنبيهات ذكية
generateAlerts(symbol, technicalIndicators, sentimentAnalysis): string[]
```

#### الإشارات المتولدة:

- **شراء (Buy)**: عندما RSI < 30 و MACD موجب و الاتجاه صعودي
- **بيع (Sell)**: عندما RSI > 70 و MACD سالب و الاتجاه هبوطي
- **انتظار (Hold)**: في الحالات الأخرى

---

## 4. نظام الذاكرة المؤقتة (Cache Manager)

### ملف: `cacheManager.ts`

يدير الذاكرة المؤقتة للبيانات الحساسة للوقت:

#### أنواع البيانات المخزنة مؤقتاً:

```typescript
// أسعار العملات (TTL: 6 ثوان)
cachePrice(exchange, symbol, price)

// فرص المراجعة (TTL: 30 ثانية)
cacheArbitrageOpportunities(opportunities)

// البيانات التاريخية (TTL: 1 ساعة)
cacheHistoricalData(symbol, timeframe, data)

// نتائج التحليل (TTL: 5 دقائق)
cacheAnalysisResults(symbol, analysisType, results)

// أرصدة المحفظة (TTL: 1 دقيقة)
cacheWalletBalance(exchange, balance)

// حالات الطلبات (TTL: 5 دقائق)
cacheOrderStatus(exchange, orderId, status)
```

#### الفوائد:

- تقليل زمن الاستجابة (Latency)
- تقليل الحمل على المنصات الخارجية
- تحسين الأداء العامة للنظام

---

## 5. نقاط النهاية (API Endpoints)

### التنفيذ الآلي
```
POST   /api/execution/market-order        # تنفيذ أمر فوري
POST   /api/execution/limit-order         # تنفيذ أمر محدد السعر
POST   /api/execution/arbitrage           # تنفيذ صفقة مراجعة
GET    /api/execution/balance/:exchange   # الحصول على الأرصدة
GET    /api/execution/order/:exchange/:symbol/:orderId  # حالة الأمر
DELETE /api/execution/order/:exchange/:symbol/:orderId  # إلغاء الأمر
```

### التداول عبر DEX
```
GET    /api/dex/price                     # الحصول على السعر
POST   /api/dex/swap                      # تنفيذ عملية تبديل
GET    /api/dex/liquidity/:chain/:pairAddress  # معلومات السيولة
POST   /api/dex/price-impact              # حساب التأثير على السعر
```

### الذكاء الاصطناعي
```
POST   /api/analysis/technical            # تحليل فني شامل
POST   /api/analysis/sentiment            # تحليل المشاعر
POST   /api/analysis/alerts               # توليد التنبيهات
POST   /api/analysis/rsi                  # حساب RSI
POST   /api/analysis/macd                 # حساب MACD
POST   /api/analysis/bollinger-bands      # حساب Bollinger Bands
POST   /api/analysis/atr                  # حساب ATR
POST   /api/analysis/stochastic           # حساب Stochastic
POST   /api/analysis/obv                  # حساب OBV
POST   /api/analysis/adx                  # حساب ADX
```

---

## 6. البنية التحتية (Infrastructure)

### Docker Compose

يتضمن المشروع ملف `docker-compose.yml` الذي يشغل:

1. **PostgreSQL**: قاعدة البيانات الرئيسية
2. **Redis**: الذاكرة المؤقتة عالية الأداء
3. **API Server**: خادم التطبيق
4. **Nginx**: خادم عكسي (اختياري)

### التشغيل:

```bash
# نسخ ملف البيئة
cp .env.example .env

# تشغيل جميع الخدمات
docker-compose up -d

# عرض السجلات
docker-compose logs -f api-server

# إيقاف الخدمات
docker-compose down
```

### متغيرات البيئة المهمة:

```env
DB_HOST=postgres              # اسم خدمة PostgreSQL
REDIS_HOST=redis              # اسم خدمة Redis
SESSION_SECRET=...            # مفتاح التشفير
ETH_RPC_URL=...               # نقطة نهاية Ethereum
```

---

## 7. خريطة الطريق المستقبلية

### المرحلة التالية:

1. **تكامل الذكاء الاصطناعي المتقدم**
   - استخدام نماذج LLM لتحليل الأخبار والمشاعر
   - التعلم الآلي لتحسين الإشارات

2. **الأتمتة المتقدمة**
   - تنفيذ تلقائي للصفقات بناءً على الشروط
   - إدارة المخاطر الديناميكية

3. **تحسين الأداء**
   - استخدام WebSockets للبيانات الحية
   - تحسين استهلاك الذاكرة

4. **التوسع**
   - دعم المزيد من المنصات
   - دعم المزيد من السلاسل

---

## 8. ملاحظات الأمان

### نقاط حرجة:

1. **مفاتيح API**
   - يتم تشفيرها دائماً في قاعدة البيانات
   - لا تُطبع في السجلات
   - تُحذف عند الحاجة

2. **المحافظ الخاصة**
   - لا تُخزن أبداً
   - تُستقبل من المستخدم عند الحاجة
   - تُستخدم مرة واحدة فقط

3. **الاتصالات**
   - استخدام HTTPS في الإنتاج
   - التحقق من شهادات SSL

4. **الصلاحيات**
   - استخدام متغيرات البيئة للمفاتيح
   - تقليل صلاحيات API Keys

---

## 9. الاختبار والتطوير

### تشغيل الخادم محلياً:

```bash
# تثبيت المتطلبات
pnpm install

# تشغيل الخادم في وضع التطوير
pnpm run dev

# بناء المشروع
pnpm run build

# فحص الأنواع
pnpm run typecheck
```

### اختبار نقاط النهاية:

```bash
# تنفيذ أمر فوري
curl -X POST http://localhost:3000/api/execution/market-order \
  -H "Content-Type: application/json" \
  -d '{
    "exchange": "binance",
    "symbol": "BTC/USDT",
    "side": "buy",
    "amount": 0.01
  }'

# الحصول على السعر من DEX
curl "http://localhost:3000/api/dex/price?chain=ethereum&tokenIn=0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2&tokenOut=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48&amountIn=1"

# تحليل فني
curl -X POST http://localhost:3000/api/analysis/technical \
  -H "Content-Type: application/json" \
  -d '{
    "symbol": "BTC/USDT",
    "priceData": [...]
  }'
```

---

## 10. الدعم والمساهمة

للمزيد من المعلومات أو الإبلاغ عن مشاكل، يرجى زيارة:
https://github.com/melsofany/Speak-Arabic

---

**آخر تحديث**: 2026-04-01
**الإصدار**: 1.0.0
