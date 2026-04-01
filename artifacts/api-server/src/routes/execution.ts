import { Router, type IRouter } from "express";
import {
  executeMarketOrder,
  executeLimitOrder,
  executeArbitrageTrade,
  getWalletBalance,
  cancelOrder,
  getOrderStatus,
  clearExchangeCache,
} from "../lib/executionEngine";

const router: IRouter = Router();

/**
 * POST /api/execution/market-order
 * تنفيذ أمر شراء أو بيع فوري
 * Execute market order
 */
router.post("/market-order", async (req, res) => {
  try {
    const { exchange, symbol, side, amount, maxSlippagePercent } = req.body;

    if (!exchange || !symbol || !side || !amount) {
      res.status(400).json({
        error: "exchange, symbol, side, and amount are required",
      });
      return;
    }

    if (!["buy", "sell"].includes(side)) {
      res.status(400).json({ error: "side must be 'buy' or 'sell'" });
      return;
    }

    const result = await executeMarketOrder(
      exchange,
      symbol,
      side,
      amount,
      maxSlippagePercent || 0.5
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error executing market order");
    res.status(500).json({
      error: "Failed to execute market order",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/execution/limit-order
 * تنفيذ أمر محدد السعر
 * Execute limit order
 */
router.post("/limit-order", async (req, res) => {
  try {
    const { exchange, symbol, side, amount, price, timeInForce } = req.body;

    if (!exchange || !symbol || !side || !amount || !price) {
      res.status(400).json({
        error: "exchange, symbol, side, amount, and price are required",
      });
      return;
    }

    if (!["buy", "sell"].includes(side)) {
      res.status(400).json({ error: "side must be 'buy' or 'sell'" });
      return;
    }

    const result = await executeLimitOrder(
      exchange,
      symbol,
      side,
      amount,
      price,
      timeInForce || "GTC"
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error executing limit order");
    res.status(500).json({
      error: "Failed to execute limit order",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/execution/arbitrage
 * تنفيذ صفقة مراجعة ثنائية
 * Execute arbitrage trade
 */
router.post("/arbitrage", async (req, res) => {
  try {
    const { buyExchange, sellExchange, symbol, amount, maxSlippagePercent } = req.body;

    if (!buyExchange || !sellExchange || !symbol || !amount) {
      res.status(400).json({
        error: "buyExchange, sellExchange, symbol, and amount are required",
      });
      return;
    }

    const result = await executeArbitrageTrade(
      buyExchange,
      sellExchange,
      symbol,
      amount,
      maxSlippagePercent || 0.5
    );

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error executing arbitrage trade");
    res.status(500).json({
      error: "Failed to execute arbitrage trade",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * GET /api/execution/balance/:exchange
 * الحصول على أرصدة المحفظة
 * Get wallet balances
 */
router.get("/balance/:exchange", async (req, res) => {
  try {
    const { exchange } = req.params;

    if (!exchange) {
      res.status(400).json({ error: "exchange parameter is required" });
      return;
    }

    const balances = await getWalletBalance(exchange);
    res.json(balances);
  } catch (err) {
    req.log.error({ err }, "Error fetching wallet balance");
    res.status(500).json({
      error: "Failed to fetch wallet balance",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * GET /api/execution/order/:exchange/:symbol/:orderId
 * الحصول على حالة الأمر
 * Get order status
 */
router.get("/order/:exchange/:symbol/:orderId", async (req, res) => {
  try {
    const { exchange, symbol, orderId } = req.params;

    if (!exchange || !symbol || !orderId) {
      res.status(400).json({
        error: "exchange, symbol, and orderId parameters are required",
      });
      return;
    }

    const order = await getOrderStatus(exchange, symbol, orderId);

    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    res.json(order);
  } catch (err) {
    req.log.error({ err }, "Error fetching order status");
    res.status(500).json({
      error: "Failed to fetch order status",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * DELETE /api/execution/order/:exchange/:symbol/:orderId
 * إلغاء أمر مفتوح
 * Cancel order
 */
router.delete("/order/:exchange/:symbol/:orderId", async (req, res) => {
  try {
    const { exchange, symbol, orderId } = req.params;

    if (!exchange || !symbol || !orderId) {
      res.status(400).json({
        error: "exchange, symbol, and orderId parameters are required",
      });
      return;
    }

    const success = await cancelOrder(exchange, symbol, orderId);

    if (!success) {
      res.status(400).json({ error: "Failed to cancel order" });
      return;
    }

    res.json({ success: true, message: "Order cancelled successfully" });
  } catch (err) {
    req.log.error({ err }, "Error cancelling order");
    res.status(500).json({
      error: "Failed to cancel order",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

/**
 * POST /api/execution/clear-cache
 * تنظيف ذاكرة التخزين المؤقت
 * Clear exchange cache
 */
router.post("/clear-cache", async (req, res) => {
  try {
    const { exchange } = req.body;

    clearExchangeCache(exchange);

    res.json({
      success: true,
      message: exchange
        ? `Cache cleared for ${exchange}`
        : "All caches cleared",
    });
  } catch (err) {
    req.log.error({ err }, "Error clearing cache");
    res.status(500).json({
      error: "Failed to clear cache",
      details: err instanceof Error ? err.message : "Unknown error",
    });
  }
});

export default router;
