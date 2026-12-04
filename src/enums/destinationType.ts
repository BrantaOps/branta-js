export const DestinationType = {
  BitcoinAddress: 'bitcoin_address',
  Bolt11: 'bolt11',
  ArkAddress: 'ark_address',
  SilentPayment: 'silent_payment',
  UsdtPolygon: 'usdt_polygon',
  UsdcPolygon: 'usdc_polygon',
  UsdtEthereum: 'usdt_ethereum',
  UsdcEthereum: 'usdc_ethereum',
  UsdtBsc: 'usdt_bsc',
  UsdcBsc: 'usdc_bsc',
  UsdtTron: 'usdt_tron',
  UsdtTon: 'usdt_ton',
  UsdtSolana: 'usdt_solana',
  UsdcSolana: 'usdc_solana',
  UsdtBase: 'usdt_base',
  UsdcBase: 'usdc_base',
  UsdtArbitrum: 'usdt_arbitrum',
  UsdcArbitrum: 'usdc_arbitrum',
  EthEthereum: 'eth_ethereum',
} as const;

export type DestinationType = (typeof DestinationType)[keyof typeof DestinationType];

/**
 * EIP-681 `ethereum:<contract>@<chainId>/transfer` rails.
 * Chain id plus token contract select one destination type.
 * Contracts are lowercase so lookup is case-insensitive.
 */
export const EVM_TOKEN_RAILS: readonly {
  chainId: number;
  contract: string;
  type: DestinationType;
}[] = [
  { chainId: 1, contract: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', type: DestinationType.UsdcEthereum },
  { chainId: 1, contract: '0xdac17f958d2ee523a2206206994597c13d831ec7', type: DestinationType.UsdtEthereum },
  { chainId: 137, contract: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', type: DestinationType.UsdcPolygon },
  { chainId: 137, contract: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', type: DestinationType.UsdtPolygon },
  { chainId: 8453, contract: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', type: DestinationType.UsdcBase },
  { chainId: 8453, contract: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2', type: DestinationType.UsdtBase },
  { chainId: 42161, contract: '0xaf88d065e77c8cc2239327c5edb3a432268e5831', type: DestinationType.UsdcArbitrum },
  { chainId: 42161, contract: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', type: DestinationType.UsdtArbitrum },
  { chainId: 56, contract: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', type: DestinationType.UsdcBsc },
  { chainId: 56, contract: '0x55d398326f99059ff775485246999027b3197955', type: DestinationType.UsdtBsc },
];

export const evmTokenType = (chainId: number, contract: string): DestinationType | undefined => {
  const needle = contract.toLowerCase();
  return EVM_TOKEN_RAILS.find((rail) => rail.chainId === chainId && rail.contract === needle)?.type;
};

/**
 * Solana Pay `solana:<recipient>?spl-token=<mint>` rails.
 * The mint selects one destination type. Mints are base58, so they are case-sensitive.
 */
export const SOLANA_TOKEN_RAILS: readonly {
  mint: string;
  type: DestinationType;
}[] = [
  { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', type: DestinationType.UsdcSolana },
  { mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', type: DestinationType.UsdtSolana },
];

export const solanaTokenType = (mint: string): DestinationType | undefined =>
  SOLANA_TOKEN_RAILS.find((rail) => rail.mint === mint)?.type;

/** Solana addresses are case-sensitive base58. */
export const isSolanaType = (type: DestinationType): boolean => SOLANA_TOKEN_RAILS.some((rail) => rail.type === type);

/**
 * Tron `tron:<recipient>?token=<contract>` rails.
 * The contract selects one destination type. Contracts are base58, so they are case-sensitive.
 */
export const TRON_TOKEN_RAILS: readonly {
  contract: string;
  type: DestinationType;
}[] = [{ contract: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', type: DestinationType.UsdtTron }];

export const tronTokenType = (contract: string): DestinationType | undefined =>
  TRON_TOKEN_RAILS.find((rail) => rail.contract === contract)?.type;

/** Tron addresses are case-sensitive base58. */
export const isTronType = (type: DestinationType): boolean => TRON_TOKEN_RAILS.some((rail) => rail.type === type);

/**
 * TON `ton://transfer/<recipient>?jetton=<master>` rails.
 * The jetton master selects one destination type. Masters are base64url, so they are case-sensitive.
 */
export const TON_TOKEN_RAILS: readonly {
  master: string;
  type: DestinationType;
}[] = [{ master: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs', type: DestinationType.UsdtTon }];

export const tonTokenType = (master: string): DestinationType | undefined =>
  TON_TOKEN_RAILS.find((rail) => rail.master === master)?.type;

/** TON addresses are case-sensitive base64url, and one wallet has several string forms. */
export const isTonType = (type: DestinationType): boolean => TON_TOKEN_RAILS.some((rail) => rail.type === type);

/**
 * Native ETH on Ethereum mainnet, `ethereum:<recipient>@1`. There is no token contract, so the chain id alone
 * selects the type. Addresses are `0x` hex, so lookup is case-insensitive.
 */
export const NATIVE_ETH_CHAIN_ID = 1;

/** Address rails `addPayment` encrypts with one UUID. */
const UUID_SECRET_DESTINATION_TYPES: ReadonlySet<DestinationType> = new Set([
  DestinationType.BitcoinAddress,
  ...EVM_TOKEN_RAILS.map((rail) => rail.type),
  ...SOLANA_TOKEN_RAILS.map((rail) => rail.type),
  ...TRON_TOKEN_RAILS.map((rail) => rail.type),
  ...TON_TOKEN_RAILS.map((rail) => rail.type),
  DestinationType.EthEthereum,
]);

export const isSecretKeyAddressType = (type: DestinationType): boolean =>
  UUID_SECRET_DESTINATION_TYPES.has(type);
