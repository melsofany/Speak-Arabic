import { ethers } from "ethers";
import { logger } from "./logger";

/**
 * نظام التداول عبر منصات اللامركزية (DEX)
 * Decentralized Exchange (DEX) Trading Engine
 * يدعم Uniswap V2/V3, PancakeSwap, وغيرها من DEX
 */

export interface DexSwapResult {
  success: boolean;
  transactionHash?: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  amountOutMinimum: string;
  amountOutActual?: string;
  gasUsed?: string;
  gasPrice?: string;
  timestamp: number;
  error?: string;
}

export interface DexLiquidity {
  pair: string;
  reserve0: string;
  reserve1: string;
  token0: string;
  token1: string;
  totalSupply: string;
  price0: number;
  price1: number;
}

export interface DexPrice {
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  amountOut: string;
  priceImpact: number;
  executionPrice: number;
}

// Uniswap V2 Router ABI (simplified)
const UNISWAP_V2_ROUTER_ABI = [
  "function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)",
  "function swapTokensForExactTokens(uint amountOut, uint amountInMax, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)",
  "function getAmountsOut(uint amountIn, address[] calldata path) public view returns (uint[] memory amounts)",
  "function getAmountsIn(uint amountOut, address[] calldata path) public view returns (uint[] memory amounts)",
];

// Uniswap V2 Pair ABI (simplified)
const UNISWAP_V2_PAIR_ABI = [
  "function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)",
  "function token0() external view returns (address)",
  "function token1() external view returns (address)",
  "function totalSupply() external view returns (uint)",
];

// ERC20 ABI (simplified)
const ERC20_ABI = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function balanceOf(address account) external view returns (uint256)",
  "function decimals() external view returns (uint8)",
  "function symbol() external view returns (string)",
];

// Common DEX routers by chain
const DEX_ROUTERS: Record<string, Record<string, string>> = {
  ethereum: {
    uniswap_v2: "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D",
    uniswap_v3: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
  },
  bsc: {
    pancakeswap: "0x10ED43C718714eb63d5aA57B78f985283141065A",
    uniswap_v2: "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D",
  },
  polygon: {
    quickswap: "0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff",
    uniswap_v3: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
  },
  arbitrum: {
    uniswap_v3: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
  },
};

// RPC endpoints
const RPC_ENDPOINTS: Record<string, string> = {
  ethereum: process.env.ETH_RPC_URL || "https://eth.llamarpc.com",
  bsc: process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org",
  polygon: process.env.POLYGON_RPC_URL || "https://polygon-rpc.com",
  arbitrum: process.env.ARBITRUM_RPC_URL || "https://arb1.arbitrum.io/rpc",
};

// Provider cache
const providers: Map<string, ethers.JsonRpcProvider> = new Map();

/**
 * الحصول على مزود الشبكة
 * Get or create provider for chain
 */
