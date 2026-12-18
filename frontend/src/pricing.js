export * from '../../shared/pricing.js';
export * from '../../shared/promotions.js';
export * from '../../shared/loyalty.js';

export const money = (amount, { currencyCode, decimals }) =>
  `${currencyCode} ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
