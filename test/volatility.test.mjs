import assert from "node:assert/strict";
import test from "node:test";
import {
  annualizedVolatility,
  closedPrices,
  pricesEndingAt,
} from "../dist/volatility.js";

test("two opposite log returns give sample SD times the interval factor", () => {
  for (const [interval, perDay] of Object.entries({
    "1m": 1440,
    "5m": 288,
    "15m": 96,
    "1h": 24,
  })) {
    const expected = Math.log(2) * Math.sqrt(2 * 365 * perDay);
    assert.ok(
      Math.abs(annualizedVolatility([1, 2, 1], interval) - expected) < 1e-10,
    );
  }
});

test("flat prices and constant log returns produce zero", () => {
  assert.equal(annualizedVolatility([42, 42, 42, 42], "1h"), 0);
  assert.equal(annualizedVolatility([1, 2, 4, 8], "1h"), 0);
});

test("requires a sample and finite positive closes", () => {
  for (const prices of [
    [],
    [1, 2],
    [0, 2, 3],
    [-1, 2, 3],
    [1, 2, Infinity],
    [1, NaN, 2],
  ]) {
    assert.throws(() => annualizedVolatility(prices, "1h"), RangeError);
  }
  assert.throws(() => annualizedVolatility([1, 2, 3], "4d"), RangeError);
});

test("reads exact closed buckets chronologically regardless of order", () => {
  const prices = closedPrices(
    [
      [400, 999],
      [300, 4],
      [201, 99],
      [100, 2],
      [200, 3],
      [100, 2],
    ],
    400,
    100,
  );
  assert.deepEqual(pricesEndingAt(prices, 400, 100, 2), [2, 3, 4]);
  assert.equal(pricesEndingAt(prices, 500, 100, 2), undefined);
  assert.equal(pricesEndingAt(prices, 400, 100, 3), undefined);
});

test("gaps, invalid and conflicting closes break the window", () => {
  for (const middle of [
    [],
    [[200, 0]],
    [[200, NaN]],
    [
      [200, 3],
      [200, 4],
    ],
  ]) {
    const prices = closedPrices(
      [[0, 1], [100, 2], ...middle, [300, 4]],
      400,
      100,
    );
    assert.equal(pricesEndingAt(prices, 400, 100, 2), undefined);
  }
});
