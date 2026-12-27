import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import nock from "nock";
import {
  closes,
  end,
  hour,
  mockAll,
  mockBinance,
  mockCoinbase,
} from "./fixtures.mjs";
import {
  annualizedVolatility,
  compareVolatility,
  venues,
} from "../dist/index.js";

afterEach(() => {
  const pending = nock.pendingMocks();
  nock.cleanAll();
  assert.deepEqual(pending, []);
});

test("all ten SDKs read public hourly candles at one cutoff", async (t) => {
  t.mock.method(Date, "now", () => end + hour / 2);
  mockAll();
  const report = await compareVolatility();
  assert.equal(report.closedAt, new Date(end).toISOString());
  assert.equal(report.results.length, 10);
  assert.deepEqual(
    report.results.map((r) => r.venue),
    venues,
  );
  for (const result of report.results) {
    assert.equal(
      result.volatility,
      annualizedVolatility(closes, "1h"),
      result.venue,
    );
  }
});

test("newest-first Coinbase missing the last bucket shifts both windows together", async (t) => {
  t.mock.method(Date, "now", () => end);
  mockCoinbase([
    [end, 500],
    [end - 2 * hour, 8],
    [end - 3 * hour, 4],
    [end - 4 * hour, 8],
  ]);
  mockBinance();
  const report = await compareVolatility({
    venues: ["coinbase", "binance"],
    window: 2,
  });
  assert.equal(report.closedAt, new Date(end - hour).toISOString());
  assert.equal(
    report.results[0].volatility,
    annualizedVolatility([8, 4, 8], "1h"),
  );
  assert.equal(
    report.results[1].volatility,
    annualizedVolatility(closes.slice(-4, -1), "1h"),
  );
});

test("a gap and a failed request leave usable venues intact", async (t) => {
  t.mock.method(Date, "now", () => end);
  mockCoinbase([
    [end - hour, 5],
    [end - 3 * hour, 6],
    [end - 4 * hour, 7],
  ]);
  mockBinance();
  nock("https://api.kraken.com").get("/0/public/OHLC").query(true).reply(503);
  const report = await compareVolatility({
    venues: ["coinbase", "binance", "kraken"],
    window: 2,
  });
  assert.equal(report.closedAt, new Date(end).toISOString());
  assert.match(report.results[0].error, /consecutive/);
  assert.equal(
    report.results[1].volatility,
    annualizedVolatility(closes.slice(-3), "1h"),
  );
  assert.match(report.results[2].error, /request/i);
});

test("rejects invalid options before requests", async () => {
  for (const options of [
    { window: 1 },
    { window: 201 },
    { window: 2.5 },
    { interval: "2d" },
    { asset: "BTC/USD" },
    { venues: [] },
    { venues: ["nope"] },
    { venues: ["okx", "okx"] },
  ]) {
    await assert.rejects(compareVolatility(options), RangeError);
  }
});

test("Coinbase minute intervals use aligned Unix seconds and ignore the open bar", async (t) => {
  t.mock.method(Date, "now", () => end + 30000);
  for (const [minutes, granularity] of [
    [1, "ONE_MINUTE"],
    [5, "FIVE_MINUTE"],
    [15, "FIFTEEN_MINUTE"],
  ]) {
    const interval = `${minutes}m`;
    const step = minutes * 60;
    nock("https://api.coinbase.com")
      .get("/api/v3/brokerage/market/products/ETH-USD/candles")
      .query({
        granularity,
        start: String(end / 1000 - 6 * step),
        end: String(end / 1000),
      })
      .reply(200, {
        candles: ["999", "103", "104", "100"].map((close, i) => ({
          start: String(end / 1000 - i * step),
          close,
        })),
      });
    const report = await compareVolatility({
      asset: "eth",
      venues: ["coinbase"],
      interval,
      window: 2,
    });
    assert.equal(report.closedAt, new Date(end).toISOString());
    assert.equal(
      report.results[0].volatility,
      annualizedVolatility([100, 104, 103], interval),
    );
  }
});

test("stale windows outside the lag allowance are rejected", async (t) => {
  t.mock.method(Date, "now", () => end);
  mockCoinbase([4, 5, 6].map((i) => [end - i * hour, 100]));
  const report = await compareVolatility({ venues: ["coinbase"], window: 2 });
  assert.match(report.results[0].error, /consecutive/);
});

test("exchange flags exclude unfinished bars even past their nominal end", async (t) => {
  t.mock.method(Date, "now", () => end);
  const times = [1, 2, 3, 4].map((i) => end - i * hour);
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query(true)
    .reply(
      200,
      times.map((ms, i) => [
        String(ms / 1000),
        "1",
        i === 0 ? "200" : "100",
        "3",
        "4",
        "5",
        "6",
        String(i !== 0),
      ]),
    );
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query(true)
    .reply(200, {
      code: "0",
      msg: "",
      data: times.map((ms, i) => [
        String(ms),
        "1",
        "2",
        "3",
        i === 0 ? "200" : "100",
        "5",
        "6",
        "7",
        i === 0 ? "0" : "1",
      ]),
    });
  for (const venue of ["gateio", "okx"]) {
    const report = await compareVolatility({ venues: [venue], window: 2 });
    assert.equal(report.closedAt, new Date(end - hour).toISOString());
    assert.equal(report.results[0].volatility, 0);
  }
});
