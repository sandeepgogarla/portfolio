// The commands behind `npm run ...`. It has no dependencies, because it has to work before anything
// is installed, and it runs the same on macOS, Linux and Windows.

import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseEnv } from "node:util";

const root = join(import.meta.dirname, "..");
const api = join(root, "api");
const web = join(root, "web");
const envFile = join(root, ".env");

const [command, ...args] = process.argv.slice(2);

/** What the person running this has to fix. Shown without a stack trace. */
class Stop extends Error {}

// ─── Running things ──────────────────────────────────────────────────────────────

function settings() {
  const saved = existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {};
  // Real environment variables win over .env, so one-off overrides work as expected.
  return { ...saved, ...process.env };
}

function run(program, programArgs, options = {}) {
  const result = spawnSync(program, programArgs, { stdio: "inherit", env: settings(), ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  return result;
}

/** npm, without depending on how it is installed. */
function npm(npmArgs, options) {
  const cli = process.env.npm_execpath;
  return cli
    ? run(process.execPath, [cli, ...npmArgs], { cwd: web, ...options })
    : run("npm", npmArgs, { cwd: web, shell: process.platform === "win32", ...options });
}

function python(pythonArgs, options) {
  requireUv();
  return run("uv", ["run", "--quiet", "--no-dev", "python", "-m", ...pythonArgs], { cwd: api, ...options });
}

function requireUv() {
  if (spawnSync("uv", ["--version"], { stdio: "ignore" }).status === 0) return;
  const install =
    process.platform === "win32"
      ? 'powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"'
      : "curl -LsSf https://astral.sh/uv/install.sh | sh";
  throw new Stop(
    `The API needs uv, which also takes care of installing Python. Install it with:\n\n  ${install}\n\n` +
      "Then open a new terminal and run this again.",
  );
}

// ─── Setup ───────────────────────────────────────────────────────────────────────

/** Replace the value of one setting in the text of an .env file. */
function withValue(text, name, value) {
  const line = `${name}=${value}`;
  const pattern = new RegExp(`^${name}=.*$`, "m");
  return pattern.test(text) ? text.replace(pattern, () => line) : `${text.trimEnd()}\n${line}\n`;
}

function createEnv() {
  const isNew = !existsSync(envFile);
  let text = readFileSync(isNew ? join(root, ".env.example") : envFile, "utf8");
  const values = parseEnv(text);
  for (const name of ["API_SECRET", "CRON_SECRET"]) {
    if (!values[name]) text = withValue(text, name, randomBytes(24).toString("hex"));
  }
  writeFileSync(envFile, text);
  console.log(isNew ? "Created .env with two fresh secrets." : ".env is already there. Kept your values.");
}

async function askForDatabase() {
  if (settings().DATABASE_URL || !process.stdin.isTTY) return;
  console.log(
    "\nThe database is optional. With one you get the admin, enquiries, the guestbook and view counts.\n" +
      "On supabase.com, create a free project, press Connect and copy the Transaction pooler address.",
  );
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const url = (await prompt.question("Paste it here, or press Enter to do this later: ")).trim();
  prompt.close();
  if (url) writeFileSync(envFile, withValue(readFileSync(envFile, "utf8"), "DATABASE_URL", `"${url}"`));
}

async function setup() {
  requireUv();
  console.log("Installing the API...");
  run("uv", ["sync", "--quiet"], { cwd: api });
  console.log("Installing the site...");
  npm(["install", "--no-fund", "--no-audit"]);
  createEnv();
  await askForDatabase();
  console.log();
  python(["app.cli", "push"]);
  if (settings().DATABASE_URL && process.stdin.isTTY) {
    console.log();
    python(["app.cli", "password", "--if-missing"]);
  }
  console.log("\nReady. Start the site with `npm run dev`, then open http://localhost:3000");
}

// ─── Development ─────────────────────────────────────────────────────────────────

/** Port 8000 for the API, or any free one if another program has that. */
async function freePort() {
  const claim = (port) =>
    new Promise((resolve, reject) => {
      const server = createServer().once("error", reject);
      server.listen(port, "127.0.0.1", () => {
        const { port: claimed } = server.address();
        server.close(() => resolve(String(claimed)));
      });
    });
  return claim(8000).catch(() => claim(0));
}

async function dev() {
  requireUv();
  const port = await freePort();
  const env = { ...settings(), API_URL: `http://127.0.0.1:${port}` };
  if (!env.API_SECRET) throw new Stop("There is no API_SECRET yet. Run `npm run setup` first.");
  const processes = [
    spawn(
      "uv",
      ["run", "uvicorn", "app.main:app", "--reload", "--reload-dir", "app", "--port", port],
      { cwd: api, env, stdio: "inherit" },
    ),
    spawn(process.execPath, [join(web, "node_modules", "next", "dist", "bin", "next"), "dev", ...args], {
      cwd: web,
      env,
      stdio: "inherit",
    }),
  ];
  let stopping = false;
  const stop = (code, patience) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    const stopAll = () => processes.forEach((child) => child.kill());
    setTimeout(stopAll, patience).unref();
  };
  for (const child of processes) child.on("exit", (code) => stop(code ?? 0, 0));
  // Ctrl+C reaches both programs without our help. Uvicorn can hang when it is told twice at once, so
  // this waits a second before it stops what is still running.
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0, 1_000));
}

// ─── For developers ──────────────────────────────────────────────────────────────

/** Regenerate the site's TypeScript types from the API's models. */
function types() {
  const { stdout } = python(["app.cli", "openapi"], {
    stdio: ["ignore", "pipe", "inherit"],
    encoding: "utf8",
  });
  const file = join(tmpdir(), `portfolio-openapi-${process.pid}.json`);
  writeFileSync(file, stdout);
  npm(["exec", "--", "openapi-typescript", file, "--output", "src/lib/api-types.ts", "--default-non-nullable"]);
}

function test() {
  requireUv();
  run("uv", ["run", "ruff", "check", "."], { cwd: api });
  run("uv", ["run", "ruff", "format", "--check", "."], { cwd: api });
  run("uv", ["run", "mypy"], { cwd: api });
  run("uv", ["run", "pytest"], { cwd: api });
  npm(["run", "check"]);
  python(["app.cli", "push", "--check"]);
}

// ─────────────────────────────────────────────────────────────────────────────────

const commands = {
  setup,
  dev,
  content: () => python(["app.cli", "push", ...args]),
  "content:pull": () => python(["app.cli", "pull", ...args]),
  password: () => python(["app.cli", "password", ...args]),
  types,
  test,
  "test:e2e": () => npm(["run", "test:e2e", "--", ...args]),
};

try {
  if (!commands[command]) throw new Stop(`Pick one of these: ${Object.keys(commands).join(", ")}`);
  await commands[command]();
} catch (error) {
  if (!(error instanceof Stop)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
