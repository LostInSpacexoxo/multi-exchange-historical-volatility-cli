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
