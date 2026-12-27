# Historical volatility v0.1.0

## Goal

Provide a keyless ESM library and CLI to compare annualized historical volatility
on ten venues at the same closed candle. Use only public reads through the
published Siebly SDKs, with their defaults intact.

## Decisions

- Target Node.js 22.20+ with TypeScript. Default to BTC, hourly candles and 20
  returns. Use spot markets quoted in USDT or USD, and Hyperliquid perpetuals.
- Support UTC intervals of 1m, 5m, 15m and 1h. Take a single clock snapshot,
  order candles by open time, exclude unfinished buckets, and align venues
  before comparing. Expose the observation time, instruments and failures.
  Consider the latest three closed buckets to allow for reporting lag. Select
  the most complete comparison, breaking ties by recency. Limit windows to
  2–200 returns so every venue can serve a single page.
- Require N + 1 consecutive positive closes. Use the sample standard deviation
  of N natural log returns times the square root of the number of intervals in
  365 days. Return zero for flat prices. Never bridge gaps.
- Publish compiled ESM, declarations, a command with text and JSON output,
  README and MIT license. Keep temporary files in the repository.

## Acceptance criteria

All ten adapters call the corresponding real SDK. Results share one closed
bucket and identify any venue without usable data. Invalid inputs and partial
failures yield a failing CLI exit status. Document the formula, assumptions,
install commands, reproducible output and SDK links.

## Test plan

Exercise known values, flat prices, warm-up, gaps, boundaries and alignment.
Mock HTTP responses beneath each real client, including reversed Coinbase
candles. Check types, lint, build and test offline. Pack and scan the archive,
install it in isolation and exercise both entry points. Provide an opt-in
RUN_LIVE_TESTS=1 public smoke test reporting each venue. Execution against
production is excluded from this run by standing rule 6.
