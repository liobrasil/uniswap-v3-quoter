import { ethers, BigNumber } from "ethers";
import { QUOTER_V2_ABI, FACTORY_ABI, POOL_ABI, ERC20_ABI } from "./abis";
import { FLOW_EVM_CONFIG, UNISWAP_V3_ADDRESSES, FEE_TIERS, Network } from "./config";

export interface TokenInfo {
  address: string;
  decimals: number;
  symbol: string;
  name: string;
}

export interface QuoteResult {
  amountOut: BigNumber;
  amountOutFormatted: string;
  sqrtPriceX96After: BigNumber;
  initializedTicksCrossed: number;
  gasEstimate: BigNumber;
}

export interface MultiHopQuoteResult {
  amountOut: BigNumber;
  amountOutFormatted: string;
  sqrtPriceX96AfterList: BigNumber[];
  initializedTicksCrossedList: number[];
  gasEstimate: BigNumber;
}

export interface PoolInfo {
  address: string;
  token0: string;
  token1: string;
  fee: number;
  liquidity: BigNumber;
  // slot0 data
  sqrtPriceX96: BigNumber;
  tick: number;
  observationIndex: number;
  observationCardinality: number;
  observationCardinalityNext: number;
  feeProtocol: number;
  unlocked: boolean;
}

export class UniswapV3Quoter {
  private provider: ethers.providers.JsonRpcProvider;
  private quoterContract: ethers.Contract;
  private factoryContract: ethers.Contract;
  public readonly network: Network;

  constructor(network: Network = "mainnet", rpcUrl?: string) {
    this.network = network;
    const config = FLOW_EVM_CONFIG[network];
    const addresses = UNISWAP_V3_ADDRESSES[network];

    this.provider = new ethers.providers.JsonRpcProvider(rpcUrl || config.rpcUrl);
    this.quoterContract = new ethers.Contract(
      addresses.quoterV2,
      QUOTER_V2_ABI,
      this.provider
    );
    this.factoryContract = new ethers.Contract(
      addresses.factory,
      FACTORY_ABI,
      this.provider
    );
  }

  /**
   * Get a quote for swapping an exact amount of input tokens for output tokens (single hop)
   */
  async quoteExactInputSingle(
    tokenIn: string,
    tokenOut: string,
    amountIn: BigNumber,
    fee: number = FEE_TIERS.MEDIUM
  ): Promise<QuoteResult> {
    const params = {
      tokenIn,
      tokenOut,
      amountIn,
      fee,
      sqrtPriceLimitX96: 0,
    };

    const result = await this.quoterContract.callStatic.quoteExactInputSingle(params);
    const tokenOutInfo = await this.getTokenInfo(tokenOut);

    return {
      amountOut: result.amountOut,
      amountOutFormatted: ethers.utils.formatUnits(result.amountOut, tokenOutInfo.decimals),
      sqrtPriceX96After: result.sqrtPriceX96After,
      initializedTicksCrossed: result.initializedTicksCrossed,
      gasEstimate: result.gasEstimate,
    };
  }

  /**
   * Get a quote for swapping tokens along a multi-hop path
   * @param path Array of token addresses
   * @param fees Array of fee tiers for each hop (length should be path.length - 1)
   * @param amountIn Amount of input tokens
   */
  async quoteExactInput(
    path: string[],
    fees: number[],
    amountIn: BigNumber
  ): Promise<MultiHopQuoteResult> {
    if (path.length < 2) {
      throw new Error("Path must have at least 2 tokens");
    }
    if (fees.length !== path.length - 1) {
      throw new Error("Fees array length must be path.length - 1");
    }

    const encodedPath = this.encodePath(path, fees);
    const result = await this.quoterContract.callStatic.quoteExactInput(encodedPath, amountIn);
    const tokenOutInfo = await this.getTokenInfo(path[path.length - 1]);

    return {
      amountOut: result.amountOut,
      amountOutFormatted: ethers.utils.formatUnits(result.amountOut, tokenOutInfo.decimals),
      sqrtPriceX96AfterList: result.sqrtPriceX96AfterList,
      initializedTicksCrossedList: result.initializedTicksCrossedList.map((x: any) => Number(x)),
      gasEstimate: result.gasEstimate,
    };
  }

