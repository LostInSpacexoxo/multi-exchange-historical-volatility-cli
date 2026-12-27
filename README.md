# multi-exchange-historical-volatility-cli

Compare annualized historical volatility across ten venues at the same UTC
candle close. The CLI and ESM library use public market data only. They need
no credentials and have no order path.

## Install and run

Use Node.js 22.20 or newer and npm. From the repository root, install the
locked dependencies, build and inspect the CLI.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands read public production candles. The first uses BTC, all ten
venues, hourly bars and 20 log returns. The second selects two USD markets.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --venues coinbase,kraken --interval 15m --window 30 --json
```

To install the local release in a new project, run the following from the
built checkout. The installed command has the same options.

```sh
npm pack
mkdir -p .scratch/example
cd .scratch/example
npm init -y
npm install ../../multi-exchange-historical-volatility-cli-0.1.0.tgz
npx --no-install multi-exchange-historical-volatility-cli --help
cd ../..
```

## Reproduce an offline comparison

From the checkout after building, run the real clients against the test
fixtures with a fixed clock and network access blocked.

```sh
node --import ./test/offline.mjs dist/cli.js
```

Captured output follows. Each fixture encodes the same synthetic prices in
a different venue's format, so all ten values should agree.

```text
BTC | 1h | 20 returns | closed 2026-01-02T00:00:00.000Z
Venue         Symbol      Annualized HV
gateio        BTC_USDT    12.93%
kucoin        BTC-USDT    12.93%
coinbase      BTC-USD     12.93%
hyperliquid   BTC         12.93%
kraken        XBTUSD      12.93%
htx           btcusdt     12.93%
binance       BTCUSDT     12.93%
bybit         BTCUSDT     12.93%
okx           BTC-USDT    12.93%
bitget        BTCUSDT     12.93%
```

The table displays percentages. JSON and ESM return fractions, so 0.25
means 25%. A failed venue has an `error` field in place of `volatility`.
Exit status is 0 for complete results, 1 for any venue failure and 2 for
invalid arguments. Use `--venues` with a comma-separated list to restrict
requests to the markets you need.

## ESM

In the project where the tarball is installed, import the package by name.
The first call works offline on an array of consecutive closes in chronological
order. The second reads public data and returns the same report as `--json`.

```js
import {
  annualizedVolatility,
  compareVolatility,
} from "multi-exchange-historical-volatility-cli";

console.log(annualizedVolatility([100, 101, 100, 102], "1h"));

const report = await compareVolatility({
  asset: "BTC",
  venues: ["coinbase", "kraken"],
  interval: "5m",
  window: 20,
});
console.log(report.closedAt, report.results);
```

The package also exports `venues` and the TypeScript types `Options`, `Report`,
`Reading`, `Interval` and `Venue`.

## Calculation and alignment

- A window of N returns needs N + 1 consecutive positive, finite closes to
  warm up. The default is 20 returns from 21 closes. The comparison accepts
  2–200 returns to fit each venue's request in one page.
- For each consecutive pair, compute `r[i] = ln(close[i] / close[i-1])`.
  Use the sample standard deviation `sqrt(sum((r[i] - mean(r))²) / (N - 1))`.
  Population deviation would divide by N. Flat prices give zero volatility.
- Multiply the sample deviation by `sqrt(intervals per year)`, assuming
  continuous trading over 365 days.

| Interval | Intervals per year | Annualization factor |
| --- | ---: | --- |
| 1m | 525,600 | √525600 |
| 5m | 105,120 | √105120 |
| 15m | 35,040 | √35040 |
| 1h | 8,760 | √8760 |

The comparison takes one clock reading before making requests. A candle
qualifies when its UTC open time plus one interval is at or before that
reading. Explicitly unfinished Gate and OKX candles are excluded. The code
indexes candles by open time, so newest-first and oldest-first responses
produce the same window. Coinbase uses the public Advanced Trade candle
endpoint with start and end in Unix seconds.

To allow for reporting delays, the comparison checks the latest closed
bucket and the preceding two. It chooses the close with the most complete
venue windows, preferring the newest on a tie. Every successful row ends at
the reported `closedAt` boundary. Missing buckets, conflicting duplicate
closes or invalid prices break a window. No prices are filled in. A venue
without a full window at that close reports an error.

## Markets and SDKs

This project uses the Siebly SDKs because their typed clients make the
different candle parameters and response shapes easy to work with. The SDKs
handle request serialization and signing where required. These public reads
use the SDK defaults for broker and referral settings.

The default markets are shown below. `--asset` changes the base symbol.
Availability varies by venue. USD and USDT quotes can differ, and the
Hyperliquid perpetual can move differently from spot.

| Venue | BTC instrument | npm | GitHub |
| --- | --- | --- | --- |
| gateio | BTC_USDT spot | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) |
| kucoin | BTC-USDT spot | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) |
| coinbase | BTC-USD spot | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | BTC perpetual | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | XBTUSD spot | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) |
| htx | btcusdt spot | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) |
| binance | BTCUSDT spot | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) |
| bybit | BTCUSDT spot | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) |
| okx | BTC-USDT spot | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) |
| bitget | BTCUSDT spot | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) |

## Verification

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

Offline tests intercept responses below the SDKs. Package verification uses
`tar` and npm to inspect the archive for unexpected files, common secrets
and private paths. It installs the tarball in a temporary project under
`.scratch` and checks the executable and ESM exports.

The live check skips by default. The following opt-in command contacts the
public production APIs for all ten venues and prints PASS or FAIL per venue.
Any failure sets a nonzero exit status.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

[MIT license](LICENSE)
