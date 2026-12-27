import { fetchCandles, instruments, type Venue, venues } from "./venues.js";
import {
  annualizedVolatility,
  closedPrices,
  type Interval,
  minutes,
  pricesEndingAt,
} from "./volatility.js";

export { annualizedVolatility, type Interval, type Venue, venues };

export interface Options {
  asset?: string;
  interval?: Interval;
  window?: number;
  venues?: readonly Venue[];
}

export type Reading = { venue: Venue; symbol: string } & (
  | { volatility: number }
  | { error: string }
);

export interface Report {
  asset: string;
  interval: Interval;
  window: number;
  closedAt: string;
  results: Reading[];
}

const maxLag = 2;

/** Compare the latest complete windows, keeping all readings on one UTC close. */
export async function compareVolatility({
  asset = "BTC",
  interval = "1h",
  window = 20,
  venues: selected = venues,
}: Options = {}): Promise<Report> {
  if (typeof asset !== "string" || !/^[a-z0-9]{1,20}$/i.test(asset))
    throw new RangeError("Expected an alphanumeric base asset");
  if (!Object.hasOwn(minutes, interval))
    throw new RangeError("Expected interval 1m, 5m, 15m or 1h");
  if (!Number.isInteger(window) || window < 2 || window > 200)
    throw new RangeError("Expected an integer window from 2 to 200");
  if (
    !Array.isArray(selected) ||
    !selected.length ||
    new Set(selected).size !== selected.length ||
    selected.some((v) => !venues.includes(v))
  )
    throw new RangeError(`Choose distinct venues from ${venues.join(", ")}`);

  asset = asset.toUpperCase();
  const symbols = instruments(asset);
  const step = minutes[interval] * 60000;
  const cutoff = Math.floor(Date.now() / step) * step;
  // N+1 closes, room for lag and one in-progress candle.
  const limit = window + maxLag + 2;
  const series = await Promise.all(
    selected.map(async (venue: Venue) => {
      const symbol = symbols[venue];
      try {
        const candles = await fetchCandles(
          venue,
          symbol,
          interval,
          cutoff,
          limit,
        );
        return { venue, symbol, prices: closedPrices(candles, cutoff, step) };
      } catch (cause) {
        // Avoid exposing request headers, configuration or raw response bodies.
        const code =
          cause && typeof cause === "object" && "code" in cause
            ? cause.code
            : undefined;
        const error =
          typeof code === "number" && code >= 400 && code < 600
            ? `Candle request failed (HTTP ${code})`
            : "Candle request failed or response malformed";
        return { venue, symbol, error };
      }
    }),
  );

  let best: Reading[] = [];
  let coverage = -1;
  let closedAt = cutoff;
  for (let lag = 0; lag <= maxLag; lag++) {
    const end = cutoff - lag * step;
    const results = series.map(({ venue, symbol, prices, error }): Reading => {
      if (!prices) return { venue, symbol, error };
      const closes = pricesEndingAt(prices, end, step, window);
      if (!closes)
        return {
          venue,
          symbol,
          error: `Need ${window + 1} consecutive closed candles`,
        };
      return {
        venue,
        symbol,
        volatility: annualizedVolatility(closes, interval),
      };
    });
    const count = results.filter((row) => "volatility" in row).length;
    if (count > coverage) {
      best = results;
      coverage = count;
      closedAt = end;
    }
    if (count === series.length) break;
  }
  return {
    asset,
    interval,
    window,
    closedAt: new Date(closedAt).toISOString(),
    results: best,
  };
}