  /**
   * Get a quote for swapping tokens to get an exact amount of output tokens (single hop)
   */
  async quoteExactOutputSingle(
    tokenIn: string,
    tokenOut: string,
    amountOut: BigNumber,
    fee: number = FEE_TIERS.MEDIUM
  ): Promise<QuoteResult> {
    const params = {
      tokenIn,
      tokenOut,
      amountOut,
      fee,
      sqrtPriceLimitX96: 0,
    };

    const result = await this.quoterContract.callStatic.quoteExactOutputSingle(params);
    const tokenInInfo = await this.getTokenInfo(tokenIn);

    return {
      amountOut: result.amountIn, // Note: for exactOutput, this is actually amountIn
      amountOutFormatted: ethers.utils.formatUnits(result.amountIn, tokenInInfo.decimals),
      sqrtPriceX96After: result.sqrtPriceX96After,
      initializedTicksCrossed: result.initializedTicksCrossed,
      gasEstimate: result.gasEstimate,
    };
  }

  /**
   * Get a quote for multi-hop swap to receive an exact amount of output tokens
   * @param path Array of token addresses (in REVERSE order for exactOutput)
   * @param fees Array of fee tiers for each hop
   * @param amountOut Desired amount of output tokens
   */
  async quoteExactOutput(
    path: string[],
    fees: number[],
    amountOut: BigNumber
  ): Promise<MultiHopQuoteResult> {
    if (path.length < 2) {
      throw new Error("Path must have at least 2 tokens");
    }
    if (fees.length !== path.length - 1) {
      throw new Error("Fees array length must be path.length - 1");
    }

    // For exactOutput, path is encoded in reverse
    const encodedPath = this.encodePath(path, fees);
    const result = await this.quoterContract.callStatic.quoteExactOutput(encodedPath, amountOut);
    const tokenInInfo = await this.getTokenInfo(path[path.length - 1]);

    return {
      amountOut: result.amountIn,
      amountOutFormatted: ethers.utils.formatUnits(result.amountIn, tokenInInfo.decimals),
      sqrtPriceX96AfterList: result.sqrtPriceX96AfterList,
      initializedTicksCrossedList: result.initializedTicksCrossedList.map((x: any) => Number(x)),
      gasEstimate: result.gasEstimate,
    };
  }

  /**
   * Get pool information
   */
  async getPoolInfo(tokenA: string, tokenB: string, fee: number): Promise<PoolInfo | null> {
    const poolAddress = await this.factoryContract.getPool(tokenA, tokenB, fee);

    if (poolAddress === ethers.constants.AddressZero) {
      return null;
    }

    const poolContract = new ethers.Contract(poolAddress, POOL_ABI, this.provider);

    const [slot0, liquidity, token0, token1, poolFee] = await Promise.all([
      poolContract.slot0(),
      poolContract.liquidity(),
      poolContract.token0(),
      poolContract.token1(),
      poolContract.fee(),
    ]);

    return {
      address: poolAddress,
      token0,
      token1,
      fee: poolFee,
      liquidity,
      // slot0 data
      sqrtPriceX96: slot0.sqrtPriceX96,
      tick: slot0.tick,
      observationIndex: slot0.observationIndex,
      observationCardinality: slot0.observationCardinality,
      observationCardinalityNext: slot0.observationCardinalityNext,
      feeProtocol: slot0.feeProtocol,
      unlocked: slot0.unlocked,
    };
  }

  /**
   * Find available pools for a token pair across all fee tiers
   */
  async findPools(tokenA: string, tokenB: string): Promise<PoolInfo[]> {
    const pools: PoolInfo[] = [];
    const feeTiers = Object.values(FEE_TIERS);

    const poolPromises = feeTiers.map((fee) => this.getPoolInfo(tokenA, tokenB, fee));
    const results = await Promise.all(poolPromises);

    for (const pool of results) {
      if (pool) {
        pools.push(pool);
      }
    }

    return pools;
  }

  /**
   * Get token information from contract
   */
  async getTokenInfo(tokenAddress: string): Promise<TokenInfo> {
    const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);

    const [decimals, symbol, name] = await Promise.all([
      tokenContract.decimals(),
      tokenContract.symbol(),
      tokenContract.name(),
    ]);

