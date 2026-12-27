import nock from "nock";

nock.disableNetConnect();
export const end = Date.parse("2026-01-02T00:00:00Z");
export const hour = 3600000;
export const closes = Array.from(
  { length: 21 },
  (_, i) => 50000 + 100 * i + (i % 3) * 50,
);
const rows = [...closes, 99999].map((close, i) => [
  end + (i - 21) * hour,
  String(close),
]);
const newest = rows.toReversed();
const tuples = newest.map(([t, c]) => [String(t), "1", "2", "3", c, "5", "6"]);

export function mockCoinbase(data = newest) {
  nock("https://api.coinbase.com")
    .get("/api/v3/brokerage/market/products/BTC-USD/candles")
    .query(
      (q) =>
        q.granularity === "ONE_HOUR" &&
        Number(q.start) <= (end - 4 * hour) / 1000 &&
        Number(q.end) === end / 1000,
    )
    .reply(200, {
      candles: data.map(([t, close]) => ({
        start: String(t / 1000),
        close,
        low: "1",
        high: "2",
        open: "3",
        volume: "4",
      })),
    });
}

export function mockBinance() {
  nock("https://api.binance.com")
    .get("/api/v3/klines")
    .query(
      (q) =>
        q.symbol === "BTCUSDT" && q.interval === "1h" && Number(q.limit) >= 6,
    )
    .reply(
      200,
      rows.map(([t, c]) => [
        t,
        "1",
        "2",
        "3",
        c,
        "5",
        t + hour - 1,
        "7",
        8,
        "9",
        "10",
        "0",
      ]),
    );
}

export function mockAll() {
  mockCoinbase();
  mockBinance();
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query({ currency_pair: "BTC_USDT", interval: "1h", limit: "24" })
    .reply(
      200,
      rows.map(([t, c]) => [
        String(t / 1000),
        "1",
        c,
        "3",
        "4",
        "5",
        "6",
        t < end,
      ]),
    );
  nock("https://api.kucoin.com")
    .get("/api/v1/market/candles")
    .query(
      (q) =>
        q.symbol === "BTC-USDT" &&
        q.type === "1hour" &&
        Number(q.endAt) === end / 1000,
    )
    .reply(200, {
      code: "200000",
      data: newest.map(([t, c]) => [
        String(t / 1000),
        "1",
        c,
        "3",
        "4",
        "5",
        "6",
      ]),
    });
  const hyper = nock("https://api.hyperliquid.xyz");
  hyper
    .post("/info", { type: "allPerpMetas" })
    .reply(200, [{ universe: [{ name: "BTC", szDecimals: 5 }] }]);
  hyper
    .post("/info", { type: "spotMeta" })
    .reply(200, { tokens: [], universe: [] });
  hyper.post("/info", { type: "perpDexs" }).reply(200, [null]);
  hyper
    .post("/info", {
      type: "candleSnapshot",
      req: {
        coin: "BTC",
        interval: "1h",
        startTime: end - 24 * hour,
        endTime: end,
      },
    })
    .reply(
      200,
      rows.map(([t, c]) => ({ t, T: t + hour - 1, s: "BTC", i: "1h", c })),
    );
  nock("https://api.kraken.com")
    .get("/0/public/OHLC")
    .query((q) => q.pair === "XBTUSD" && q.interval === "60")
    .reply(200, {
      error: [],
      result: {
        last: end / 1000,
        XXBTZUSD: rows.map(([t, c]) => [
          t / 1000,
          "1",
          "2",
          "3",
          c,
          "5",
          "6",
          7,
        ]),
      },
    });
  nock("https://api-aws.huobi.pro")
    .get("/market/history/kline")
    .query({ symbol: "btcusdt", period: "60min", size: "24" })
    .reply(200, {
      status: "ok",
      data: newest.map(([t, c]) => ({ id: t / 1000, close: Number(c) })),
    });
  nock("https://api.bybit.com")
    .get("/v5/market/kline")
    .query({ symbol: "BTCUSDT", category: "spot", interval: "60", limit: "24" })
    .reply(200, {
      retCode: 0,
      retMsg: "OK",
      result: { category: "spot", symbol: "BTCUSDT", list: tuples },
    });
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query({ instId: "BTC-USDT", bar: "1H", limit: "24" })
    .reply(200, {
      code: "0",
      msg: "",
      data: tuples.map((row) => [
        ...row,
        "7",
        Number(row[0]) < end ? "1" : "0",
      ]),
    });
  nock("https://api.bitget.com")
    .get("/api/v3/market/candles")
    .query({ category: "SPOT", symbol: "BTCUSDT", interval: "1H", limit: "24" })
    .reply(200, { code: "00000", msg: "success", data: tuples });
}
