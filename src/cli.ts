#!/usr/bin/env node
import { parseArgs } from "node:util";
import {
  compareVolatility,
  type Interval,
  type Report,
  type Venue,
  venues,
} from "./index.js";

const help = `Usage: multi-exchange-historical-volatility-cli [options]

Compare annualized historical volatility on closed public candles.

  --asset SYMBOL   Base asset (default BTC)
  --interval SIZE  1m, 5m, 15m or 1h (default 1h)
  --window N       Number of log returns, 2 to 200 (default 20)
  --venues LIST    Comma-separated venues (default all)
  --json           Print JSON with volatility as a fraction
  -h, --help       Show help

Venues: ${venues.join(", ")}`;

function printTable(report: Report) {
  const { asset, interval, window, closedAt, results } = report;
  console.log(
    `${asset} | ${interval} | ${window} returns | closed ${closedAt}`,
  );
  const width = Math.max(12, ...results.map((row) => row.symbol.length + 2));
  console.log(`${"Venue".padEnd(14)}${"Symbol".padEnd(width)}Annualized HV`);
  for (const row of results) {
    const value =
      "error" in row
        ? `ERROR  ${row.error}`
        : `${(100 * row.volatility).toFixed(2)}%`;
    console.log(row.venue.padEnd(14) + row.symbol.padEnd(width) + value);
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      help: { type: "boolean", short: "h" },
      asset: { type: "string" },
      interval: { type: "string" },
      venues: { type: "string" },
      window: { type: "string" },
      json: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(help);
    return;
  }
  const report = await compareVolatility({
    asset: values.asset,
    interval: values.interval as Interval | undefined,
    window: values.window === undefined ? undefined : Number(values.window),
    venues: values.venues?.split(",").map((v) => v.trim()) as
      | Venue[]
      | undefined,
  });
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else printTable(report);
  if (report.results.some((row) => "error" in row)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
