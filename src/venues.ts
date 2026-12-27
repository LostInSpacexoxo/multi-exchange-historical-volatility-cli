import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV3 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import { type Candle, type Interval, minutes } from "./volatility.js";

export function instruments(asset: string) {
  return {
    gateio: `${asset}_USDT`,
    kucoin: `${asset}-USDT`,
    coinbase: `${asset}-USD`,
    hyperliquid: asset,
    kraken: `${asset === "BTC" ? "XBT" : asset}USD`,
    htx: `${asset.toLowerCase()}usdt`,
    binance: `${asset}USDT`,
    bybit: `${asset}USDT`,
    okx: `${asset}-USDT`,
    bitget: `${asset}USDT`,
  };
}

export type Venue = keyof ReturnType<typeof instruments>;
export const venues = Object.freeze(Object.keys(instruments("BTC")) as Venue[]);

const granularity = {
  "1m": "ONE_MINUTE",
  "5m": "FIVE_MINUTE",
  "15m": "FIFTEEN_MINUTE",
  "1h": "ONE_HOUR",
} as const;

const kucoinInterval = {
  "1m": "1min",
  "5m": "5min",
  "15m": "15min",
  "1h": "1hour",
} as const;

const network = { timeout: 15000 };

function ohlc(row: readonly (string | number)[]): Candle {
  return [Number(row[0]), Number(row[4])];
}

export async function fetchCandles(
  venue: Venue,
  symbol: string,
  interval: Interval,
  end: number,
  limit: number,
): Promise<Candle[]> {
  const count = minutes[interval];
  const start = end - limit * count * 60000;
  const bar = interval === "1h" ? "1H" : interval;
  switch (venue) {
    case "gateio": {
      const rows = await new Gate({}, network).getSpotCandles({
        currency_pair: symbol,
        interval,
        limit,
      });
      return rows
        .filter((row) => String(row[7]) !== "false")
        .map((row) => [Number(row[0]) * 1000, Number(row[2])]);
    }
    case "kucoin": {
      const { data } = await new Kucoin({}, network).getKlines({
        symbol,
        type: kucoinInterval[interval],
        startAt: start / 1000,
        endAt: end / 1000,
      });
      return data.map((row) => [Number(row[0]) * 1000, Number(row[2])]);
    }
    case "coinbase": {
      const { candles } = await new Coinbase(
        {},
        network,
      ).getPublicProductCandles({
        product_id: symbol,
        granularity: granularity[interval],
        start: String(start / 1000),
        end: String(end / 1000),
      });
      return candles.map((row) => [
        Number(row.start) * 1000,
        Number(row.close),
      ]);
    }
    case "hyperliquid": {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: symbol,
        interval,
        startTime: start,
        endTime: end,
      });
      return rows.map((row) => [row.t, Number(row.c)]);
    }
    case "kraken": {
      const { result } = await new Kraken({}, network).getCandles({
        pair: symbol,
        interval: count,
        since: start / 1000,
      });
      // Kraken can canonicalize the requested pair and also returns a numeric cursor.
      const rows = Object.values(result).find(Array.isArray);
      if (!rows) throw new Error("Missing OHLC rows");
      return rows.map((row) => [row[0] * 1000, Number(row[4])]);
    }
    case "htx": {
      const { data } = await new Htx({}, network).getKlines({
        symbol,
        period: `${count}min`,
        size: limit,
      });
      return data.map((row) => [row.id * 1000, Number(row.close)]);
    }
    case "binance": {
      const rows = await new Binance({}, network).getKlines({
        symbol,
        interval,
        limit,
      });
      return rows.map(ohlc);
    }
    case "bybit": {
      const { result } = await new Bybit({}, network).getKline({
        category: "spot",
        symbol,
        interval: `${count}`,
        limit,
      });
      return result.list.map(ohlc);
    }
    case "okx": {
      const rows = await new Okx({}, network).getCandles({
        instId: symbol,
        bar,
        limit: String(limit),
      });
      return rows.filter((row) => row[8] === "1").map(ohlc);
    }
    case "bitget": {
      const { data } = await new Bitget({}, network).getCandles({
        category: "SPOT",
        symbol,
        interval: bar,
        limit: String(limit),
      });
      return data.map(ohlc);
    }
  }
}
