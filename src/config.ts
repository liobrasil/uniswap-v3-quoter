// Network type
export type Network = "mainnet" | "testnet";

// Flow EVM configurations
export const FLOW_EVM_CONFIG = {
  mainnet: {
    chainId: 747,
    name: "Flow EVM Mainnet",
    rpcUrl: "https://mainnet.evm.nodes.onflow.org",
  },
  testnet: {
    chainId: 545,
    name: "Flow EVM Testnet",
    rpcUrl: "https://testnet.evm.nodes.onflow.org",
  },
};

// Uniswap V3 contract addresses on Flow EVM
export const UNISWAP_V3_ADDRESSES = {
  mainnet: {
    quoterV2: "0x370A8DF17742867a44e56223EC20D82092242C85",
    factory: "0xca6d7Bb03334bBf135902e1d919a5feccb461632",
    swapRouter02: "0xeEDC6Ff75e1b10B903D9013c358e446a73d35341",
  },
  testnet: {
    quoterV2: "0xA1e0E4CCACA34a738f03cFB1EAbAb16331FA3E2c",
    factory: "0x92657b195e22b69E4779BBD09Fa3CD46F0CF8e39",
    swapRouter02: "0x2Db6468229F6fB1a77d248Dbb1c386760C257804",
  },
};

// Token addresses on Flow EVM
export const TOKENS = {
  mainnet: {
    WFLOW: {
      address: "0xd3bF53DAC106A0290B0483EcBC89d40FcC961f3e",
      decimals: 18,
      symbol: "WFLOW",
      name: "Wrapped FLOW",
    },
    TAU_USDF_VAULT: {
      address: "0xc52E820d2D6207D18667a97e2c6Ac22eB26E803c",
      decimals: 8,
      symbol: "tauUSDFv",
      name: "Tau Labs USDF Vault",
    },
    MOET: {
      address: "0x213979bB8A9A86966999b3AA797C1fcf3B967ae2",
      decimals: 18,
      symbol: "MOET",
      name: "FlowALP MOET",
    },
  },
  testnet: {
    TAU_USDF_VAULT: {
      address: "0x4154d5B0E2931a0A1E5b733f19161aa7D2fc4b95",
      decimals: 8,
      symbol: "tauUSDFv",
      name: "Tau Labs USDF Vault",
    },
    MOET: {
      address: "0xf622664Ba813e63947Cfa6c2E95E5c18F617E6C9",
      decimals: 18,
      symbol: "MOET",
      name: "FlowALP MOET",
    },
    MOET_ALT: {
      address: "0x02d3575e2516a515E9B91a52b294Edc80DC7987c",
      decimals: 18,
      symbol: "MOET",
      name: "FlowALP MOET (Alt)",
    },
  },
};

// Common fee tiers in Uniswap V3 (in hundredths of a bip)
export const FEE_TIERS = {
  LOWEST: 100, // 0.01%
  LOW: 500, // 0.05%
  MEDIUM: 3000, // 0.3%
  HIGH: 10000, // 1%
};
