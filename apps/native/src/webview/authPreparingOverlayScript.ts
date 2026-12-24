/**
 * 용도:
 * 로그인 후 네이티브 세션을 준비하는 동안 현재 WebView 위에 로딩 안내를 표시한다.
 *
 * 동작 방식:
 * WebView에 실행할 스크립트를 만들어 산과 해 모양의 진행 아이콘을 추가하거나 제거한다.
 * 설치된 웹 번들이 이전 버전이어도 동작하도록 네이티브에서 DOM을 주입한다.
 */
import { WEB_VIEW_TEXT } from "@/constants/nativeWebView";

type AppLanguage = "ko" | "en";

const AUTH_PREPARING_OVERLAY_ID = "routeone-auth-preparing-overlay";
const AUTH_PREPARING_STYLE_ID = "routeone-auth-preparing-style";
// 이전 웹 번들에서도 같은 모양을 표시할 수 있도록 로그인 대기 아이콘은 외부 파일 없이 주입한다.
const AUTH_PREPARING_ICON = `<svg viewBox="7 17 96 89" fill="none" width="80" height="74" aria-hidden="true" focusable="false">
  <clipPath id="masil-auth-sky"><path d="M0 0H110V65H101L73 35Q69 31 65 35L38 65H0Z"/></clipPath>
  <circle clip-path="url(#masil-auth-sky)" cx="58" cy="37" r="15" fill="#ed853e"/>
  <path fill="currentColor" d="M14 64V45H24V64ZM29 64V32L39 28V64ZM44 64L67 39Q69 37 71 39L82 51L86 47L97 64Z"/>
  <g stroke="#69a187" stroke-linecap="round"><path d="M16.5 73.5H94.5" stroke-width="5"/><path d="M33 83H78" stroke-width="4"/></g>
  <g transform="translate(7 39)" class="masil-auth-dots" fill="currentColor">
    <circle cx="38" cy="60" r="2.3" />
    <circle cx="48" cy="60" r="2.3" />
    <circle cx="58" cy="60" r="2.3" />
  </g>
</svg>`;

export function createAuthSessionPreparingScript(
  isPreparing: boolean,
  language: AppLanguage
) {
  const text = WEB_VIEW_TEXT[language];
  const content = JSON.stringify({
    icon: AUTH_PREPARING_ICON,
    description: text.authPreparingDescription,
    overlayId: AUTH_PREPARING_OVERLAY_ID,
    styleId: AUTH_PREPARING_STYLE_ID,
    title: text.authPreparingTitle
  });

  return `
    (function () {
      var isPreparing = ${JSON.stringify(isPreparing)};
      var content = ${content};
      window.__ROUTEONE_NATIVE_AUTH_PREPARING__ = isPreparing;

      function removeOverlay() {
        var overlay = document.getElementById(content.overlayId);
        var style = document.getElementById(content.styleId);
        if (overlay) overlay.remove();
        if (style) style.remove();
      }

      function showOverlay() {
        if (!window.__ROUTEONE_NATIVE_AUTH_PREPARING__) return;
        if (!document.body) {
          document.addEventListener("DOMContentLoaded", showOverlay, { once: true });
          return;
        }
        if (document.getElementById(content.overlayId)) return;

        var isDark = window.matchMedia &&
          window.matchMedia("(prefers-color-scheme: dark)").matches;
        var style = document.createElement("style");
        style.id = content.styleId;
        style.textContent =
          ".masil-auth-dots circle{animation:masilAuthPulse 1.35s ease-in-out infinite both}" +
          ".masil-auth-dots circle:nth-child(2){animation-delay:150ms}" +
          ".masil-auth-dots circle:nth-child(3){animation-delay:300ms}" +
          "@keyframes masilAuthPulse{0%,60%,100%{opacity:.3;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}" +
          "@media(prefers-reduced-motion:reduce){.masil-auth-dots circle{animation:none}}";

        var overlay = document.createElement("div");
        overlay.id = content.overlayId;
        overlay.setAttribute("role", "status");
        overlay.setAttribute("aria-busy", "true");
        Object.assign(overlay.style, {
          alignItems: "center",
          background: "rgba(3, 15, 15, 0.46)",
          boxSizing: "border-box",
          display: "flex",
          inset: "0",
          justifyContent: "center",
          padding: "24px",
          pointerEvents: "auto",
          position: "fixed",
          zIndex: "2147483646"
        });

        var card = document.createElement("div");
        Object.assign(card.style, {
          alignItems: "center",
          background: isDark ? "#071f1d" : "#fffdf7",
          color: isDark ? "#a9d7bc" : "#215a45",
          borderRadius: "24px",
          boxShadow: "0 20px 55px rgba(0,0,0,.26)",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          maxWidth: "340px",
          padding: "26px 24px",
          textAlign: "center",
          width: "100%"
        });

        var icon = document.createElement("div");
        icon.innerHTML = content.icon;
        icon.setAttribute("aria-hidden", "true");
        Object.assign(icon.style, {
          height: "74px",
          lineHeight: "1",
          marginBottom: "16px",
          width: "80px"
        });

        var title = document.createElement("p");
        title.textContent = content.title;
        Object.assign(title.style, {
          color: isDark ? "#f0fdfa" : "#134e4a",
          fontSize: "17px",
          fontWeight: "800",
          lineHeight: "1.4",
          margin: "0"
        });

        var description = document.createElement("p");
        description.textContent = content.description;
        Object.assign(description.style, {
          color: isDark ? "#cbd5e1" : "#64748b",
          fontSize: "13px",
          fontWeight: "600",
          lineHeight: "1.5",
          margin: "7px 0 0"
        });

        card.appendChild(icon);
        card.appendChild(title);
        card.appendChild(description);
        overlay.appendChild(card);
        document.head.appendChild(style);
        document.body.appendChild(overlay);
      }

      if (isPreparing) showOverlay();
      else removeOverlay();
    })();
    true;
  `;
}
