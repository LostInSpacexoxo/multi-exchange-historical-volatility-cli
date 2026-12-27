export const minutes = { "1m": 1, "5m": 5, "15m": 15, "1h": 60 } as const;
export type Interval = keyof typeof minutes;
export type Candle = [openTimeMs: number, close: number];

/** Annualized sample deviation as a fraction. Supply consecutive closes oldest first. */
export function annualizedVolatility(
  closes: readonly number[],
  interval: Interval,
): number {
  if (!Object.hasOwn(minutes, interval))
    throw new RangeError("Invalid interval");
  if (closes.length < 3 || closes.some((p) => !Number.isFinite(p) || p <= 0))
    throw new RangeError("Expected at least three finite positive closes");

  const returns = closes.slice(1).map((price, i) => {
    const ratio = price / closes[i];
    return Number.isFinite(ratio) && ratio > 0
      ? Math.log(ratio)
      : Math.log(price) - Math.log(closes[i]);
  });
  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance =
    returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance * ((365 * 1440) / minutes[interval]));
}

export function closedPrices(candles: Candle[], cutoff: number, step: number) {
  const prices = new Map<number, number>();
  for (const [open, close] of candles) {
    if (!Number.isSafeInteger(open) || open % step || open + step > cutoff)
      continue;
    // A conflicting duplicate makes the bucket unusable in either response order.
    if (prices.has(open) && prices.get(open) !== close) prices.set(open, NaN);
    else prices.set(open, close);
  }
  return prices;
}

export function pricesEndingAt(
  prices: Map<number, number>,
  end: number,
  step: number,
  window: number,
) {
  const closes: number[] = [];
  for (let i = window + 1; i > 0; i--) {
    const close = prices.get(end - i * step);
    if (close === undefined || !Number.isFinite(close) || close <= 0)
      return undefined;
    closes.push(close);
  }
  return closes;
}
