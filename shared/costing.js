// Same columns as the Foodics ingredient screen: net -> gross (after yield) -> waste -> actual cost.
export function lineCost({ standardQty, yieldPercent }, costPerUnit) {
  const net = Number(standardQty) || 0;
  const pct = Number(yieldPercent) || 100;
  const gross = +(net / (pct / 100)).toFixed(3);
  return { gross, waste: +(gross - net).toFixed(3), cost: +(gross * (Number(costPerUnit) || 0)).toFixed(5) };
}

/** Returns a message if a recipe row is not usable, otherwise ''. */
export function recipeRowError(row) {
  const [std, min, max, step, price, pct] = ['standardQty', 'minQty', 'maxQty', 'stepQty', 'stepPrice', 'yieldPercent']
    .map((key) => (row[key] === '' || row[key] === undefined ? NaN : Number(row[key])));
  if (![std, min, max, step, price, pct].every((v) => Number.isFinite(v) && v >= 0)) return 'fill every box with a number (0 or more)';
  if (step <= 0) return 'step must be more than 0';
  if (pct <= 0 || pct > 100) return 'yield must be between 1 and 100';
  if (min > std || std > max) return 'quantities must be: minimum, then standard, then maximum';
  if (max === 0) return 'maximum must be more than 0';
  const whole = (v) => Math.abs(v - Math.round(v)) < 1e-6;
  if (!whole((max - std) / step)) return 'maximum must be the standard quantity plus whole steps';
  if (min > 0 && !whole((std - min) / step)) return 'minimum must be the standard quantity minus whole steps';
  return '';
}