    return {
      address: tokenAddress,
      decimals,
      symbol,
      name,
    };
  }

  /**
   * Calculate price from sqrtPriceX96
   * In Uniswap V3: sqrtPriceX96 = sqrt(price) * 2^96
   * where price = token1/token0 (in raw units)
   * So: price = (sqrtPriceX96 / 2^96)^2
   *
   * To convert to human-readable price:
   * price_human = price_raw * 10^(token1Decimals - token0Decimals)
   */
  calculatePriceFromSqrtPriceX96(
    sqrtPriceX96: BigNumber,
    token0Decimals: number,
    token1Decimals: number
  ): { price0: number; price1: number } {
    // Calculate using BigInt for precision
    const sqrtPriceX96BI = BigInt(sqrtPriceX96.toString());
    const Q96 = BigInt(2) ** BigInt(96);

    // price_raw = (sqrtPriceX96 / 2^96)^2 = sqrtPriceX96^2 / 2^192
    // To avoid overflow, we use: (sqrtPriceX96^2 * 10^18) / 2^192, then divide by 10^18
    const PRECISION = BigInt(10) ** BigInt(18);
    const sqrtPriceX96Squared = sqrtPriceX96BI * sqrtPriceX96BI;
    const Q192 = Q96 * Q96;

    // Scale up before division to maintain precision
    const priceRawScaled = (sqrtPriceX96Squared * PRECISION) / Q192;
    const priceRaw = Number(priceRawScaled) / 1e18;

    // Convert to human-readable:
    // price_raw is (token1_smallest / token0_smallest)
    // price_human = price_raw * (10^token1Decimals / 10^token0Decimals)^(-1)
    //             = price_raw / 10^(token1Decimals - token0Decimals)
    const decimalDiff = token1Decimals - token0Decimals;
    const price = priceRaw / Math.pow(10, decimalDiff);

    return {
      price0: price, // Price of token0 in terms of token1 (how many token1 per token0)
      price1: 1 / price, // Price of token1 in terms of token0 (how many token0 per token1)
    };
  }

  /**
   * Encode swap path for multi-hop swaps
   */
  private encodePath(path: string[], fees: number[]): string {
    if (path.length !== fees.length + 1) {
      throw new Error("Path/fee lengths do not match");
    }

    let encoded = "0x";
    for (let i = 0; i < fees.length; i++) {
      encoded += path[i].slice(2);
      encoded += fees[i].toString(16).padStart(6, "0");
    }
    encoded += path[path.length - 1].slice(2);

    return encoded.toLowerCase();
  }

  /**
   * Parse amount with decimals
   */
  parseAmount(amount: string, decimals: number): BigNumber {
    return ethers.utils.parseUnits(amount, decimals);
  }

  /**
   * Format amount with decimals
   */
  formatAmount(amount: BigNumber, decimals: number): string {
    return ethers.utils.formatUnits(amount, decimals);
  }

  /**
   * Calculate price impact for a swap
   * Price impact = (executionPrice - spotPrice) / spotPrice * 100
   *
   * @param amountIn Amount of input tokens (human readable)
   * @param amountOut Amount of output tokens (human readable)
   * @param sqrtPriceX96Before Pool's sqrtPriceX96 before swap
   * @param token0Decimals Decimals of token0
   * @param token1Decimals Decimals of token1
   * @param zeroForOne True if swapping token0 for token1
   * @returns Price impact as a percentage (negative means unfavorable)
   */
  calculatePriceImpact(
    amountIn: number,
    amountOut: number,
    sqrtPriceX96Before: BigNumber,
    token0Decimals: number,
    token1Decimals: number,
    zeroForOne: boolean
  ): number {
    // Calculate spot price before swap
    const pricesBefore = this.calculatePriceFromSqrtPriceX96(
      sqrtPriceX96Before,
      token0Decimals,
      token1Decimals
    );

    // Execution price = amountOut / amountIn
    const executionPrice = amountOut / amountIn;

    // Spot price depends on swap direction
    // If zeroForOne (selling token0 for token1), spot price is price0 (token1 per token0)
    // If oneForZero (selling token1 for token0), spot price is price1 (token0 per token1)
    const spotPrice = zeroForOne ? pricesBefore.price0 : pricesBefore.price1;

    // Price impact = (executionPrice - spotPrice) / spotPrice * 100
    // Negative value means you got less than the spot price (slippage)
    const priceImpact = ((executionPrice - spotPrice) / spotPrice) * 100;

    return priceImpact;
  }

  /**
   * Calculate price impact by comparing execution price to spot price
   * Price impact = (spotPrice - executionPrice) / spotPrice * 100
   *
   * @param amountIn Input amount (BigNumber, raw)
   * @param amountOut Output amount (BigNumber, raw)
   * @param tokenInDecimals Input token decimals
   * @param tokenOutDecimals Output token decimals
   * @param sqrtPriceX96 Pool's sqrtPriceX96 (spot price)
   * @param zeroForOne True if selling token0 for token1
   * @returns Object with price impact percentage (negative = worse than spot)
   */
  calculatePriceImpactFromAmounts(
    amountIn: BigNumber,
    amountOut: BigNumber,
    tokenInDecimals: number,
    tokenOutDecimals: number,
    sqrtPriceX96: BigNumber,
    zeroForOne: boolean
  ): { priceImpactPercent: number; executionPrice: number; spotPrice: number } {
    // Calculate execution price (output per input in human terms)
    const amountInHuman = Number(ethers.utils.formatUnits(amountIn, tokenInDecimals));
    const amountOutHuman = Number(ethers.utils.formatUnits(amountOut, tokenOutDecimals));
    const executionPrice = amountOutHuman / amountInHuman;

    // Calculate spot price from sqrtPriceX96
    // sqrtPriceX96 = sqrt(price) * 2^96 where price = token1/token0 in raw units
    const sqrtPrice = BigInt(sqrtPriceX96.toString());
    const Q96 = BigInt(2) ** BigInt(96);
    const PRECISION = BigInt(10) ** BigInt(36);

    // price_raw = (sqrtPriceX96 / 2^96)^2 = sqrtPriceX96^2 / 2^192
    const priceRawScaled = (sqrtPrice * sqrtPrice * PRECISION) / (Q96 * Q96);
    const priceRaw = Number(priceRawScaled) / 1e36;

    // Adjust for decimals: price_human = price_raw * 10^(token0Decimals - token1Decimals)
    // This is because price_raw = token1_smallest / token0_smallest
    // We need to know which is token0 and token1
    let spotPrice: number;
    if (zeroForOne) {
      // Selling token0 for token1: spot price = how much token1 per token0
      // price_raw is already token1/token0 in smallest units
      // To convert: multiply by 10^(token0Dec - token1Dec)
      // But here tokenIn = token0, tokenOut = token1
      spotPrice = priceRaw * Math.pow(10, tokenInDecimals - tokenOutDecimals);
    } else {
      // Selling token1 for token0: spot price = how much token0 per token1
      // price_raw is token1/token0, we need token0/token1 = 1/price_raw
      // Then adjust for decimals
      spotPrice = (1 / priceRaw) * Math.pow(10, tokenInDecimals - tokenOutDecimals);
    }

    // Price impact = (executionPrice - spotPrice) / spotPrice * 100
    // Negative means you got less than spot price (slippage against you)
    const priceImpactPercent = ((executionPrice - spotPrice) / spotPrice) * 100;

    return { priceImpactPercent, executionPrice, spotPrice };
  }

  /**
   * Simplified price impact: just measures how much the pool price moved
   * This shows the price change in the pool due to your trade
   */
  calculatePriceImpactSimple(
    sqrtPriceX96Before: BigNumber,
    sqrtPriceX96After: BigNumber
  ): { priceChangePercent: number } {
    // Calculate price change from sqrtPriceX96
    const sqrtBefore = BigInt(sqrtPriceX96Before.toString());
    const sqrtAfter = BigInt(sqrtPriceX96After.toString());

    // Price ratio = (sqrtAfter / sqrtBefore)^2
    // To maintain precision: (sqrtAfter^2 * 1e18) / sqrtBefore^2 / 1e18
    const PRECISION = BigInt(10) ** BigInt(18);
    const priceRatio = Number(
      (sqrtAfter * sqrtAfter * PRECISION) / (sqrtBefore * sqrtBefore)
    ) / 1e18;

    // Price change percentage
    const priceChangePercent = (priceRatio - 1) * 100;

    return { priceChangePercent };
  }
}
