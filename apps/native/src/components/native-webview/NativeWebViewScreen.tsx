/** 웹 번들을 선택해 실행하고 WebView와 네이티브 브릿지를 연결하는 메인 화면. */
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View
} from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import {
  APP_ACTIVE_EVENT_SCRIPT,
  APP_LANGUAGE_STORAGE_KEY,
  AUTH_SESSION_EXPIRES_AT_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  REQUEST_WEB_BUNDLE_READY_SCRIPT,
  WEB_VIEW_TEXT
} from "@/constants/nativeWebView";
import { isFatalWebBundleInstallError } from "@/webBundle/webBundleErrors";
import { INITIAL_WEB_BUNDLE_PROGRESS } from "@/webBundle/webBundleProgress";
import {
  markResolvedWebBundleReady,
  resolveWebBundle,
  rollbackResolvedWebBundle,
  type ResolvedWebBundle
} from "@/webBundle/webBundleLoader";
import {
  createWebViewReadyRecoveryController,
  type WebViewReadyRecoveryController
} from "@/webBundle/webViewReadyRecovery";
import type { WebBundleProgress } from "@/webBundle/webBundleTypes";
import {
  handleNativeBridgeMessage,
  ROUTEONE_WEBVIEW_BRIDGE_SCRIPT
} from "@/webview/bridge";
import type { NativeAuthRole } from "@/auth/nativeAuthStorage";
import { isNativeTestFeatureEnabled } from "@/auth/testFeatureAccess";
import { WEB_BUNDLE_UPDATE_CONFIG } from "@/config/webBundleUpdateConfig";
import {
  getNativeLanguagePackBaseUrl,
  usesLocalEnglishLanguagePack,
  type NativeEnglishLanguagePack,
} from "@/language/nativeEnglishLanguagePack";
import { reportHandledNativeError } from "@/monitoring/sentry";
import {
  openNativeExternalUrl,
  shouldKeepUrlInWebView
} from "@/webview/bridge/externalLinkBridge";
import {
  reconcileStoredRouteArrivalNotifications,
  recordDeliveredRouteArrivalNotification
} from "@/webview/bridge/routeArrivalNotificationBridge";
import { createAuthSessionPreparingScript } from "@/webview/authPreparingOverlayScript";
import NativeDevBuildBadge from "./NativeDevBuildBadge";
import RouteOneLaunchScreen from "./RouteOneLaunchScreen";

type NativeWebViewScreenProps = {
  appLanguage: AppLanguage;
  /** 온보딩에서 검증한 팩을 WebView가 같은 버전일 때 재사용한다. */
  englishLanguagePack: NativeEnglishLanguagePack | null;
  isAuthSessionPreparing: boolean;
  nativeAuthExpiresAt: number | null;
  nativeAuthRole: NativeAuthRole | null;
  nativeAuthSessionId: string | null;
  nativeAuthToken: string | null;
  onAppLanguageChange: (language: AppLanguage) => Promise<void> | void;
  onLoginRequest: () => void;
  onAuthSessionChange: (session: {
    token: string | null;
    expiresAt: number | null;
    sessionId: string | null;
    reason: "logout" | "expired" | null;
  }) => void;
};

type AppLanguage = "ko" | "en";

type WebViewNavigationRequest = {
  url: string;
  isTopFrame?: boolean;
};

const WEB_BUNDLE_DISPLAY_PROGRESS_START = 0.32;

function createNotificationReceivedEventScript(
  notification: Notifications.Notification
) {
  const data = notification.request.content.data ?? {};
  const detail = {
    notificationId:
      typeof data.notificationId === "string"
        ? data.notificationId
        : null,
    type: typeof data.type === "string" ? data.type : null
  };

  return `
    window.dispatchEvent(
      new CustomEvent(
        "routeone:native-notification-received",
        { detail: ${JSON.stringify(detail)} }
      )
    );
    true;
  `;
}

function readProgressNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : fallback;
}

