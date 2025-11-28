#!/bin/bash
# Compare JavaScript and Cadence quote results for both MOET and MOET_ALT

# Helper functions to extract and format Cadence results
format_cadence_input() {
    local script=$1
    local amount=$2
    local fee=$3
    local label=$4
    local result=$(flow scripts execute "cadence/scripts/$script" "$amount" "$fee" false -n testnet 2>&1)
    local out=$(echo "$result" | grep -o 'outAmount: [0-9.]*' | sed 's/outAmount: //')
    echo "     [$label] 1 MOET -> $out mUSDC"
}

format_cadence_output() {
    local script=$1
    local amount=$2
    local fee=$3
    local label=$4
    local result=$(flow scripts execute "cadence/scripts/$script" "$amount" "$fee" true -n testnet 2>&1)
    local in_amt=$(echo "$result" | grep -o 'inAmount: [0-9.]*' | sed 's/inAmount: //')
    echo "     [$label] $in_amt MOET -> 1 mUSDC"
}

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║         Uniswap V3 Quote Comparison: Solidity vs Cadence       ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""

# Get JavaScript output once
JS_OUTPUT=$(npm run start 2>&1)

# ═══════════════════════════════════════════════════════════════════════
# MOET (Primary)
# ═══════════════════════════════════════════════════════════════════════
echo "┌────────────────────────────────────────────────────────────────┐"
echo "│ MOET (Primary): 0xf622664Ba813e63947Cfa6c2E95E5c18F617E6C9     │"
echo "│ <-> TAU_USDF_VAULT: 0x4154d5B0E2931a0A1E5b733f19161aa7D2fc4b95 │"
echo "└────────────────────────────────────────────────────────────────┘"
echo ""

echo "=== JavaScript Quotes ==="
echo "$JS_OUTPUT" | sed -n '/MOET (Primary)/,/MOET_ALT/p' | grep -E "Quote exact|^\s+\[0\." | head -10

echo ""
echo "=== FCL Quotes ==="
echo "   Quote exact input (1 MOET -> mUSDC):"
format_cadence_input "quote.cdc" 1.0 100 "0.01%"
format_cadence_input "quote.cdc" 1.0 3000 "0.3%"

echo ""
echo "   Quote exact output (? MOET -> 1 mUSDC):"
format_cadence_output "quote.cdc" 1.0 100 "0.01%"
format_cadence_output "quote.cdc" 1.0 3000 "0.3%"

echo ""
echo ""

# ═══════════════════════════════════════════════════════════════════════
# MOET_ALT
# ═══════════════════════════════════════════════════════════════════════
echo "┌────────────────────────────────────────────────────────────────┐"
echo "│ MOET_ALT: 0x02d3575e2516a515E9B91a52b294Edc80DC7987c           │"
echo "│ <-> TAU_USDF_VAULT: 0x4154d5B0E2931a0A1E5b733f19161aa7D2fc4b95 │"
echo "└────────────────────────────────────────────────────────────────┘"
echo ""

echo "=== JavaScript Quotes ==="
echo "$JS_OUTPUT" | sed -n '/MOET_ALT/,/Done/p' | grep -E "Quote exact|^\s+\[0\." | head -10

echo ""
echo "=== FCL Quotes ==="
echo "   Quote exact input (1 MOET -> mUSDC):"
format_cadence_input "quote_alt.cdc" 1.0 3000 "0.3%"

echo ""
echo "   Quote exact output (? MOET -> 1 mUSDC):"
format_cadence_output "quote_alt.cdc" 1.0 3000 "0.3%"

echo ""
echo "────────────────────────────────────────────────────────────────"
echo "Note: The 1% slippage in UniswapV3SwapConnectors is only applied"
echo "      during actual swaps (amountOutMin), not during quoting."
