import { spawnSync } from "node:child_process";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./env-file.mjs";

const nativeRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const webRoot = path.resolve(nativeRoot, "../web");
const webDist = path.join(webRoot, "dist");
const generatedFile = path.join(nativeRoot, "src/generated/webBundle.ts");
const shouldSkipBuild = process.argv.includes("--skip-build");
const explicitEnvFile = process.env.ROUTEONE_ENV_FILE?.trim();
const envMode = process.env.NODE_ENV?.trim();

if (explicitEnvFile) {
  loadEnvFile(path.resolve(nativeRoot, explicitEnvFile));
} else {
  if (envMode) {
    loadEnvFile(path.join(nativeRoot, `.env.${envMode}`));
  }

  loadEnvFile(path.join(nativeRoot, ".env"));
}
const packageManager = process.env.npm_execpath?.includes("pnpm")
  ? "pnpm"
  : "npm";
const moduleSpecifierPrefix = "@routeone/";
const defaultWebviewBaseUrl = "https://routeone.native/";
const nativeWebviewBaseUrl = readNativeWebviewBaseUrl();
const nativeRuntimeConfig = {
  graphqlEndpoint: "/graphql",
  routerMode: "hash",
  webBundlePublicOrigin: readHttpOrigin(nativeWebviewBaseUrl)
};

function trimTrailingSlashes(value) {
  return value.replace(/\/+$/g, "");
}

function readNativeWebviewBaseUrl() {
  const publicBaseUrl =
    process.env.EXPO_PUBLIC_WEB_BUNDLE_BASE_URL?.trim() ||
    process.env.R2_PUBLIC_BASE_URL?.trim() ||
    "";

  return publicBaseUrl
    ? `${trimTrailingSlashes(publicBaseUrl)}/`
    : defaultWebviewBaseUrl;
}

function readHttpOrigin(value) {
  try {
    const url = new URL(value);

    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.origin;
    }
  } catch {
    return null;
  }

  return null;
}

