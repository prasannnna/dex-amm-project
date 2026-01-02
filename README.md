## DEX AMM Project
### Overview

This project implements a simplified Decentralized Exchange (DEX) using an Automated Market Maker (AMM) model similar to Uniswap V2.
Users can provide liquidity, remove liquidity, and swap between two ERC-20 tokens without relying on order books or centralized intermediaries.

The DEX uses the constant product formula (x × y = k) and includes a 0.3% trading fee that rewards liquidity providers.

### Features

- Initial and subsequent liquidity provision

- Liquidity removal with proportional share calculation

- Token swaps using constant product formula (x * y = k)

- 0.3% trading fee for liquidity providers

- LP token minting and burning (internal accounting)

### Architecture

The system consists of two main smart contracts:

#### DEX.sol

- Manages liquidity pools

- Handles swaps, fee logic, and reserve updates

- Tracks liquidity provider shares internally

#### MockERC20.sol

- Simple ERC-20 token used for testing purposes

The DEX contract directly holds token reserves and maintains internal accounting for liquidity providers instead of using an external LP token contract. This keeps the design simple while preserving correct proportional ownership.

### Mathematical Implementation
Constant Product Formula

The DEX follows the invariant:
```
x * y = k
```

Where:

x = reserve of token A

y = reserve of token B

k = constant value that should never decrease

During swaps, reserves are updated such that the product of reserves remains constant (or slightly increases due to fees).

### Fee Calculation

A 0.3% trading fee is applied on every swap.

Formula used:
```
amountInWithFee = amountIn * 997
numerator = amountInWithFee * reserveOut
denominator = (reserveIn * 1000) + amountInWithFee
amountOut = numerator / denominator
```

Only 99.7% of the input is used for price calculation

The remaining 0.3% stays in the pool

This increases the pool value, benefiting liquidity providers over time

#### LP Token Minting

- First liquidity provider:
```
liquidityMinted = sqrt(amountA * amountB)
```

- Subsequent liquidity providers:
```
liquidityMinted = (amountA * totalLiquidity) / reserveA
```

Liquidity providers receive LP shares proportional to their contribution and can burn them later to withdraw their share of the pool plus accumulated fees.

### Setup Instructions
#### Prerequisites

Docker and Docker Compose installed

Git

#### Installation

1. Clone the repository:
```
git clone https://github.com/prasannnna/dex-amm-project

cd dex-amm
```

2. Start Docker environment:
```
docker-compose up -d
```

3. Compile contracts:
```
docker-compose exec app npm run compile
```

4. Run tests:
```
docker-compose exec app npm test
```

5. Check coverage:
```
docker-compose exec app npm run coverage
```

6. Stop Docker:
```
docker-compose down
```
7. Running Tests Locally (without Docker)
```
npm install
npm run compile
npm test
```
### Contract Addresses

This project is deployed and tested locally using Hardhat.
No public testnet deployment was required for this task.

### Known Limitations

- Supports only one trading pair

- No slippage protection (minAmountOut) implemented

- No deadline parameter for transactions

- Direct token transfers to the contract do not update reserves

- Intended for educational and evaluation purposes

### Security Considerations

- Uses Solidity **^0.8.x** with built-in overflow checks

- Input validation for zero values and insufficient liquidity

- Reentrancy protection using ReentrancyGuard

- Uses transferFrom and explicit reserve tracking

- Swap fee applied before price calculation to prevent manipulation