function readBundleProgress(
  progress: WebBundleProgress | null | undefined
): WebBundleProgress {
  if (!progress) {
    return INITIAL_WEB_BUNDLE_PROGRESS;
  }

  return {
    ...progress,
    progress: readProgressNumber(
      progress.progress,
      INITIAL_WEB_BUNDLE_PROGRESS.progress
    )
  };
}

function readDisplayBundleProgress(
  progress: WebBundleProgress | null | undefined,
  text: (typeof WEB_VIEW_TEXT)[AppLanguage]
): WebBundleProgress {
  const normalizedProgress = readBundleProgress(progress);
  if (normalizedProgress.stage === "language") {
    return {
      ...normalizedProgress,
      message: text.progressMessages.language,
    };
  }
  const displayProgress =
    WEB_BUNDLE_DISPLAY_PROGRESS_START +
    normalizedProgress.progress * (1 - WEB_BUNDLE_DISPLAY_PROGRESS_START);
  const loadingMessages: readonly string[] = [
    text.loadingRouteOne,
    text.reloadingRouteOne,
    text.waitingReadySignal
  ];

  if (
    normalizedProgress.stage === "loading" &&
    loadingMessages.includes(normalizedProgress.message)
  ) {
    return {
      ...normalizedProgress,
      progress: displayProgress
    };
  }

  return {
    ...normalizedProgress,
    progress: displayProgress,
    message:
      text.progressMessages[normalizedProgress.stage] ??
      normalizedProgress.message
  };
}

function getLoadErrorMessage(
  error: unknown,
  text: (typeof WEB_VIEW_TEXT)[AppLanguage]
) {
  if (isFatalWebBundleInstallError(error)) {
    return text.fatalInstallMessages[error.reason];
  }

  return error instanceof Error ? error.message : text.prepareFailed;
}

function readRuntimeErrorMessage(
  value: unknown,
  text: (typeof WEB_VIEW_TEXT)[AppLanguage]
) {
  if (!value || typeof value !== "object") {
    return text.loadErrorTitle;
  }

  const message = (value as { message?: unknown }).message;

  return typeof message === "string" && message.trim()
    ? message.trim()
    : text.loadErrorTitle;
}

function getNotificationWebPath(
  response: Notifications.NotificationResponse | null
) {
  if (
    !response ||
    response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER
  ) {
    return null;
  }

  const data = response.notification.request.content.data ?? {};
  const routeId = typeof data.routeId === "string" ? data.routeId : null;
  const dayId = typeof data.dayId === "string" ? data.dayId : null;
  const stopId = typeof data.stopId === "string" ? data.stopId : null;
  const type = typeof data.type === "string" ? data.type : null;

  if (type === "festival-summary") {
    const notificationId =
      typeof data.notificationId === "string" ? data.notificationId : null;
    const regionCode =
      typeof data.regionCode === "string" ? data.regionCode : null;
    const dateKey = typeof data.dateKey === "string" ? data.dateKey : null;

    if (notificationId) {
      return `/notifications?${new URLSearchParams({
        notificationId,
        source: "festival-notification"
      }).toString()}`;
    }

    if (!regionCode || !dateKey) {
      return null;
    }

    return `/home?${new URLSearchParams({
      festivalRegion: regionCode,
      festivalDate: dateKey,
      source: "festival-notification"
    }).toString()}`;
  }

  if (type === "route-review" && routeId && dayId) {
    return `/me/routes?${new URLSearchParams({
      routeId,
      dayId,
      source: "route-review"
    }).toString()}`;
  }

  if (type === "route-start" && routeId && dayId) {
    return `/my-route?${new URLSearchParams({
      routeId,
      dayId,
      source: "route-start"
    }).toString()}`;
  }

  if (type !== "route-arrival" || !routeId || !dayId) {
    return null;
  }

  const searchParams = new URLSearchParams({
    routeId,
    dayId,
    source: "route-arrival"
  });

  if (stopId) {
    searchParams.set("stopId", stopId);
  }

  return `/my-route?${searchParams.toString()}`;
}

