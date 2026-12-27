import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function run(...args) {
  return spawnSync(
    process.execPath,
    ["--import", "./test/offline.mjs", "dist/cli.js", ...args],
    { encoding: "utf8" },
  );
}

test("text output includes cutoff, symbol and annualized percent", () => {
  const { status, stdout, stderr } = run("--venues", "coinbase,kraken");
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-01-02T00:00:00.000Z/);
  assert.match(stdout, /coinbase\s+BTC-USD\s+12.93%/);
  assert.match(stdout, /kraken\s+XBTUSD\s+12.93%/);
  assert.doesNotMatch(stdout, /binance/);
});

test("JSON contains a numeric fraction", () => {
  const { status, stdout, stderr } = run(
    "--json",
    "--venues",
    "binance",
    "--window",
    "2",
  );
  assert.equal(status, 0, stderr);
  const report = JSON.parse(stdout);
  assert.equal(report.window, 2);
  assert.equal(report.results.length, 1);
  assert.ok(Number.isFinite(report.results[0].volatility));
});

test("unavailable data and invalid inputs have distinct nonzero statuses", () => {
  const missing = run("--json", "--venues", "coinbase", "--window", "100");
  assert.equal(missing.status, 1);
  assert.match(JSON.parse(missing.stdout).results[0].error, /101 consecutive/);
  const invalid = run("--window", "0");
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /window/);
});
