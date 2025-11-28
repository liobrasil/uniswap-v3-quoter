import FungibleToken from 0x9a0766d93b6608b7
import EVM from 0x8c5303eaa26202d6
import FlowEVMBridgeConfig from 0xdfc20aee650fcbdf
import DeFiActions from 0x0b11b1848a8aa2c0
import FlowVaultsStrategies from 0xd2580caf2ef07c2f
import UniswapV3SwapConnectors from 0x3ebb7d2595e97cd2

/// Quote MOET_ALT <-> TAU_USDF_VAULT on Uniswap V3 (Testnet)
///
/// UniswapV3SwapConnectors method mapping:
/// ┌─────────────────────────────────────────────────────────────────────────────┐
/// │ Use Case                      │ Cadence Method                              │
/// ├─────────────────────────────────────────────────────────────────────────────┤
/// │ Exact Input (JS quoteExactInputSingle)                                      │
/// │   "I have X MOET, how much YieldToken do I get?"                            │
/// │   → swapper.quoteOut(forProvided: X, reverse: false)                        │
/// │   → Returns: inAmount=X, outAmount=result                                   │
/// ├─────────────────────────────────────────────────────────────────────────────┤
/// │ Exact Output (JS quoteExactOutputSingle)                                    │
/// │   "I want X YieldToken, how much MOET do I need?"                           │
/// │   → swapper.quoteIn(forDesired: X, reverse: false)                          │
/// │   → Returns: inAmount=result, outAmount=X                                   │
/// └─────────────────────────────────────────────────────────────────────────────┘
///
/// @param amount: Amount to quote (in UFix64 format)
/// @param feeTier: Fee tier to use (100=0.01%, 500=0.05%, 3000=0.3%, 10000=1%)
/// @param exactOutput: false = exact input (quoteOut), true = exact output (quoteIn)
///
/// @return Quote result
access(all) fun main(amount: UFix64, feeTier: UInt32, exactOutput: Bool): {DeFiActions.Quote} {
    // Testnet token addresses - MOET_ALT (matching src/config.ts)
    let moetTokenEVMAddress = EVM.addressFromString("0x02d3575e2516a515E9B91a52b294Edc80DC7987c")
    let yieldTokenEVMAddress = EVM.addressFromString("0x4154d5B0E2931a0A1E5b733f19161aa7D2fc4b95")

    let yieldTokenType = FlowEVMBridgeConfig.getTypeAssociated(with: yieldTokenEVMAddress)
        ?? panic("YieldToken not found in VM Bridge config")
    let moetTokenType = FlowEVMBridgeConfig.getTypeAssociated(with: moetTokenEVMAddress)
        ?? panic("MOET_ALT not found in VM Bridge config")

    // Uniswap V3 contract addresses on Flow EVM Testnet (matching src/config.ts)
    let factory = EVM.addressFromString("0x92657b195e22b69E4779BBD09Fa3CD46F0CF8e39")
    let router = EVM.addressFromString("0x2Db6468229F6fB1a77d248Dbb1c386760C257804")
    let quoter = EVM.addressFromString("0xA1e0E4CCACA34a738f03cFB1EAbAb16331FA3E2c")

    let coaCap = getAuthAccount<auth(IssueStorageCapabilityController) &Account>(
        Type<@FlowVaultsStrategies.TracerStrategy>().address!
    ).capabilities.storage.issue<auth(EVM.Owner) &EVM.CadenceOwnedAccount>(/storage/evm)

    let swapper = UniswapV3SwapConnectors.Swapper(
        factoryAddress: factory,
        routerAddress: router,
        quoterAddress: quoter,
        tokenPath: [moetTokenEVMAddress, yieldTokenEVMAddress],
        feePath: [feeTier],
        inVault: moetTokenType,
        outVault: yieldTokenType,
        coaCapability: coaCap,
        uniqueID: nil
    )

    if exactOutput {
        // Exact output: how much MOET needed for X YieldToken?
        // quoteIn(forDesired: outputAmount, reverse: false)
        return swapper.quoteIn(forDesired: amount, reverse: false)
    } else {
        // Exact input: how much YieldToken for X MOET?
        // quoteOut(forProvided: inputAmount, reverse: false)
        return swapper.quoteOut(forProvided: amount, reverse: false)
    }
}
