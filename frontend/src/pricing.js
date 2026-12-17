export * from '../../shared/pricing.js';

export const money = (amount, { currencyCode, decimals }) =>
  `${currencyCode} ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