async function buildNativeWebBundle() {
  const result = spawnSync(packageManager, ["run", "build"], {
    cwd: webRoot,
    env: {
      ...process.env,
      ROUTEONE_NATIVE_WEB_BUNDLE: "1",
    },
    stdio: "inherit",
    shell: process.platform === "win32"
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (!shouldSkipBuild) {
  await buildNativeWebBundle();
}

function normalizeDistAssetPath(assetPath) {
  return assetPath.trim().replace(/^\/+/, "").replace(/^\.\//, "");
}

function resolveDistAssetPath(assetPath, fromAssetPath) {
  const cleanAssetPath = assetPath.trim().split(/[?#]/)[0] ?? "";

  if (!cleanAssetPath || isExternalAssetUrl(cleanAssetPath)) {
    return null;
  }

  if (cleanAssetPath.startsWith("/")) {
    return normalizeDistAssetPath(cleanAssetPath);
  }

  if (!fromAssetPath) {
    return normalizeDistAssetPath(cleanAssetPath);
  }

  return path.posix
    .normalize(
      path.posix.join(path.posix.dirname(fromAssetPath), cleanAssetPath)
    )
    .replace(/^\.\//, "");
}

function toDistPath(assetPath) {
  const normalizedAssetPath = normalizeDistAssetPath(assetPath);
  const resolvedPath = path.resolve(webDist, normalizedAssetPath);

  if (!resolvedPath.startsWith(webDist)) {
    throw new Error(`Invalid dist asset path: ${assetPath}`);
  }

  return resolvedPath;
}

function getMimeType(filePath) {
  const extname = path.extname(filePath);

  if (extname === ".woff2") {
    return "font/woff2";
  }

  if (extname === ".woff") {
    return "font/woff";
  }

  if (extname === ".svg") {
    return "image/svg+xml";
  }

  if (extname === ".png") {
    return "image/png";
  }

  if (extname === ".jpg" || extname === ".jpeg") {
    return "image/jpeg";
  }

  if (extname === ".json") {
    return "application/json";
  }

  if (extname === ".js") {
    return "text/javascript";
  }

  if (extname === ".css") {
    return "text/css";
  }

  return "application/octet-stream";
}

function isExternalAssetUrl(assetUrl) {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(assetUrl);
}

async function toDataUrl(assetPath) {
  const filePath = toDistPath(assetPath);
  const file = await readFile(filePath);

  return `data:${getMimeType(filePath)};base64,${file.toString("base64")}`;
}

async function inlineCssAssetUrls(css, cssAssetPath) {
  let result = css;
  const matches = [...css.matchAll(/url\((["']?)([^"')]+)\1\)/g)];

  for (const match of matches) {
    const assetPath = resolveDistAssetPath(match[2], cssAssetPath);

    if (!assetPath) {
      continue;
    }

    const dataUrl = await toDataUrl(assetPath);
    result = result.replace(match[0], () => `url("${dataUrl}")`);
  }

  return result;
}

async function inlineStylesheets(html) {
  let result = html;
  const matches = [
    ...html.matchAll(/<link\s+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)
  ];

  // 분리된 화면 CSS는 data: 모듈에서 접근할 수 없다. 스타일이 빠진 번들 생성을 차단한다.
  const linked = new Set(matches.map(match => normalizeDistAssetPath(match[1])));
  const missing = (await collectDistFiles(webDist)).filter(
    asset => asset.startsWith("assets/") && asset.endsWith(".css") && !linked.has(asset)
  );
  if (missing.length) {
    throw new Error(`Unlinked native stylesheets: ${missing.join(", ")}`);
  }

  for (const match of matches) {
    const stylesheetPath = normalizeDistAssetPath(match[1]);
    const css = await readFile(toDistPath(stylesheetPath), "utf8");
    const inlinedCss = await inlineCssAssetUrls(css, stylesheetPath);
    result = result.replace(
      match[0],
      () =>
        `<style data-routeone-href="${match[1]}">\n${inlinedCss}\n</style>`
    );
  }

  return result;
}

function getTagAttribute(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}=["']([^"']+)["']`, "i"));
  return match?.[1] ?? null;
}

function getEntryModuleScripts(html) {
  const scripts = [...html.matchAll(/<script\b[^>]*><\/script>/gi)];

  return scripts
    .map((match) => match[0])
    .filter((tag) => getTagAttribute(tag, "type") === "module")
    .map((tag) => getTagAttribute(tag, "src"))
    .filter((src) => typeof src === "string")
    .map((src) => normalizeDistAssetPath(src));
}

function cleanupDocument(html) {
  return html
    .replace(/<link\s+rel="icon"[^>]*>\s*/g, "")
    .replace(/<link\s+rel="preload"[^>]*as="font"[^>]*>\s*/g, "")
    .replace(
      /<link\b(?=[^>]*\brel=["']modulepreload["'])[^>]*>\s*/gi,
      ""
    )
    .replace(
      /<script\b(?=[^>]*\btype=["']module["'])(?=[^>]*\bsrc=)[^>]*><\/script>\s*/gi,
      ""
    )
    .replace(
      /<head>/,
      `<head>
    <base href="${nativeWebviewBaseUrl}" />
    <script data-routeone-runtime-config>
      window.RouteOneRuntimeConfig = Object.assign({}, window.RouteOneRuntimeConfig, ${JSON.stringify(
        nativeRuntimeConfig
      )});
    </script>`
    );
}

async function collectDistFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...(await collectDistFiles(entryPath)));
      continue;
    }

    if (entry.isFile()) {
      files.push(
        path
          .relative(webDist, entryPath)
          .split(path.sep)
          .join(path.posix.sep)
      );
    }
  }

  return files;
}

function toModuleSpecifier(assetPath) {
  return `${moduleSpecifierPrefix}${normalizeDistAssetPath(assetPath)}`;
}

function resolveJsImportPath(importPath, fromAssetPath) {
  return path.posix
    .normalize(path.posix.join(path.posix.dirname(fromAssetPath), importPath))
    .replace(/^\.\//, "");
}

function rewriteJsImportSpecifiers(source, assetPath) {
  const toNativeSpecifier = (importPath) =>
    toModuleSpecifier(resolveJsImportPath(importPath, assetPath));

  return source
    .replace(
      /\bfrom\s*(["'`])(\.{1,2}\/[^"'`]+?\.js)\1/g,
      (_, quote, specifier) =>
        `from${quote}${toNativeSpecifier(specifier)}${quote}`
    )
    .replace(
      /\bimport\s*(["'`])(\.{1,2}\/[^"'`]+?\.js)\1/g,
      (_, quote, specifier) =>
        `import${quote}${toNativeSpecifier(specifier)}${quote}`
    )
    .replace(
      /\bimport\s*\(\s*(["'`])(\.{1,2}\/[^"'`]+?\.js)\1\s*\)/g,
      (_, quote, specifier) =>
        `import(${quote}${toNativeSpecifier(specifier)}${quote})`
    );
}

/** WebView의 가상 호스트로 요청할 수 없는 공개 파일을 빌드에서 읽어 모듈에 포함한다. */
function rewriteJsPublicAssets(source, publicAssetDataUrls) {
  let rewritten = source;
  for (const [assetUrl, dataUrl] of publicAssetDataUrls) {
    rewritten = rewritten.replaceAll(assetUrl, dataUrl);
  }
  return rewritten;
}

function rewriteJsSource(source, assetPath, publicAssetDataUrls) {
  return rewriteJsImportSpecifiers(
    rewriteJsPublicAssets(
      source.replace(/__vite__mapDeps\(\[[^\]]*\]\)/g, "[]"),
      publicAssetDataUrls
    ),
    assetPath
  );
}

async function buildNativeModuleScripts(entryScriptPaths) {
  const distFiles = await collectDistFiles(webDist);
  const jsAssetPaths = distFiles
    .filter((assetPath) => assetPath.endsWith(".js"))
    .sort();
  const publicAssetPaths = [
    "/gangwon-sigungu-boundary.json",
    "./service-region-boundary.json",
    "./masil-icon.png",
    "./walking-data/gangneung.json"
  ];
  const publicAssetDataUrls = await Promise.all(
    publicAssetPaths.map(async (assetUrl) => [assetUrl, await toDataUrl(assetUrl)])
  );
  const imports = {};

  for (const assetPath of jsAssetPaths) {
    const source = await readFile(toDistPath(assetPath), "utf8");
    const rewrittenSource = rewriteJsSource(
      source,
      assetPath,
      publicAssetDataUrls
    );

    imports[toModuleSpecifier(assetPath)] = `data:text/javascript;base64,${Buffer.from(
      rewrittenSource
    ).toString("base64")}`;
  }

  for (const entryScriptPath of entryScriptPaths) {
    const entrySpecifier = toModuleSpecifier(entryScriptPath);

    if (!imports[entrySpecifier]) {
      throw new Error(`Missing native entry module: ${entryScriptPath}`);
    }
  }

  const entryImports = entryScriptPaths
    .map(
      (entryScriptPath) =>
        `import ${JSON.stringify(toModuleSpecifier(entryScriptPath))};`
    )
    .join("\n");

  return {
    html: `<script type="importmap" data-routeone-native-modules>${JSON.stringify({
      imports
    })}</script>
    <script type="module" data-routeone-entry>
${entryImports}
    </script>`,
    moduleCount: jsAssetPaths.length
  };
}

let html = await readFile(path.join(webDist, "index.html"), "utf8");
const englishPackHash = html.match(/\/language-packs\/en-([a-f0-9]{64})\.mjs/)?.[1];

if (!englishPackHash) {
  throw new Error("English language pack metadata is missing from web dist.");
}

// 로컬 시뮬레이터 명령에서만 같은 빌드의 영어팩을 앱에 포함한다.
const localEnglishPackSource = process.argv.includes("--embed-local-language-pack")
  ? await readFile(path.join(webDist, "language-packs", `en-${englishPackHash}.mjs`), "utf8")
  : null;

if (localEnglishPackSource !== null && createHash("sha256").update(localEnglishPackSource).digest("hex") !== englishPackHash) {
  throw new Error("Local English language pack does not match the web bundle.");
}

const entryScriptPaths = getEntryModuleScripts(html);

if (entryScriptPaths.length === 0) {
  throw new Error("No Vite module entry script found in web dist.");
}

html = cleanupDocument(html);
html = await inlineStylesheets(html);

const nativeModuleScripts = await buildNativeModuleScripts(entryScriptPaths);
html = html.replace("</head>", `${nativeModuleScripts.html}\n  </head>`);

await mkdir(path.dirname(generatedFile), { recursive: true });
await writeFile(
  generatedFile,
  `/* This file is generated by scripts/sync-web-build.mjs. */\nexport const WEB_BUNDLE_BASE_URL = ${JSON.stringify(
    nativeWebviewBaseUrl
  )};\nexport const WEB_BUNDLE_PUBLIC_ORIGIN = ${JSON.stringify(
    readHttpOrigin(nativeWebviewBaseUrl)
  )};\nexport const WEB_BUNDLE_ENGLISH_PACK_HASH = ${JSON.stringify(englishPackHash)};\nexport const WEB_BUNDLE_LOCAL_ENGLISH_PACK_SOURCE: string | null = ${JSON.stringify(localEnglishPackSource)};\nexport const WEB_BUNDLE_HTML = ${JSON.stringify(
    html
  )};\n`
);

console.log(
  `Generated ${path.relative(nativeRoot, generatedFile)} with ${nativeModuleScripts.moduleCount} split modules`
);
