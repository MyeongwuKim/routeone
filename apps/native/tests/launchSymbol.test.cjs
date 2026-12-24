const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

test("버전 확인에서 WebView로 전환해도 심벌은 고정되고 이름만 제자리에서 나타난다", async () => {
  const source = readFileSync(path.join(__dirname, "../src/components/native-webview/LaunchSymbol.tsx"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  let now = 0, effect;
  const jsx = (type, props) => ({ type, props });
  const mocks = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    react: {
      useEffect: fn => { effect = fn; },
      useRef: current => ({ current }),
    },
    "react-native": {
      View: "View", Image: "Image", StyleSheet: { create: value => value },
      AccessibilityInfo: { isReduceMotionEnabled: async () => false },
      Easing: { linear: x => x },
      Animated: {
        Text: "Text",
        timing: () => ({ start() {} }),
        Value: class {
          constructor(value) { this.value = value; }
          setValue(value) { this.value = value; }
          stopAnimation() {}
        },
      },
    },
    "@/constants/nativeOnboarding": { NATIVE_BRAND: { name: { ko: "마실", en: "Masil" } } },
  };
  const exports = {};
  vm.runInNewContext(outputText, { exports, Date: { now: () => now }, require: id => mocks[id] ?? id });
  const render = language => exports.default({ language });
  const initial = render("ko");
  const cleanup = effect();
  await Promise.resolve();
  cleanup?.();
  now = 250;
  const middle = render("en");
  now = 1500;
  const end = render("ko");
  for (const view of [initial, middle, end]) {
    const [icon, name] = view.props.children;
    assert.equal(icon.type, "Image");
    assert.equal(icon.props.source, "../../../assets/splash-icon.png");
    assert.equal(icon.props.style.width, 240);
    assert.equal(icon.props.style.height, 240);
    assert.equal(view.props.style.top, "50%");
    assert.equal(view.props.style.marginTop, -120);
    assert.equal(view.props.style.transform, undefined);
    assert.equal(icon.props.style.transform, undefined);
    assert.equal(Object.assign({}, ...name.props.style).transform, undefined);
  }
  const opacity = tree => Object.assign({}, ...tree.props.children[1].props.style).opacity.value;
  assert.equal(opacity(initial), 0);
  assert.ok(opacity(middle) > 0 && opacity(middle) < 1);
  assert.equal(opacity(end), 1);
});