function createWebViewNavigationScript(path: string) {
  return `
    (function () {
      var path = ${JSON.stringify(path)};
      var routerMode = window.RouteOneRuntimeConfig && window.RouteOneRuntimeConfig.routerMode;

      if (routerMode === "hash") {
        window.location.hash = path;
        return;
      }

      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    })();
    true;
  `;
}

function readHttpOrigin(urlValue: string) {
  try {
    const url = new URL(urlValue);

    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.origin;
    }
  } catch {
    return null;
  }

  return null;
}

function readWebBundleAllowedOrigins(bundle: ResolvedWebBundle | null) {
  if (!bundle) {
    return [];
  }

  const sourceUrl =
    "uri" in bundle.source ? bundle.source.uri : bundle.source.baseUrl;
  const origin = readHttpOrigin(sourceUrl);

  return origin ? [origin] : [];
}

export default function NativeWebViewScreen({
  appLanguage,
  englishLanguagePack,
  isAuthSessionPreparing,
  nativeAuthExpiresAt,
  nativeAuthRole,
  nativeAuthSessionId,
  nativeAuthToken,
  onAppLanguageChange,
  onAuthSessionChange,
  onLoginRequest
}: NativeWebViewScreenProps) {
  const text = WEB_VIEW_TEXT[appLanguage];
  const testAccountMode = isNativeTestFeatureEnabled(
    nativeAuthRole,
    WEB_BUNDLE_UPDATE_CONFIG.appVariant
  );
  const reviewerVerificationBypass =
    nativeAuthRole === "OWNER" || nativeAuthRole === "REVIEWER";
  const webViewRef = useRef<WebView>(null);
  const pendingNavigationPathRef = useRef<string | null>("/home");
  const fatalExitAlertShownRef = useRef(false);
  const rollbackInProgressRef = useRef(false);
  const readyBundleKeyRef = useRef<string | null>(null);
  const startupLanguagePendingRef = useRef(false);
  const readyRecoveryFailureRef = useRef<() => void>(() => undefined);
  const readyRecoveryRef = useRef<WebViewReadyRecoveryController | null>(null);
  const [resolvedBundle, setResolvedBundle] =
    useState<ResolvedWebBundle | null>(null);
  const resolvedBundleRef = useRef<ResolvedWebBundle | null>(resolvedBundle);
  resolvedBundleRef.current = resolvedBundle;
  const [webViewReloadVersion, setWebViewReloadVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bundleProgress, setBundleProgress] = useState<WebBundleProgress>(
    INITIAL_WEB_BUNDLE_PROGRESS
  );
  const textRef = useRef(text);
  textRef.current = text;

  if (!readyRecoveryRef.current) {
    readyRecoveryRef.current = createWebViewReadyRecoveryController({
      initialAppActive: AppState.currentState === "active",
      requestReadySignal: () => {
        webViewRef.current?.injectJavaScript(
          REQUEST_WEB_BUNDLE_READY_SCRIPT
        );
      },
      reloadWebView: ({ attempt, bundleKey, reason }) => {
        const currentBundle = resolvedBundleRef.current;

        if (!currentBundle || currentBundle.key !== bundleKey) {
          return;
        }

        if (reason === "ready-timeout") {
          reportHandledNativeError(
            new Error("WebView ready signal timed out; reloading"),
            {
              source: "webview-readiness",
              level: "warning",
              tags: {
                "routeone.bundle_kind": currentBundle.kind,
                "routeone.bundle_version":
                  currentBundle.version ?? "embedded",
                "routeone.recovery_attempt": attempt,
                "routeone.recovery_reason": reason
              }
            }
          );
        }

        readyBundleKeyRef.current = null;
        setLoadError(null);
        setIsLoading(true);
        setBundleProgress({
          stage: "loading",
          progress: 0.94,
          message: textRef.current.reloadingRouteOne
        });
        setWebViewReloadVersion((version) => version + 1);
      },
      onRecoveryFailed: ({ attempts, bundleKey }) => {
        const currentBundle = resolvedBundleRef.current;

        if (!currentBundle || currentBundle.key !== bundleKey) {
          return;
        }

        reportHandledNativeError(
          new Error("WebView ready signal unavailable after recovery"),
          {
            source: "webview-readiness",
            tags: {
              "routeone.bundle_kind": currentBundle.kind,
              "routeone.bundle_version":
                currentBundle.version ?? "embedded",
              "routeone.recovery_attempts": attempts
            }
          }
        );
        readyRecoveryFailureRef.current();
      }
    });
  }
  const allowedWebBundleOrigins = useMemo(
    () => readWebBundleAllowedOrigins(resolvedBundle),
    [resolvedBundle]
  );
  const injectedScript = useMemo(() => {
    const authScript = nativeAuthToken
      ? `window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ = ${JSON.stringify(
          nativeAuthSessionId
        )};
        try {
          window.localStorage.setItem(${JSON.stringify(
            AUTH_TOKEN_STORAGE_KEY
          )}, ${JSON.stringify(nativeAuthToken)});
          window.localStorage.setItem(${JSON.stringify(
            AUTH_SESSION_EXPIRES_AT_STORAGE_KEY
          )}, ${JSON.stringify(String(nativeAuthExpiresAt))});
        } catch (error) {}`
      : `window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ = "";
        try {
          window.localStorage.removeItem(${JSON.stringify(
            AUTH_TOKEN_STORAGE_KEY
          )});
          window.localStorage.removeItem(${JSON.stringify(
            AUTH_SESSION_EXPIRES_AT_STORAGE_KEY
          )});
        } catch (error) {}`;
    const languageScript = `
      try {
        window.localStorage.setItem(${JSON.stringify(
          APP_LANGUAGE_STORAGE_KEY
        )}, ${JSON.stringify(appLanguage)});
        if (window.document && window.document.documentElement) {
          window.document.documentElement.lang = ${JSON.stringify(appLanguage)};
        }
      } catch (error) {}
    `;
    const runtimeConfigScript = `
      window.RouteOneRuntimeConfig = Object.assign(
        {},
        window.RouteOneRuntimeConfig || {},
        {
          languagePackBaseUrl: ${JSON.stringify(getNativeLanguagePackBaseUrl())},
          languagePackLocalOnly: ${JSON.stringify(usesLocalEnglishLanguagePack)},
          englishLanguagePack: ${JSON.stringify(englishLanguagePack)},
          testAccountMode: ${JSON.stringify(testAccountMode)},
          reviewerVerificationBypass: ${JSON.stringify(
            reviewerVerificationBypass
          )}
        }
      );
    `;
    const authPreparingScript = createAuthSessionPreparingScript(
      isAuthSessionPreparing,
      appLanguage
    );

    return `${authScript}\n${authPreparingScript}\n${languageScript}\n${runtimeConfigScript}\n${ROUTEONE_WEBVIEW_BRIDGE_SCRIPT}`;
  }, [
    appLanguage,
    englishLanguagePack,
    isAuthSessionPreparing,
    nativeAuthExpiresAt,
    nativeAuthSessionId,
    nativeAuthToken,
    reviewerVerificationBypass,
    testAccountMode
  ]);

  useEffect(() => {
    if (!resolvedBundle) {
      return;
    }

    webViewRef.current?.injectJavaScript(
      createAuthSessionPreparingScript(isAuthSessionPreparing, appLanguage)
    );
  }, [appLanguage, isAuthSessionPreparing, resolvedBundle]);

  useEffect(() => {
    if (!resolvedBundle) {
      return;
    }

    webViewRef.current?.injectJavaScript(`
      (function () {
        window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ = ${JSON.stringify(
          nativeAuthSessionId ?? ""
        )};
        try {
          var token = ${JSON.stringify(nativeAuthToken)};
          var expiresAt = ${JSON.stringify(nativeAuthExpiresAt)};
          if (token) {
            window.localStorage.setItem(${JSON.stringify(
              AUTH_TOKEN_STORAGE_KEY
            )}, token);
            window.localStorage.setItem(${JSON.stringify(
              AUTH_SESSION_EXPIRES_AT_STORAGE_KEY
            )}, String(expiresAt));
          } else {
            window.localStorage.removeItem(${JSON.stringify(
              AUTH_TOKEN_STORAGE_KEY
            )});
            window.localStorage.removeItem(${JSON.stringify(
              AUTH_SESSION_EXPIRES_AT_STORAGE_KEY
            )});
          }
          window.dispatchEvent(new CustomEvent("routeone:auth-session-change"));
        } catch (error) {}
      })();
      true;
    `);
  }, [
    nativeAuthExpiresAt,
    nativeAuthSessionId,
    nativeAuthToken,
    resolvedBundle
  ]);

  const requestFatalAppExit = useCallback(
    (message: string) => {
      if (fatalExitAlertShownRef.current) {
        return;
      }

      fatalExitAlertShownRef.current = true;
      const currentText = textRef.current;
      Alert.alert(
        currentText.fatalAlertTitle,
        `${message}\n\n${currentText.fatalAlertDescription}`,
        [
          {
            text: currentText.fatalAlertConfirm,
            onPress: () => {
              BackHandler.exitApp();
            }
          }
        ],
        { cancelable: false }
      );
    },
    []
  );

  const flushPendingNavigationPath = useCallback(() => {
    if (AppState.currentState !== "active") {
      return;
    }

    const path = pendingNavigationPathRef.current;

    if (!path) {
      return;
    }

    pendingNavigationPathRef.current = null;
    webViewRef.current?.injectJavaScript(createWebViewNavigationScript(path));
  }, []);

  const completeWebBundleLoad = useCallback(
    (bundle: ResolvedWebBundle) => {
      startupLanguagePendingRef.current = false;
      readyRecoveryRef.current?.markReady(bundle.key);
      flushPendingNavigationPath();

      if (readyBundleKeyRef.current === bundle.key) {
        return;
      }

      readyBundleKeyRef.current = bundle.key;
      setBundleProgress({
        stage: "ready",
        progress: 1,
        message: text.ready
      });
      setLoadError(null);
      setIsLoading(false);
      void markResolvedWebBundleReady(bundle).catch((error) => {
        console.warn("[web-bundle] failed to confirm ready bundle", error);
        reportHandledNativeError(error, {
          source: "web-bundle-ready",
          level: "warning"
        });
      });
    },
    [flushPendingNavigationPath, text]
  );

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const currentBundle = resolvedBundleRef.current;

      try {
        const message = JSON.parse(event.nativeEvent.data) as {
          type?: unknown;
          progress?: unknown;
        };

        if (
          message.type === "routeone:startup-language-progress" &&
          currentBundle &&
          readyBundleKeyRef.current !== currentBundle.key
        ) {
          startupLanguagePendingRef.current = true;
          readyRecoveryRef.current?.stopWaiting(currentBundle.key);
          setBundleProgress({
            stage: "language",
            progress: readProgressNumber(message.progress, 0),
            message: text.progressMessages.language,
            indeterminate: message.progress === null,
          });
          return;
        }

        if (message.type === "routeone:startup-language-complete" && currentBundle) {
          startupLanguagePendingRef.current = false;
          if (readyBundleKeyRef.current !== currentBundle.key) {
            readyRecoveryRef.current?.waitForReady(currentBundle.key);
          }
          return;
        }

        if (message.type === "routeone:web-bundle-ready" && currentBundle) {
          completeWebBundleLoad(currentBundle);
        }

        if (message.type === "routeone:web-runtime-error") {
          if (currentBundle) {
            readyRecoveryRef.current?.stopWaiting(currentBundle.key);
          }
          setLoadError(readRuntimeErrorMessage(message, text));
          setIsLoading(false);
        }
      } catch {
        // Other bridge handlers perform their own message validation.
      }

      void handleNativeBridgeMessage(
        event,
        webViewRef,
        {
          webBundleVersion: currentBundle?.version ?? null,
          webBundleKind: currentBundle?.kind ?? "embedded"
        },
        {
          activeAuthSessionId: nativeAuthSessionId,
          locationTestModeEnabled: testAccountMode,
          onAppLanguageChange,
          onAuthSessionChange,
          onLoginRequest
        }
      ).catch((error) => {
        reportHandledNativeError(error, {
          source: "webview-bridge"
        });
      });
    },
    [
      completeWebBundleLoad,
      nativeAuthSessionId,
      onAppLanguageChange,
      onAuthSessionChange,
      onLoginRequest,
      testAccountMode,
      text
    ]
  );

  const handleWebViewProcessTerminated = useCallback(() => {
    const currentBundle = resolvedBundleRef.current;

    console.warn("[web-bundle] webview content process terminated; reloading");
    reportHandledNativeError(
      new Error("WebView content process terminated"),
      {
        source: "webview-process",
        level: "warning",
        tags: {
          "routeone.bundle_kind": currentBundle?.kind ?? "unknown",
          "routeone.bundle_version":
            currentBundle?.version ?? "embedded"
        }
      }
    );

    if (currentBundle) {
      readyRecoveryRef.current?.handleProcessTerminated(currentBundle.key);
    }
  }, []);

  const navigateWebViewToPath = useCallback(
    (path: string) => {
      pendingNavigationPathRef.current = path;
      const currentBundle = resolvedBundleRef.current;

      if (
        !isLoading &&
        currentBundle &&
        readyBundleKeyRef.current === currentBundle.key
      ) {
        flushPendingNavigationPath();
      }
    },
    [flushPendingNavigationPath, isLoading]
  );

  useEffect(() => {
    const currentBundle = resolvedBundleRef.current;

    if (
      isLoading ||
      !currentBundle ||
      readyBundleKeyRef.current !== currentBundle.key
    ) {
      return;
    }

    flushPendingNavigationPath();
  }, [flushPendingNavigationPath, isLoading]);

  useEffect(() => {
    let previousAppState = AppState.currentState;
    const subscription = AppState.addEventListener("change", (nextAppState) => {
      const isReturningToActive =
        nextAppState === "active" &&
        (previousAppState === "background" ||
          previousAppState === "inactive");

      previousAppState = nextAppState;
      readyRecoveryRef.current?.setAppActive(nextAppState === "active");

      if (isReturningToActive) {
        const currentBundle = resolvedBundleRef.current;

        void reconcileStoredRouteArrivalNotifications().catch(
          () => undefined
        );
        webViewRef.current?.injectJavaScript(APP_ACTIVE_EVENT_SCRIPT);

        if (currentBundle?.readySignalRequired) {
          readyBundleKeyRef.current = null;
          readyRecoveryRef.current?.waitForReady(currentBundle.key);
        } else {
          flushPendingNavigationPath();
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [flushPendingNavigationPath]);

  useEffect(() => {
    void reconcileStoredRouteArrivalNotifications().catch(() => undefined);
  }, []);

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(
      (notification) => {
        void recordDeliveredRouteArrivalNotification(notification)
          .catch(() => undefined)
          .finally(() => {
            webViewRef.current?.injectJavaScript(
              createNotificationReceivedEventScript(notification)
            );
          });
      }
    );

    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const handleNotificationResponse = (
      response: Notifications.NotificationResponse | null
    ) => {
      const webPath = getNotificationWebPath(response);
      const continueNotificationResponse = () => {
        if (response?.notification) {
          webViewRef.current?.injectJavaScript(
            createNotificationReceivedEventScript(response.notification)
          );
        }

        if (webPath) {
          navigateWebViewToPath(webPath);
        }
      };

      if (!response?.notification) {
        continueNotificationResponse();
        return;
      }

      void recordDeliveredRouteArrivalNotification(response.notification)
        .catch(() => undefined)
        .finally(continueNotificationResponse);
    };

    const subscription = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse
    );
    handleNotificationResponse(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();

    return () => {
      subscription.remove();
    };
  }, [navigateWebViewToPath]);

  const handleShouldStartLoadWithRequest = useCallback(
    (request: WebViewNavigationRequest) => {
      if (
        request.isTopFrame === false ||
        shouldKeepUrlInWebView(request.url, allowedWebBundleOrigins)
      ) {
        return true;
      }

      void openNativeExternalUrl(request.url, allowedWebBundleOrigins);
      return false;
    },
    [allowedWebBundleOrigins]
  );

  // 번들 선택은 화면 진입 시 시작하며, 언어 전환은 진행 중인 준비를 다시 실행하지 않는다.
  useEffect(() => {
    let cancelled = false;

    void resolveWebBundle((progress) => {
      if (!cancelled) {
        setBundleProgress(progress);
      }
    })
      .then((bundle) => {
        if (!cancelled) {
          if (resolvedBundleRef.current?.key !== bundle.key) {
            readyBundleKeyRef.current = null;
          }
          readyRecoveryRef.current?.prepareBundle(bundle.key);
          resolvedBundleRef.current = bundle;
          setBundleProgress({
            stage: "loading",
            progress: 0.93,
            message: textRef.current.loadingRouteOne
          });
          setResolvedBundle(bundle);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          reportHandledNativeError(error, {
            source: "web-bundle-resolve"
          });
          const errorMessage = getLoadErrorMessage(error, textRef.current);

          setLoadError(errorMessage);
          setIsLoading(false);

          if (isFatalWebBundleInstallError(error)) {
            requestFatalAppExit(errorMessage);
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestFatalAppExit]);

  const handleLoadError = useCallback(
    (description: string) => {
      if (resolvedBundle) {
        readyRecoveryRef.current?.stopWaiting(resolvedBundle.key);
      }

      if (
        !resolvedBundle ||
        resolvedBundle.kind !== "installed" ||
        rollbackInProgressRef.current
      ) {
        setLoadError(description);
        setIsLoading(false);
        return;
      }

      rollbackInProgressRef.current = true;
      setBundleProgress({
        stage: "rollback",
        progress: 0.92,
        message: text.restoringPrevious
      });
      void rollbackResolvedWebBundle(resolvedBundle)
        .then((fallbackBundle) => {
          readyBundleKeyRef.current = null;
          readyRecoveryRef.current?.prepareBundle(fallbackBundle.key);
          resolvedBundleRef.current = fallbackBundle;
          setLoadError(null);
          setIsLoading(true);
          setBundleProgress({
            stage: "loading",
            progress: 0.94,
            message: text.reloadingRouteOne
          });
          setResolvedBundle(fallbackBundle);
        })
        .catch((error) => {
          reportHandledNativeError(error, {
            source: "web-bundle-rollback"
          });
          setLoadError(
            error instanceof Error ? error.message : description
          );
          setIsLoading(false);
        })
        .finally(() => {
          rollbackInProgressRef.current = false;
        });
    },
    [resolvedBundle, text]
  );

  readyRecoveryFailureRef.current = () => {
    handleLoadError(text.webViewReadyTimeout);
  };

  const retryWebViewLoad = useCallback(() => {
    const currentBundle = resolvedBundleRef.current;

    if (!currentBundle) {
      return;
    }

    rollbackInProgressRef.current = false;
    readyRecoveryRef.current?.retryManually(currentBundle.key);
  }, []);

  useEffect(() => {
    const recovery = readyRecoveryRef.current;

    return () => {
      recovery?.dispose();
    };
  }, []);

  const displayBundleProgress = readDisplayBundleProgress(
    bundleProgress,
    text
  );

  return (
    <View style={styles.webViewContainer}>
      <StatusBar barStyle="dark-content" />
      {resolvedBundle ? (
        <WebView
          key={`${resolvedBundle.key}:${webViewReloadVersion}`}
          ref={webViewRef}
          source={resolvedBundle.source}
          allowingReadAccessToURL={resolvedBundle.allowingReadAccessToUrl}
          style={styles.webView}
          originWhitelist={["*"]}
          injectedJavaScriptBeforeContentLoaded={injectedScript}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          allowsLinkPreview={false}
          allowFileAccess
          allowUniversalAccessFromFileURLs
          mixedContentMode="always"
          setSupportMultipleWindows={false}
          bounces={false}
          overScrollMode="never"
          onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
          onLoadStart={() => {
            if (readyBundleKeyRef.current === resolvedBundle.key) {
              return;
            }

            startupLanguagePendingRef.current = false;
            setIsLoading(true);
            setLoadError(null);
            setBundleProgress({
              stage: "loading",
              progress: 0.95,
              message: text.loadingRouteOne
            });
          }}
          onLoadProgress={(event) => {
            const webViewProgress = readProgressNumber(
              event.nativeEvent?.progress,
              0
            );
            setBundleProgress((current) => {
              const currentProgress = readBundleProgress(current);

              if (currentProgress.stage === "ready" || currentProgress.stage === "language") {
                return currentProgress;
              }

              return {
                stage: "loading",
                progress: Math.max(
                  currentProgress.progress,
                  0.95 + webViewProgress * 0.03
                ),
                message: text.loadingRouteOne
              };
            });
          }}
          onLoadEnd={() => {
            if (readyBundleKeyRef.current === resolvedBundle.key) {
              return;
            }

            if (startupLanguagePendingRef.current) return;

            if (resolvedBundle.readySignalRequired) {
              setBundleProgress((current) => current.stage === "language" ? current : {
                stage: "loading",
                progress: 0.98,
                message: text.waitingReadySignal
              });
              readyRecoveryRef.current?.waitForReady(resolvedBundle.key);
              return;
            }

            completeWebBundleLoad(resolvedBundle);
          }}
          onError={(event) => {
            handleLoadError(event.nativeEvent.description);
          }}
          onContentProcessDidTerminate={handleWebViewProcessTerminated}
          onRenderProcessGone={handleWebViewProcessTerminated}
          onMessage={handleMessage}
        />
      ) : null}
      {isLoading || !resolvedBundle ? (
        <View style={styles.overlay}>
          <RouteOneLaunchScreen
            language={appLanguage}
            message={displayBundleProgress.message}
            progress={displayBundleProgress.downloadRatio ?? displayBundleProgress.progress}
            showProgress={["downloading", "language"].includes(displayBundleProgress.stage)}
            showMessage={["verifying", "extracting", "applying", "rollback"].includes(displayBundleProgress.stage)}
            indeterminate={displayBundleProgress.indeterminate}
          />
        </View>
      ) : null}
      {loadError ? (
        <View style={styles.errorPanel}>
          <Text style={styles.errorTitle}>{text.loadErrorTitle}</Text>
          <Text style={styles.errorMessage}>{loadError}</Text>
          {resolvedBundle ? (
            <Pressable
              accessibilityRole="button"
              onPress={retryWebViewLoad}
              style={({ pressed }) => [
                styles.retryButton,
                pressed && styles.retryButtonPressed
              ]}
            >
              <Text style={styles.retryButtonText}>{text.retry}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <NativeDevBuildBadge />
    </View>
  );
}

const styles = StyleSheet.create({
  webViewContainer: {
    flex: 1,
    backgroundColor: "#071718"
  },
  webView: {
    flex: 1,
    backgroundColor: "transparent"
  },
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "#0f766e"
  },
  errorPanel: {
    position: "absolute",
    left: 20,
    right: 20,
    top: 80,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#fecaca",
    backgroundColor: "#fff1f2",
    padding: 16
  },
  errorTitle: {
    color: "#9f1239",
    fontSize: 15,
    fontWeight: "800"
  },
  errorMessage: {
    marginTop: 6,
    color: "#be123c",
    fontSize: 12,
    lineHeight: 18
  },
  retryButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    justifyContent: "center",
    minHeight: 40,
    marginTop: 14,
    borderRadius: 10,
    backgroundColor: "#9f1239",
    paddingHorizontal: 18
  },
  retryButtonPressed: {
    opacity: 0.82
  },
  retryButtonText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800"
  }
});
