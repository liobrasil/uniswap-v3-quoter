import { UniswapV3Quoter, PoolInfo, QuoteResult } from "./quoter";
import { TOKENS, Network } from "./config";
import { ethers } from "ethers";

interface TokenConfig {
  address: string;
  decimals: number;
  symbol: string;
  name: string;
}

async function quoteForTokenPair(
  quoter: UniswapV3Quoter,
  tokenIn: TokenConfig,
  tokenOut: TokenConfig,
  label: string
) {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`${label}: ${tokenIn.symbol} <-> ${tokenOut.symbol}`);
  console.log(`${"=".repeat(60)}`);

  // Get token info dynamically
  const tokenInInfo = await quoter.getTokenInfo(tokenIn.address);
  const tokenOutInfo = await quoter.getTokenInfo(tokenOut.address);
  console.log(`   ${tokenInInfo.symbol}: ${tokenInInfo.decimals} decimals`);
  console.log(`   ${tokenOutInfo.symbol}: ${tokenOutInfo.decimals} decimals`);

  // Find available pools
  console.log(`\n   Finding pools...`);
  const pools = await quoter.findPools(tokenIn.address, tokenOut.address);

  if (pools.length === 0) {
    console.log(`   No pools found for ${tokenInInfo.symbol}/${tokenOutInfo.symbol}`);
    return;
  }

  for (const pool of pools) {
    const feePercent = pool.fee / 10000;
    console.log(`   Pool [${feePercent}%]: ${pool.address}`);
    console.log(`     - token0: ${pool.token0}`);
    console.log(`     - token1: ${pool.token1}`);
    console.log(`     - liquidity: ${pool.liquidity.toString()}`);
    console.log(`     - slot0:`);
    console.log(`         sqrtPriceX96: ${pool.sqrtPriceX96.toString()}`);
    console.log(`         tick: ${pool.tick}`);
    console.log(`         observationIndex: ${pool.observationIndex}`);
    console.log(`         observationCardinality: ${pool.observationCardinality}`);
    console.log(`         observationCardinalityNext: ${pool.observationCardinalityNext}`);
    console.log(`         feeProtocol: ${pool.feeProtocol}`);
    console.log(`         unlocked: ${pool.unlocked}`);
  }

  // Quote exact input for ALL fee tiers with price impact
  console.log(`\n   Quote exact input (1 ${tokenInInfo.symbol} -> ${tokenOutInfo.symbol}):`);
  const amountIn = ethers.utils.parseUnits("1", tokenInInfo.decimals);

  for (const pool of pools) {
    const feePercent = pool.fee / 10000;
    try {
      const quote = await quoter.quoteExactInputSingle(
        tokenIn.address,
        tokenOut.address,
        amountIn,
        pool.fee
      );

      // Determine swap direction: zeroForOne if tokenIn is token0
      const zeroForOne = tokenIn.address.toLowerCase() === pool.token0.toLowerCase();

      // Calculate price impact comparing execution price to spot price
      const priceImpact = quoter.calculatePriceImpactFromAmounts(
        amountIn,
        quote.amountOut,
        tokenInInfo.decimals,
        tokenOutInfo.decimals,
        pool.sqrtPriceX96,
        zeroForOne
      );

      const priceImpactStr = priceImpact.priceImpactPercent >= 0
        ? `+${priceImpact.priceImpactPercent.toFixed(4)}%`
        : `${priceImpact.priceImpactPercent.toFixed(4)}%`;

      console.log(`     [${feePercent}%] 1 ${tokenInInfo.symbol} -> ${quote.amountOutFormatted} ${tokenOutInfo.symbol}`);
      console.log(`               Spot: ${priceImpact.spotPrice.toFixed(8)} | Exec: ${priceImpact.executionPrice.toFixed(8)} | Impact: ${priceImpactStr}`);
    } catch (error: any) {
      console.log(`     [${feePercent}%] Error: ${error.message || error}`);
    }
  }

  // Quote exact output for ALL fee tiers with price impact
  console.log(`\n   Quote exact output (? ${tokenInInfo.symbol} -> 1 ${tokenOutInfo.symbol}):`);
  const amountOut = ethers.utils.parseUnits("1", tokenOutInfo.decimals);

  for (const pool of pools) {
    const feePercent = pool.fee / 10000;
    try {
      const quote = await quoter.quoteExactOutputSingle(
        tokenIn.address,
        tokenOut.address,
        amountOut,
        pool.fee
      );

      // Determine swap direction: zeroForOne if tokenIn is token0
      const zeroForOne = tokenIn.address.toLowerCase() === pool.token0.toLowerCase();

      // For exact output, quote.amountOut is actually amountIn required
      const priceImpact = quoter.calculatePriceImpactFromAmounts(
        quote.amountOut, // This is amountIn for exactOutput
        amountOut,       // This is the desired amountOut
        tokenInInfo.decimals,
        tokenOutInfo.decimals,
        pool.sqrtPriceX96,
        zeroForOne
      );

      const priceImpactStr = priceImpact.priceImpactPercent >= 0
        ? `+${priceImpact.priceImpactPercent.toFixed(4)}%`
        : `${priceImpact.priceImpactPercent.toFixed(4)}%`;

      console.log(`     [${feePercent}%] ${quote.amountOutFormatted} ${tokenInInfo.symbol} -> 1 ${tokenOutInfo.symbol}`);
      console.log(`               Spot: ${priceImpact.spotPrice.toFixed(8)} | Exec: ${priceImpact.executionPrice.toFixed(8)} | Impact: ${priceImpactStr}`);
    } catch (error: any) {
      console.log(`     [${feePercent}%] Error: ${error.message || error}`);
    }
  }

  // Find best quote
  let bestQuote: QuoteResult | null = null;
  let bestPool: PoolInfo | null = null;

  for (const pool of pools) {
    try {
      const quote = await quoter.quoteExactInputSingle(
        tokenIn.address,
        tokenOut.address,
        amountIn,
        pool.fee
      );
      if (!bestQuote || quote.amountOut.gt(bestQuote.amountOut)) {
        bestQuote = quote;
        bestPool = pool;
      }
    } catch {
      // Skip failed quotes
    }
  }

  if (bestQuote && bestPool) {
    const zeroForOne = tokenIn.address.toLowerCase() === bestPool.token0.toLowerCase();
    const priceImpact = quoter.calculatePriceImpactFromAmounts(
      amountIn,
      bestQuote.amountOut,
      tokenInInfo.decimals,
      tokenOutInfo.decimals,
      bestPool.sqrtPriceX96,
      zeroForOne
    );
    const priceImpactStr = priceImpact.priceImpactPercent >= 0
      ? `+${priceImpact.priceImpactPercent.toFixed(4)}%`
      : `${priceImpact.priceImpactPercent.toFixed(4)}%`;

    console.log(`\n   Best: [${bestPool.fee / 10000}%] 1 ${tokenInInfo.symbol} -> ${bestQuote.amountOutFormatted} ${tokenOutInfo.symbol}`);
    console.log(`         Spot: ${priceImpact.spotPrice.toFixed(8)} | Exec: ${priceImpact.executionPrice.toFixed(8)} | Impact: ${priceImpactStr}`);
  }
}

async function main() {
  // Choose network: "mainnet" or "testnet"
  const network: Network = "testnet";

  const quoter = new UniswapV3Quoter(network);
  const tokens = TOKENS[network];

  console.log(`=== Uniswap V3 Quoter on Flow EVM (${network}) ===`);

  // Quote for MOET -> TAU_USDF_VAULT
  await quoteForTokenPair(
    quoter,
    tokens.MOET,
    tokens.TAU_USDF_VAULT,
    "MOET (Primary)"
  );

  // Quote for MOET_ALT -> TAU_USDF_VAULT (testnet only)
  if ("MOET_ALT" in tokens) {
    await quoteForTokenPair(
      quoter,
      (tokens as any).MOET_ALT,
      tokens.TAU_USDF_VAULT,
      "MOET_ALT (Alternative)"
    );
  }

  console.log(`\n${"=".repeat(60)}`);
  console.log("=== Done ===");
}

main().catch(console.error);
