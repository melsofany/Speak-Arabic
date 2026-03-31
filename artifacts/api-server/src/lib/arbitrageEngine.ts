import { logger } from "./logger";

export interface OrderBookLevel {
  price: number;
  amount: number;
}

export interface ExchangePrice {
  exchange: string;
  symbol: string;
  bid: number;
  ask: number;
  bidVolume: number;
  askVolume: number;
  volume24h: number;
  timestamp: number;
  orderBook?: {
    bids: OrderBookLevel[];
    asks: OrderBookLevel[];
  };
}

export interface ArbitrageOpportunity {
  id: string;
  symbol: string;
  buyExchange: string;
  sellExchange: string;
  buyPrice: number;
  sellPrice: number;
  spreadPercent: number;
  netProfitPercent: number;
  netProfitUsd: number;
  minTradeSize: number;
  transferFeeUsd: number;
  tradingFeePercent: number;
  liquidityScore: number;
  estimatedSlippagePercent: number;
  networkChain?: string;
  networkOnline: boolean;
  riskLevel: "low" | "medium" | "high";
  detectedAt: Date;
  expiresInSeconds: number;
}

// Real taker fees per exchange (as of 2024-2025)
const EXCHANGE_FEES: Record<string, number> = {
  kucoin: 0.001,    // 0.10%
  gateio: 0.002,    // 0.20%
  okx: 0.001,       // 0.10%
  huobi: 0.002,     // 0.20%
  mexc: 0.002,      // 0.20%
};

// Network transfer fees (USD) per chain
const NETWORK_FEES: Record<string, Record<string, number>> = {
  "USDT": {
    "TRC20": 1.0,
    "BEP20": 0.5,
    "ERC20": 5.0,
    "SOL": 0.3,
  },
  "BTC": {
    "BTC": 2.0,
  },
  "ETH": {
    "ERC20": 3.0,
    "BEP20": 0.5,
  },
  "BNB": {
    "BEP20": 0.1,
  },
  "SOL": {
    "SOL": 0.1,
  },
  "XRP": {
    "XRP": 0.1,
  },
};

// Best network per asset
const BEST_NETWORK: Record<string, { chain: string; fee: number }> = {
  "USDT": { chain: "TRC20", fee: 1.0 },
  "BTC": { chain: "BTC", fee: 2.0 },
  "ETH": { chain: "ERC20", fee: 3.0 },
  "BNB": { chain: "BEP20", fee: 0.1 },
  "SOL": { chain: "SOL", fee: 0.1 },
  "XRP": { chain: "XRP", fee: 0.1 },
  "USDC": { chain: "TRC20", fee: 1.0 },
};

