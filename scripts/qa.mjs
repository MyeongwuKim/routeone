/** 작업 폴더의 변경 선택과 전체 회귀에서 같은 테스트 목록과 실행 옵션을 사용한다. */
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import { createVerificationPlan, WORKSPACES } from "./related-tests.mjs";

// QA 자식 프로세스에는 시스템 실행 경로와 도구 설정만 전달한다.
const environment = Object.fromEntries([
  "PATH", "HOME", "TMPDIR", "LANG", "USER", "CI", "GITHUB_ACTIONS", "PNPM_HOME",
  "PLAYWRIGHT_BROWSERS_PATH", "DEVELOPER_DIR", "SDKROOT", "DOCKER_HOST", "npm_execpath",
].filter(key => process.env[key]).map(key => [key, process.env[key]]));
const [mode, ...paths] = process.argv.slice(2);
// PR에서만 Linux 검사를 두 러너로 분배한다. 로컬 전체 검사와 변경 선택은 그대로 유지한다.
const lane = mode === "node" ? paths[0] : undefined;
if (lane !== undefined && !["browser", "build"].includes(lane)) throw Error("지원하지 않는 CI 작업입니다.");
const root = process.cwd();
const results = join(root, "qa-results");
const log = join(results, "latest.log");
const html = join(results, "html");
if (mode === "report") {
  const browser = existsSync(join(html, "index.html"));
  if (existsSync(log)) {
    const lines = readFileSync(log, "utf8").split("\n");
    const summary = lines.filter(line =>
      /^(✅|❌|ℹ (tests|pass|fail|cancelled|skipped)|선택된 테스트 없음)/.test(line)
      || (line.startsWith("✖ ") && /\(.*ms\)$/.test(line)));
    console.log(paths.includes("--text") ? lines.join("\n") : [lines[0], ...summary, log].join("\n"));
  } else if (!browser) throw Error("저장된 QA 결과가 없습니다.");
  if (browser && !paths.includes("--text")) {
    process.exitCode = spawnSync("pnpm", ["exec", "playwright", "show-report", html], { stdio: "inherit" }).status ?? 1;
  }
} else {
  if (!["quick", "all", "node", "swift"].includes(mode)) throw Error("지원하지 않는 검사입니다.");
  mkdirSync(results, { recursive: true });
  writeFileSync(log, `${new Date().toISOString()} · ${mode}\n`);
  const temp = mkdtempSync(join(tmpdir(), "masil-qa-"));
  try {
    verify(temp);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function record(message) {
  console.log(message);
  appendFileSync(log, message + "\n");
}

// 한 영역이 실패해도 나머지 진단을 수집하고 최종 종료 코드에는 실패를 유지한다.
function run(label, command, args, cwd, extra = {}) {
  record(`\n▶ ${label}`);
  const result = spawnSync(command, args, {
    cwd, encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
    env: {
      ...environment, TZ: "Asia/Seoul", DATABASE_URL: "mongodb://127.0.0.1:27187/routeone_qa?directConnection=true",
      ROUTEONE_TRANSACTION_TEST_DATABASE_URL: "", ROUTEONE_QA_MONGO: "0",
      ROUTEONE_TEST_LOCAL_MONGO: "0", ROUTEONE_TEST_SHARED_LOCAL_MONGO: "0", ...extra,
    },
  });
  record([result.stdout, result.stderr, result.error?.message].filter(Boolean).join("\n").trim());
  if (result.status !== 0) process.exitCode = 1;
  record(`${result.status === 0 ? "✅" : "❌"} ${label}`);
  return result.status === 0;
}

function git(...args) {
  return execFileSync("git", [...args, "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
}

function verify(temp) {
  const all = mode !== "quick";
  const untracked = git("ls-files", "--others", "--exclude-standard");
  const files = [...git("ls-files", "--cached"), ...untracked].filter(file =>
    !/(^|\/)(node_modules|\.env(\..*)?)$/.test(file) && existsSync(file) && lstatSync(file).isFile());
  const changedPaths = all || paths.length ? paths : [...git("diff", "HEAD", "--name-only", "--no-renames"), ...untracked];
  const plan = createVerificationPlan({ root, files, changedPaths, all });
  const { groups, swift } = plan;
  for (const file of plan.uncoveredPaths) record(`연결된 자동 테스트 없음 · ${file}`);
  if (mode !== "node" && swift) {
    const binary = join(temp, "ledger");
    if (run("Swift 컴파일", "swiftc", ["-module-cache-path", join(temp, "cache"), ...swift.sources, swift.test, "-o", binary], root))
      run("Swift 도착 알림", binary, [], root);
  } else if (mode === "swift" || mode === "all") throw Error("Swift 테스트를 찾지 못했습니다.");
  if (mode === "swift") return;

  // 빌드 산출물과 로컬 .env가 기존 앱 번들 또는 검사 결과에 섞이지 않게 한다.
  const base = join(temp, "repo");
  for (const file of files) {
    const target = join(base, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(file, target);
  }
  for (const dir of ["", ...WORKSPACES]) {
    symlinkSync(join(root, dir, "node_modules"), join(base, dir, "node_modules"), "dir");
  }
  if (all) {
    groups.api.push(...plan.skippedIntegration);
  } else {
    for (const file of plan.skippedIntegration) record(`격리 DB 검사 · pnpm qa:all 필요 · ${file}`);
  }
  for (const [group, tests] of Object.entries(groups)) {
    const groupLane = group === "api" ? "build" : "browser";
    if (lane && lane !== groupLane) continue;
    if (!tests.length) {
      if (all) throw Error(`${group} 테스트 파일이 없습니다.`);
      continue;
    }
    const dir = group === "scripts" ? "." : `apps/${group}`;
    const args = ["node"];
    const env = {};
    if (group === "api") args.push("--import", "tsx");
    if (group === "web") {
      args.push("--import", "../api/node_modules/tsx/dist/loader.mjs");
      env.TSX_TSCONFIG_PATH = "tsconfig.app.json";
    }
    args.push("--test", "--test-reporter=spec", "--test-concurrency=2", ...tests.map(file => relative(dir, file)));
    if (all && group === "api") args.unshift("bash", "../../scripts/qa-mongo.sh");
    run(`${group} · ${tests.length}개 파일`, args.shift(), args, join(base, dir), env);
  }
  if (all && lane !== "browser") {
    run("웹 ESLint", "pnpm", ["lint"], base);
    run("API TypeScript 및 빌드", "pnpm", ["build:api"], base);
    run("웹 TypeScript 및 빌드", "pnpm", ["build:web"], base);
    run("WebView 번들", "pnpm", ["native:build:webview"], base);
    run("네이티브 TypeScript", "pnpm", ["native:typecheck"], base);
  }
  if (lane === "build") return;
  const browserChange = changedPaths.some(file =>
    ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "apps/web/package.json"].includes(file)
    || /^(e2e\/|playwright\.config|apps\/web\/src\/.*[Ll]anguage)/.test(file));
  if (all || browserChange) {
    run("Chromium", "pnpm", ["exec", "playwright", "test"], base, { QA_RESULTS: results });
  } else if (!swift && !Object.values(groups).some(tests => tests.length)) {
    record("선택된 테스트 없음 · 전체 검사는 pnpm qa:all");
    process.exitCode = 1;
  }
}
