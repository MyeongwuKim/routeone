const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function loadPasswordLoginModeModule() {
  const source = readFileSync(
    path.join(__dirname, "../src/auth/passwordLoginMode.ts"),
    "utf8"
  );
  const result = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });

  assert.equal(result.diagnostics.length, 0);

  const exports = {};
  vm.runInNewContext(result.outputText, { exports });
  return exports;
}

const { previousLoginScreen } = loadPasswordLoginModeModule();

test("아이디 로그인은 공통 화면에서 아이디와 비밀번호만 받는다", () => {
  const screen = readFileSync(
    path.join(__dirname, "../src/components/native-onboarding/NativeLoginStep.tsx"),
    "utf8"
  );
  assert.equal(screen.match(/<TextInput\b/g)?.length, 2);
  assert.match(screen, /value=\{accountId\}/);
  assert.match(screen, /value=\{password\}/);
  assert.match(screen, /onSubmitEditing=\{onPasswordLogin\}/);
  assert.match(screen, /\{text.idLogin\}/);
});

test("입력 화면에서 한 번 뒤로 가면 방식 선택으로 돌아가고 두 번째에 닫는다", () => {
  assert.equal(previousLoginScreen("password"), "providers");
  assert.equal(previousLoginScreen("providers"), null);
  assert.equal(previousLoginScreen(null), null);
});