// Fetch real ticker from OKX public API
async function fetchOkxTicker(symbol: string): Promise<ExchangePrice | null> {
  try {
    const rawSymbol = symbol.replace("/", "-");
    const [tickerRes, depthRes] = await Promise.all([
      fetch(`https://www.okx.com/api/v5/market/ticker?instId=${rawSymbol}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`https://www.okx.com/api/v5/market/books?instId=${rawSymbol}&sz=10`, {
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (!tickerRes.ok) return null;
    const data = await tickerRes.json() as { data: Array<{ bidPx: string; askPx: string; bidSz: string; askSz: string; volCcy24h: string }> };
    const t = data.data?.[0];
    if (!t?.bidPx) return null;

    let orderBook = undefined;
    if (depthRes.ok) {
      const depthData = await depthRes.json() as { data: Array<{ bids: [string, string, string, string][]; asks: [string, string, string, string][] }> };
      const book = depthData.data?.[0];
      if (book) {
        orderBook = {
          bids: book.bids.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
          asks: book.asks.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
        };
      }
    }

    return {
      exchange: "okx",
      symbol,
      bid: parseFloat(t.bidPx),
      ask: parseFloat(t.askPx),
      bidVolume: parseFloat(t.bidSz),
      askVolume: parseFloat(t.askSz),
      volume24h: parseFloat(t.volCcy24h),
      timestamp: Date.now(),
      orderBook,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "OKX fetch failed");
    return null;
  }
}

// Fetch real ticker from Huobi (HTX) public API
async function fetchHuobiTicker(symbol: string): Promise<ExchangePrice | null> {
  try {
    const rawSymbol = symbol.replace("/", "").toLowerCase();
    const [tickerRes, depthRes] = await Promise.all([
      fetch(`https://api.huobi.pro/market/detail/merged?symbol=${rawSymbol}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`https://api.huobi.pro/market/depth?symbol=${rawSymbol}&type=step0&depth=10`, {
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (!tickerRes.ok) return null;
    const data = await tickerRes.json() as { status: string; tick: { bid: [number, number]; ask: [number, number]; vol: number } };
    if (data.status !== "ok" || !data.tick) return null;
    const t = data.tick;

    let orderBook = undefined;
    if (depthRes.ok) {
      const depthData = await depthRes.json() as { status: string; tick: { bids: [number, number][]; asks: [number, number][] } };
      if (depthData.status === "ok" && depthData.tick) {
        orderBook = {
          bids: depthData.tick.bids.map(([p, a]) => ({ price: p, amount: a })),
          asks: depthData.tick.asks.map(([p, a]) => ({ price: p, amount: a })),
        };
      }
    }

    const bid = Array.isArray(t.bid) ? t.bid[0] : (t.bid as unknown as number);
    const ask = Array.isArray(t.ask) ? t.ask[0] : (t.ask as unknown as number);

    return {
      exchange: "huobi",
      symbol,
      bid,
      ask,
      bidVolume: Array.isArray(t.bid) ? t.bid[1] : 0,
      askVolume: Array.isArray(t.ask) ? t.ask[1] : 0,
      volume24h: t.vol ?? 0,
      timestamp: Date.now(),
      orderBook,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Huobi fetch failed");
    return null;
  }
}

// Fetch real ticker from MEXC public API
async function fetchMexcTicker(symbol: string): Promise<ExchangePrice | null> {
  try {
    const rawSymbol = symbol.replace("/", "");
    const [tickerRes, depthRes] = await Promise.all([
      fetch(`https://api.mexc.com/api/v3/ticker/bookTicker?symbol=${rawSymbol}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`https://api.mexc.com/api/v3/depth?symbol=${rawSymbol}&limit=10`, {
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (!tickerRes.ok) return null;
    const ticker = await tickerRes.json() as { bidPrice: string; askPrice: string; bidQty: string; askQty: string };
    if (!ticker.bidPrice) return null;

    let orderBook = undefined;
    if (depthRes.ok) {
      const depth = await depthRes.json() as { bids: [string, string][]; asks: [string, string][] };
      orderBook = {
        bids: depth.bids.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
        asks: depth.asks.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
      };
    }

    // 24h volume
    const statsRes = await fetch(`https://api.mexc.com/api/v3/ticker/24hr?symbol=${rawSymbol}`, {
      signal: AbortSignal.timeout(5000),
    });
    let volume24h = 0;
    if (statsRes.ok) {
      const stats = await statsRes.json() as { quoteVolume: string };
      volume24h = parseFloat(stats.quoteVolume ?? "0");
    }

    return {
      exchange: "mexc",
      symbol,
      bid: parseFloat(ticker.bidPrice),
      ask: parseFloat(ticker.askPrice),
      bidVolume: parseFloat(ticker.bidQty),
      askVolume: parseFloat(ticker.askQty),
      volume24h,
      timestamp: Date.now(),
      orderBook,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "MEXC fetch failed");
    return null;
  }
}

// Fetch real ticker from KuCoin public API
async function fetchKuCoinTicker(symbol: string): Promise<ExchangePrice | null> {
  try {
    const rawSymbol = symbol.replace("/", "-");
    const [tickerRes, depthRes] = await Promise.all([
      fetch(`https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=${rawSymbol}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`https://api.kucoin.com/api/v1/market/orderbook/level2_20?symbol=${rawSymbol}`, {
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (!tickerRes.ok) return null;
    const tickerData = await tickerRes.json() as { data: { bestBid: string; bestAsk: string; bestBidSize: string; bestAskSize: string } };
    const t = tickerData.data;
    if (!t?.bestBid) return null;

    let orderBook = undefined;
    if (depthRes.ok) {
      const depthData = await depthRes.json() as { data: { bids: [string, string][]; asks: [string, string][] } };
      if (depthData.data) {
        orderBook = {
          bids: depthData.data.bids.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
          asks: depthData.data.asks.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
        };
      }
    }

    // 24h stats
    const statsRes = await fetch(`https://api.kucoin.com/api/v1/market/stats?symbol=${rawSymbol}`, {
      signal: AbortSignal.timeout(5000),
    });
    let volume24h = 0;
    if (statsRes.ok) {
      const stats = await statsRes.json() as { data: { volValue: string } };
      volume24h = parseFloat(stats.data?.volValue ?? "0");
    }

    return {
      exchange: "kucoin",
      symbol,
      bid: parseFloat(t.bestBid),
      ask: parseFloat(t.bestAsk),
      bidVolume: parseFloat(t.bestBidSize),
      askVolume: parseFloat(t.bestAskSize),
      volume24h,
      timestamp: Date.now(),
      orderBook,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "KuCoin fetch failed");
    return null;
  }
}

// Fetch real ticker from Bybit public API
async function fetchBybitTicker(symbol: string): Promise<ExchangePrice | null> {
  try {
    const rawSymbol = symbol.replace("/", "");
    const [tickerRes, depthRes] = await Promise.all([
      fetch(`https://api.bybit.com/v5/market/tickers?category=spot&symbol=${rawSymbol}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`https://api.bybit.com/v5/market/orderbook?category=spot&symbol=${rawSymbol}&limit=10`, {
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (!tickerRes.ok) return null;
    const data = await tickerRes.json() as { result: { list: Array<{ bid1Price: string; ask1Price: string; bid1Size: string; ask1Size: string; volume24h: string; turnover24h: string }> } };
    const t = data.result?.list?.[0];
    if (!t?.bid1Price) return null;

    let orderBook = undefined;
    if (depthRes.ok) {
      const depthData = await depthRes.json() as { result: { b: [string, string][]; a: [string, string][] } };
      if (depthData.result) {
        orderBook = {
          bids: depthData.result.b.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
          asks: depthData.result.a.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
        };
      }
    }

    return {
      exchange: "bybit",
      symbol,
      bid: parseFloat(t.bid1Price),
      ask: parseFloat(t.ask1Price),
      bidVolume: parseFloat(t.bid1Size),
      askVolume: parseFloat(t.ask1Size),
      volume24h: parseFloat(t.turnover24h),
      timestamp: Date.now(),
      orderBook,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Bybit fetch failed");
    return null;
  }
}

// Fetch real ticker from Gate.io public API
async function fetchGateioTicker(symbol: string): Promise<ExchangePrice | null> {
  try {
    const rawSymbol = symbol.replace("/", "_");
    const [tickerRes, depthRes] = await Promise.all([
      fetch(`https://api.gateio.ws/api/v4/spot/tickers?currency_pair=${rawSymbol}`, {
        signal: AbortSignal.timeout(5000),
      }),
      fetch(`https://api.gateio.ws/api/v4/spot/order_book?currency_pair=${rawSymbol}&limit=10`, {
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (!tickerRes.ok) return null;
    const tickers = await tickerRes.json() as Array<{ highest_bid: string; lowest_ask: string; quote_volume: string }>;
    const t = tickers?.[0];
    if (!t?.highest_bid) return null;

    let orderBook = undefined;
    if (depthRes.ok) {
      const depthData = await depthRes.json() as { bids: [string, string][]; asks: [string, string][] };
      orderBook = {
        bids: depthData.bids.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
        asks: depthData.asks.map(([p, a]) => ({ price: parseFloat(p), amount: parseFloat(a) })),
      };
    }

    return {
      exchange: "gateio",
      symbol,
      bid: parseFloat(t.highest_bid),
      ask: parseFloat(t.lowest_ask),
      bidVolume: 0,
      askVolume: 0,
      volume24h: parseFloat(t.quote_volume),
      timestamp: Date.now(),
      orderBook,
    };
  } catch (err) {
    logger.warn({ err, symbol }, "Gate.io fetch failed");
    return null;
  }
}

// Calculate liquidity score based on order book depth
function calculateLiquidityScore(
  orderBook: { bids: OrderBookLevel[]; asks: OrderBookLevel[] } | undefined,
  tradeSize: number,
  price: number
): { score: number; slippage: number } {
  if (!orderBook || orderBook.bids.length === 0 || orderBook.asks.length === 0) {
    return { score: 30, slippage: 1.0 };
  }

  const tradeInBase = tradeSize / price;
  let accumulated = 0;
  let weightedAsk = 0;

  for (const level of orderBook.asks) {
    const fill = Math.min(level.amount, tradeInBase - accumulated);
    weightedAsk += fill * level.price;
    accumulated += fill;
    if (accumulated >= tradeInBase) break;
  }

  if (accumulated < tradeInBase * 0.5) {
    return { score: 10, slippage: 5.0 };
  }

  const avgFillPrice = weightedAsk / accumulated;
  const idealPrice = orderBook.asks[0].price;
  const slippage = ((avgFillPrice - idealPrice) / idealPrice) * 100;

  // Score: 100 = zero slippage, 0 = very high slippage
  const score = Math.max(0, Math.min(100, 100 - slippage * 20));

  return { score: Math.round(score), slippage: Math.round(slippage * 100) / 100 };
}

// Main arbitrage calculation
function calculateArbitrage(
  buyPrice: ExchangePrice,
  sellPrice: ExchangePrice,
  tradeSize: number = 1000
): ArbitrageOpportunity | null {
  const baseAsset = buyPrice.symbol.split("/")[0];
  const network = BEST_NETWORK[baseAsset] ?? { chain: "TRC20", fee: 2.0 };

  const buyFee = EXCHANGE_FEES[buyPrice.exchange] ?? 0.001;
  const sellFee = EXCHANGE_FEES[sellPrice.exchange] ?? 0.001;
  const totalTradingFeePercent = (buyFee + sellFee) * 100;

  const transferFeeUsd = network.fee;

  // Raw spread
  const spreadPercent = ((sellPrice.bid - buyPrice.ask) / buyPrice.ask) * 100;

  // Net profit after all fees
  const tradingCostPercent = totalTradingFeePercent;
  const transferCostPercent = (transferFeeUsd / tradeSize) * 100;
  const netProfitPercent = spreadPercent - tradingCostPercent - transferCostPercent;

  // Minimum trade size to cover fixed fees with at least 0.1% net
  const minTradeSize = transferFeeUsd / Math.max(0.0001, (spreadPercent / 100) - (tradingCostPercent / 100) - 0.001);

  // Liquidity check on sell side
  const { score: liquidityScore, slippage: estimatedSlippagePercent } = calculateLiquidityScore(
    sellPrice.orderBook,
    tradeSize,
    sellPrice.bid
  );

  // Net profit in USD
  const netProfitUsd = (netProfitPercent / 100) * tradeSize;

  // Risk level
  let riskLevel: "low" | "medium" | "high" = "high";
  if (netProfitPercent > 1.0 && liquidityScore > 70) riskLevel = "low";
  else if (netProfitPercent > 0.5 && liquidityScore > 50) riskLevel = "medium";

  const id = `${buyPrice.symbol}-${buyPrice.exchange}-${sellPrice.exchange}-${Date.now()}`;

  return {
    id,
    symbol: buyPrice.symbol,
    buyExchange: buyPrice.exchange,
    sellExchange: sellPrice.exchange,
    buyPrice: buyPrice.ask,
    sellPrice: sellPrice.bid,
    spreadPercent: Math.round(spreadPercent * 10000) / 10000,
    netProfitPercent: Math.round(netProfitPercent * 10000) / 10000,
    netProfitUsd: Math.round(netProfitUsd * 100) / 100,
    minTradeSize: Math.max(50, Math.round(minTradeSize)),
    transferFeeUsd,
    tradingFeePercent: totalTradingFeePercent,
    liquidityScore,
    estimatedSlippagePercent,
    networkChain: network.chain,
    networkOnline: true,
    riskLevel,
    detectedAt: new Date(),
    expiresInSeconds: 30,
  };
}

const TRACKED_SYMBOLS = ["BTC/USDT", "ETH/USDT", "BNB/USDT", "SOL/USDT", "XRP/USDT"];

export type FetcherFn = (symbol: string) => Promise<ExchangePrice | null>;

const FETCHERS: Record<string, FetcherFn> = {
  kucoin: fetchKuCoinTicker,
  gateio: fetchGateioTicker,
  okx: fetchOkxTicker,
  huobi: fetchHuobiTicker,
  mexc: fetchMexcTicker,
};

// Cache to avoid hammering APIs
let priceCache: Map<string, ExchangePrice> = new Map();
let lastCacheTime = 0;
const CACHE_TTL = 6000; // 6 seconds

export async function fetchAllPrices(symbols?: string[]): Promise<ExchangePrice[]> {
  const now = Date.now();
  const targetSymbols = symbols ?? TRACKED_SYMBOLS;

  // For filtered queries, skip cache
  if (!symbols && now - lastCacheTime < CACHE_TTL && priceCache.size > 0) {
    return Array.from(priceCache.values());
  }

  const freshCache: Map<string, ExchangePrice> = new Map();
  const tasks: Promise<void>[] = [];

  for (const [exchange, fetcher] of Object.entries(FETCHERS)) {
    for (const symbol of targetSymbols) {
      tasks.push(
        fetcher(symbol).then((price) => {
          if (price) {
            freshCache.set(`${exchange}:${symbol}`, price);
          }
        })
      );
    }
  }

  await Promise.allSettled(tasks);

  if (!symbols) {
    priceCache = freshCache;
    lastCacheTime = Date.now();
  }

  return Array.from(freshCache.values());
}

export async function scanArbitrageOpportunities(minProfitPercent: number = 0): Promise<ArbitrageOpportunity[]> {
  const startTime = Date.now();
  const prices = await fetchAllPrices();

  const opportunities: ArbitrageOpportunity[] = [];

  // Group by symbol
  const bySymbol: Record<string, ExchangePrice[]> = {};
  for (const price of prices) {
    if (!bySymbol[price.symbol]) bySymbol[price.symbol] = [];
    bySymbol[price.symbol].push(price);
  }

  for (const [_symbol, symbolPrices] of Object.entries(bySymbol)) {
    // Compare all pairs of exchanges
    for (let i = 0; i < symbolPrices.length; i++) {
      for (let j = 0; j < symbolPrices.length; j++) {
        if (i === j) continue;
        const buyFrom = symbolPrices[i];
        const sellAt = symbolPrices[j];

        if (!buyFrom.ask || !sellAt.bid) continue;
        if (sellAt.bid <= buyFrom.ask) continue;

        const opp = calculateArbitrage(buyFrom, sellAt);
        if (opp && opp.netProfitPercent >= minProfitPercent) {
          opportunities.push(opp);
        }
      }
    }
  }

  // Sort by net profit descending
  opportunities.sort((a, b) => b.netProfitPercent - a.netProfitPercent);

  logger.info({ count: opportunities.length, duration: Date.now() - startTime }, "Arbitrage scan complete");

  return opportunities;
}

export async function getExchangeStatuses(): Promise<{
  name: string;
  online: boolean;
  latencyMs: number;
  pairsTracked: number;
  lastUpdated: Date;
}[]> {
  const results = [];

  for (const [name, fetcher] of Object.entries(FETCHERS)) {
    const start = Date.now();
    try {
      const price = await fetcher("BTC/USDT");
      results.push({
        name,
        online: price !== null,
        latencyMs: Date.now() - start,
        pairsTracked: TRACKED_SYMBOLS.length,
        lastUpdated: new Date(),
      });
    } catch {
      results.push({
        name,
        online: false,
        latencyMs: Date.now() - start,
        pairsTracked: TRACKED_SYMBOLS.length,
        lastUpdated: new Date(),
      });
    }
  }

  return results;
}
