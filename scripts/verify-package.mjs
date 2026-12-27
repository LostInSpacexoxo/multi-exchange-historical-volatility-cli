import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const { name, version, dependencies } = JSON.parse(
  readFileSync("package.json", "utf8"),
);
mkdirSync(".scratch", { recursive: true });
const dir = mkdtempSync(resolve(".scratch", "package-"));
const run = (cmd, args, cwd = dir) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: dir },
  });

const forbidden = [
  /\/(?:home|Users|workspaces?|private\/var|root)\/|[A-Z]:[\\/]+Users[\\/]/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_|npm_|sk-)[\w-]{20,}|AKIA[A-Z\d]{16}/,
  /(?:api[_-]?key|secret|password|passphrase|token)["']?\s*[:=]\s*["'][^"']{6,}/i,
  /https?:\/\/[^\s/]+:[^\s/]+@/,
];

try {
  run("npm", ["pack", "--silent", "--pack-destination", dir], process.cwd());
  const archive = join(dir, `${name}-${version}.tgz`);
  const files = run("tar", ["-tzf", archive]).trim().split("\n");
  for (const file of files) {
    assert.match(
      file,
      /^package\/(?:LICENSE|README\.md|package\.json|dist\/(?:cli|index|venues|volatility)\.(?:js|d\.ts))$/,
    );
    const contents = run("tar", ["-xOzf", archive, file]);
    assert.ok(
      !forbidden.some((pattern) => pattern.test(contents)),
      `Potential secret or private path in ${file}`,
    );
  }
  for (const file of [
    "dist/index.d.ts",
    "dist/cli.js",
    "LICENSE",
    "README.md",
  ]) {
    assert.ok(files.includes(`package/${file}`), `Missing ${file}`);
  }
  console.log(`PASS scanned ${files.length} packed files`);

  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    archive,
  ]);
  // Reject missing dependencies even if Node could resolve them from a parent directory.
  for (const dependency of Object.keys(dependencies)) {
    assert.ok(
      existsSync(join(dir, "node_modules", dependency, "package.json")),
      `Missing ${dependency}`,
    );
  }
  assert.match(
    run(join(dir, "node_modules", ".bin", name), ["--help"]),
    /Usage:/,
  );
  run(process.execPath, [
    "--input-type=module",
    "--eval",
    `
    import assert from "node:assert/strict";
    import {annualizedVolatility,compareVolatility,venues} from "${name}";
    assert.ok(import.meta.resolve("${name}").startsWith(new URL("./node_modules/", import.meta.url).href));
    assert.equal(venues.length,10);
    assert.equal(typeof compareVolatility,"function");
    assert.equal(annualizedVolatility([1,1,1],"1h"),0);
  `,
  ]);
  console.log(
    `PASS isolated install, CLI and ESM import for ${name}@${version}`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
