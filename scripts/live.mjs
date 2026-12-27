import { compareVolatility } from "../dist/index.js";

if (process.env.RUN_LIVE_TESTS !== "1") {
  console.log("SKIP live reads (requires RUN_LIVE_TESTS=1)");
} else {
  const { closedAt, results } = await compareVolatility();
  for (const row of results) {
    if (Number.isFinite(row.volatility) && row.volatility >= 0) {
      console.log(
        `PASS ${row.venue} ${row.symbol} ${closedAt} ${(row.volatility * 100).toFixed(2)}%`,
      );
    } else {
      console.log(
        `FAIL ${row.venue} ${row.symbol} ${row.error ?? "invalid volatility"}`,
      );
      process.exitCode = 1;
    }
  }
}