function getProvider(chain: string): ethers.JsonRpcProvider {
  if (providers.has(chain)) {
    return providers.get(chain)!;
  }

  const rpcUrl = RPC_ENDPOINTS[chain];
  if (!rpcUrl) {
    throw new Error(`سلسلة غير مدعومة: ${chain}`);
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  providers.set(chain, provider);
  logger.info({ chain, rpcUrl }, "تم إنشاء مزود الشبكة");

  return provider;
}

/**
 * الحصول على سعر الصرف من Uniswap V2
 * Get swap price from Uniswap V2
 */
export async function getUniswapV2Price(
  chain: string,
  tokenIn: string,
  tokenOut: string,
  amountIn: string
): Promise<DexPrice | null> {
  try {
    const provider = getProvider(chain);
    const routerAddress = DEX_ROUTERS[chain]?.uniswap_v2;

    if (!routerAddress) {
      throw new Error(`لا توجد منصة Uniswap V2 على السلسلة: ${chain}`);
    }

    const router = new ethers.Contract(
      routerAddress,
      UNISWAP_V2_ROUTER_ABI,
      provider
    );

    const path = [tokenIn, tokenOut];
    const amounts = await router.getAmountsOut(
      ethers.parseUnits(amountIn, 18),
      path
    );

    const amountOut = ethers.formatUnits(amounts[amounts.length - 1], 18);
    const executionPrice = parseFloat(amountOut) / parseFloat(amountIn);
    const priceImpact = 0; // يمكن حسابه من احتياطيات الزوج

    return {
      tokenIn,
      tokenOut,
      amountIn,
      amountOut,
      priceImpact,
      executionPrice,
    };
  } catch (err) {
    logger.error(
      { err, chain, tokenIn, tokenOut, amountIn },
      "فشل في الحصول على سعر Uniswap V2"
    );
    return null;
  }
}

/**
 * تنفيذ عملية تبديل على Uniswap V2
 * Execute swap on Uniswap V2
 */
export async function executeUniswapV2Swap(
  chain: string,
  privateKey: string,
  tokenIn: string,
  tokenOut: string,
  amountIn: string,
  slippagePercent: number = 0.5
): Promise<DexSwapResult> {
  const startTime = Date.now();

  try {
    const provider = getProvider(chain);
    const wallet = new ethers.Wallet(privateKey, provider);
    const routerAddress = DEX_ROUTERS[chain]?.uniswap_v2;

    if (!routerAddress) {
      throw new Error(`لا توجد منصة Uniswap V2 على السلسلة: ${chain}`);
    }

    const router = new ethers.Contract(
      routerAddress,
      UNISWAP_V2_ROUTER_ABI,
      wallet
    );

    // الحصول على السعر المتوقع
    const path = [tokenIn, tokenOut];
    const amounts = await router.getAmountsOut(
      ethers.parseUnits(amountIn, 18),
      path
    );

    const amountOutExpected = amounts[amounts.length - 1];
    const slippageAmount = (amountOutExpected * BigInt(Math.floor(slippagePercent * 100))) / BigInt(10000);
    const amountOutMinimum = amountOutExpected - slippageAmount;

    logger.info(
      {
        chain,
        tokenIn,
        tokenOut,
        amountIn,
        amountOutExpected: ethers.formatUnits(amountOutExpected, 18),
        amountOutMinimum: ethers.formatUnits(amountOutMinimum, 18),
      },
      "جاري تنفيذ عملية التبديل على Uniswap V2"
    );

    // الموافقة على الإنفاق
    const tokenContract = new ethers.Contract(tokenIn, ERC20_ABI, wallet);
    const approveTx = await tokenContract.approve(
      routerAddress,
      ethers.parseUnits(amountIn, 18)
    );
    await approveTx.wait();

    // تنفيذ عملية التبديل
    const deadline = Math.floor(Date.now() / 1000) + 300; // 5 دقائق
    const swapTx = await router.swapExactTokensForTokens(
      ethers.parseUnits(amountIn, 18),
      amountOutMinimum,
      path,
      wallet.address,
      deadline
    );

    const receipt = await swapTx.wait();

    const result: DexSwapResult = {
      success: true,
      transactionHash: swapTx.hash,
      tokenIn,
      tokenOut,
      amountIn,
      amountOutMinimum: ethers.formatUnits(amountOutMinimum, 18),
      amountOutActual: ethers.formatUnits(amountOutExpected, 18),
      gasUsed: receipt?.gasUsed?.toString(),
      gasPrice: receipt?.gasPrice?.toString(),
      timestamp: Date.now(),
    };

    logger.info(result, "تم تنفيذ عملية التبديل بنجاح");
    return result;
  } catch (err) {
    logger.error(
      { err, chain, tokenIn, tokenOut, amountIn },
      "فشل في تنفيذ عملية التبديل على Uniswap V2"
    );

    return {
      success: false,
      tokenIn,
      tokenOut,
      amountIn,
      amountOutMinimum: "0",
      timestamp: Date.now(),
      error: err instanceof Error ? err.message : "خطأ غير معروف",
    };
  }
}

/**
 * الحصول على معلومات السيولة لزوج من الرموز
 * Get liquidity info for token pair
 */
export async function getPairLiquidity(
  chain: string,
  pairAddress: string
): Promise<DexLiquidity | null> {
  try {
    const provider = getProvider(chain);
    const pair = new ethers.Contract(pairAddress, UNISWAP_V2_PAIR_ABI, provider);

    const [reserves, token0Addr, token1Addr, totalSupply] = await Promise.all([
      pair.getReserves(),
      pair.token0(),
      pair.token1(),
      pair.totalSupply(),
    ]);

    const reserve0 = ethers.formatUnits(reserves[0], 18);
    const reserve1 = ethers.formatUnits(reserves[1], 18);
    const price0 = parseFloat(reserve1) / parseFloat(reserve0);
    const price1 = parseFloat(reserve0) / parseFloat(reserve1);

    return {
      pair: pairAddress,
      reserve0,
      reserve1,
      token0: token0Addr,
      token1: token1Addr,
      totalSupply: ethers.formatUnits(totalSupply, 18),
      price0,
      price1,
    };
  } catch (err) {
    logger.error(
      { err, chain, pairAddress },
      "فشل في الحصول على معلومات السيولة"
    );
    return null;
  }
}

/**
 * مراقبة أحداث إنشاء أزواج جديدة على Uniswap V2
 * Monitor new pair creation events
 */
export async function monitorNewPairs(
  chain: string,
  factoryAddress: string,
  callback: (pair: { token0: string; token1: string; pairAddress: string }) => void
): Promise<void> {
  try {
    const provider = getProvider(chain);

    const FACTORY_ABI = [
      "event PairCreated(indexed address indexed token0, indexed address indexed token1, address pair, uint)",
    ];

    const factory = new ethers.Contract(
      factoryAddress,
      FACTORY_ABI,
      provider
    );

    factory.on("PairCreated", (token0, token1, pairAddress) => {
      logger.info(
        { chain, token0, token1, pairAddress },
        "تم اكتشاف زوج جديد"
      );
      callback({ token0, token1, pairAddress });
    });

    logger.info({ chain, factoryAddress }, "بدء مراقبة أحداث إنشاء الأزواج");
  } catch (err) {
    logger.error(
      { err, chain, factoryAddress },
      "فشل في مراقبة أحداث إنشاء الأزواج"
    );
  }
}

/**
 * حساب نسبة التأثير على السعر
 * Calculate price impact
 */
export function calculatePriceImpact(
  reserveIn: number,
  reserveOut: number,
  amountIn: number
): number {
  const executionPrice = reserveOut / reserveIn;
  const spotPrice = reserveOut / (reserveIn + amountIn);
  const priceImpact = ((executionPrice - spotPrice) / executionPrice) * 100;
  return Math.max(0, priceImpact);
}

/**
 * تنظيف ذاكرة التخزين المؤقت
 * Clear provider cache
 */
export function clearProviderCache(chain?: string): void {
  if (chain) {
    providers.delete(chain);
    logger.info({ chain }, "تم مسح ذاكرة التخزين المؤقت للسلسلة");
  } else {
    providers.clear();
    logger.info("تم مسح جميع ذاكرات التخزين المؤقت");
  }
}
