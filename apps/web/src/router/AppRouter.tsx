/**
 * 용도:
 * 비로그인 사용자에게 공개할 탐색 화면과 로그인이 필요한 계정 화면을 구분해 연결한다.
 *
 * 동작 방식:
 * 홈 추천·지도·공유 루트는 바로 열고, 저장 내역·알림·내 정보는 로그인 안내 화면으로 보호한다.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  BrowserRouter,
  HashRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useMatch,
  useNavigate,
} from "react-router-dom";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import { LuHeart, LuChevronRight, LuMapPin, LuBell, LuCamera, LuImages, LuShieldCheck } from "react-icons/lu";
import NativeWebBundleReadySignal from "@/components/NativeWebBundleReadySignal";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import LoginRequiredCard from "@/components/auth/LoginRequiredCard";
import FeedbackSkeleton from "@/components/feedback/FeedbackSkeleton";
import NotificationSettingsSkeleton from "@/components/feedback/NotificationSettingsSkeleton";
import RouteListSkeleton from "@/components/feedback/RouteListSkeleton";
import RoutePageHeader from "@/components/layout/RoutePageHeader";
import TabHelpButton from "@/components/help/TabHelpButton";
import BlockedUsersPageSkeleton from "@/features/user-block/components/BlockedUsersSkeleton";
import NativeNotificationInboxSync from "@/features/notifications/NativeNotificationInboxSync";
import RouteArrivalNotificationCoordinator from "@/features/my-route/components/RouteArrivalNotificationCoordinator";
import RouteStartAttemptRecoveryCoordinator from "@/features/my-route/components/RouteStartAttemptRecoveryCoordinator";
import BottomTabLayout from "@/layouts/BottomTabLayout";
import {
  AUTH_SESSION_REFRESH_INTERVAL_MS,
  refreshAuthSessionIfNeeded,
} from "@/lib/authSession";
import { useAuthSession } from "@/hooks/useAuthSession";
import { getLoginNavigation } from "@/hooks/useLoginRequest";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { getLikedRoutesOrigin, LIKED_ROUTES_PATH, PROFILE_LIKED_ROUTES_PATH } from "@/features/shared-route/likedRoutesNavigation";
import { useHistoryBack } from "@/features/my-route/hooks/useHistoryBack";
import { useUiText } from "@/lib/uiText";
import { nativeBridge } from "@/native-bridge";
import { AUTH_SESSION_CHANGE_EVENT, getAuthToken } from "@/lib/authToken";
import { useAuthUserStore } from "@/stores/authUserStore";
import { clearRouteArrivalTransitions } from "@/features/my-route/services/routeArrivalTransitionLock";
import { clearRouteStartAttempts } from "@/features/my-route/services/routeStartAttemptJournal";
import MyInfoPage from "@/pages/MyInfoPage";

type PreloadableLazyComponent<T extends ComponentType<Record<string, never>>> =
  LazyExoticComponent<T> & {
    preload: () => Promise<{ default: T }>;
  };

function lazyWithPreload<T extends ComponentType<Record<string, never>>>(
  factory: () => Promise<{ default: T }>
) {
  let promise: Promise<{ default: T }> | null = null;
  const load = () => {
    promise ??= factory();
    return promise;
  };
  const Component = lazy(load) as PreloadableLazyComponent<T>;
  Component.preload = load;

  return Component;
}

const LoginPage = lazyWithPreload(() => import("@/pages/LoginPage"));
const HomePage = lazyWithPreload(() => import("@/pages/HomePage"));
const HomeRecommendationPage = lazy(() => import("@/pages/HomeRecommendationPage"));
const MyRoutePage = lazyWithPreload(() => import("@/pages/MyRoutePage"));
const SharedRoutePage = lazyWithPreload(async () => {
  const module = await import("@/pages/SharedRoutePage");

  return {
    default: function SharedRoutePageRoute() {
      return <module.default />;
    },
  };
});
const MyAccountPage = lazyWithPreload(() => import("@/pages/MyAccountPage"));
const LanguageSettingsPage = lazyWithPreload(
  () => import("@/pages/LanguageSettingsPage")
);
const ServiceAreaSettingsPage = lazyWithPreload(
  () => import("@/pages/ServiceAreaSettingsPage")
);
const AppInfoPage = lazyWithPreload(() => import("@/pages/AppInfoPage"));
const FeedbackPage = lazyWithPreload(() => import("@/pages/FeedbackPage"));
const PhotoReportManagementPage = lazyWithPreload(
  () => import("@/features/photo-report/pages/PhotoReportManagementPage")
);
const BlockedUsersPage = lazyWithPreload(
  () => import("@/features/user-block/pages/BlockedUsersPage")
);
const NotificationCenterPage = lazyWithPreload(
  () => import("@/pages/NotificationCenterPage")
);
const NotificationSettingsPage = lazyWithPreload(
  () => import("@/pages/NotificationSettingsPage")
);
const MyRouteHistoryPage = lazyWithPreload(
  () => import("@/features/my-route/pages/MyRouteHistoryPage")
);
const LikedSharedRoutePage = lazyWithPreload(
  () => import("@/features/shared-route/pages/LikedSharedRoutePage")
);

function RoutePageShell({ title, action, children }: {
  title: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex h-full min-h-0 flex-col gap-4 pb-4 text-slate-900 dark:text-slate-100">
      <RoutePageHeader title={title} action={action} />
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

function RouteHistoryLazyFallback() {
  const text = useUiText();

  const { backLabel, handleBack } = useHistoryBack();
  return (
    <section
      aria-busy="true"
      className="space-y-4 pb-4 text-slate-900 dark:text-slate-100"
    >
      <SettingsPageHeader
        title={text.routeHistory.title}
        back={{ label: backLabel, onClick: handleBack }}
      />
      <RouteListSkeleton variant="history" />
    </section>
  );
}

/** 로그인 안내와 목록 로딩 중에도 같은 복귀 버튼을 제공한다. */
function LikedRoutesLayout() {
  const text = useUiText();
  const navigate = useNavigate();
  const { search, state } = useLocation();
  const origin = getLikedRoutesOrigin(search);

  function handleBack() {
    if (state?.likedFrom === origin) navigate(-1);
    else navigate(origin, { replace: true });
  }

  return (
    <section className="flex h-full min-h-0 flex-col gap-3">
      <SettingsPageHeader
        title={text.sharedRoute.likedTitle}
        back={{
          label: origin === "/me" ? text.common.backToMyInfo : text.sharedRoute.likedBackAria,
          onClick: handleBack,
        }}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>
    </section>
  );
}

function LoginRouteFallback() {
  const text = useUiText();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper dark:bg-[#071718] px-5 py-8 text-slate-900">
      <section role="status" className="w-full max-w-md">
        <AppLoadingCard
          title={text.routeShell.loginLoadingTitle}
          description={text.routeShell.loginLoadingDescription}
          animation="running"
          compact
        />
      </section>
    </main>
  );
}

function HomeRouteFallback({ isMap = false }: { isMap?: boolean }) {
  const text = useUiText();

  return (
    <div className="flex h-full items-center justify-center bg-paper px-5 text-slate-900 dark:bg-[#071718] dark:text-slate-100">
      <div role="status" className="w-full max-w-sm">
        <AppLoadingCard
          title={isMap ? text.routeShell.homeLoadingTitle : text.routeShell.defaultLoadingTitle}
          description={isMap ? text.routeShell.homeLoadingDescription : undefined}
          animation={isMap ? "map-rendering" : "generic"}
          layout={isMap ? "stacked" : "inline"}
          compact
        />
      </div>
    </div>
  );
}

function SharedRouteFilterBarSkeleton() {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="h-10 w-40 shrink-0 animate-pulse rounded-full bg-white shadow-sm ring-1 ring-brand-100 dark:bg-[#071f1d] dark:ring-brand-400/25" />
        <div className="h-10 min-w-0 flex-1 animate-pulse rounded-full bg-brand-50 ring-1 ring-brand-100 dark:bg-brand-400/15 dark:ring-brand-400/25" />
      </div>
    </div>
  );
}

function SharedRouteListLazySkeleton() {
  return (
    <div className="scrollbar-hide -mb-4 min-h-0 flex-1 space-y-3 overflow-y-auto px-px pb-4 pt-1">
      <RouteListSkeleton variant="shared" className="pt-0" />
    </div>
  );
}

function SharedRouteLazyFallback() {
  return (
    <section className="flex h-full min-h-0 flex-col gap-3">
      <SharedRouteFilterBarSkeleton />
      <SharedRouteListLazySkeleton />
    </section>
  );
}

function AccountLazyFallback() {
  const text = useUiText();

  return (
    <section className="space-y-4 pb-8 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader title={text.routeShell.accountTitle} />

      <div className="rounded-3xl border border-brand-100 bg-white p-5 shadow-sm dark:border-brand-400/25 dark:bg-[#071f1d]">
        <div className="flex items-center gap-4">
          <div className="size-20 shrink-0 animate-pulse rounded-full bg-brand-100 dark:bg-brand-400/15" />
          <div className="min-w-0 flex-1">
            <div className="h-5 w-32 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="mt-2 h-3 w-44 max-w-full animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
            <div className="mt-3 h-6 w-20 animate-pulse rounded-full bg-brand-100 dark:bg-brand-400/15" />
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-sm dark:border-brand-400/25 dark:bg-[#071f1d]">
        <div className="border-b border-brand-50 px-4 py-3 dark:border-brand-400/15">
          <div className="h-3 w-20 animate-pulse rounded-full bg-brand-100 dark:bg-brand-400/15" />
        </div>
        {["identifier", "provider", "joined-at"].map((rowKey, index) => (
          <div key={rowKey}>
            <div className="flex items-center gap-3 px-4 py-3.5">
              <div className="size-9 shrink-0 animate-pulse rounded-xl bg-brand-50 dark:bg-brand-400/10" />
              <div className="min-w-0 flex-1">
                <div className="h-3 w-16 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
                <div className="mt-2 h-4 w-36 max-w-full animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
              </div>
            </div>
            {index < 2 ? (
              <div className="border-b border-brand-50 dark:border-brand-400/15" />
            ) : null}
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-sm dark:border-brand-400/25 dark:bg-[#071f1d]">
        <div className="border-b border-brand-50 px-4 py-3 dark:border-brand-400/15">
          <div className="h-3 w-20 animate-pulse rounded-full bg-brand-100 dark:bg-brand-400/15" />
        </div>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <div className="size-10 shrink-0 animate-pulse rounded-2xl bg-brand-50 dark:bg-brand-400/10" />
          <div className="min-w-0 flex-1">
            <div className="h-4 w-20 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="mt-2 h-3 w-40 max-w-full animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      </div>
    </section>
  );
}

function LanguageLazyFallback() {
  const text = useUiText();
  const { pathname, search } = useLocation();

  return (
    <section aria-busy="true" className="space-y-6 pb-6 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader
        title={text.routeShell.languageTitle}
        back={pathname === "/me/language"
          ? { to: "/me", label: text.common.backToMyInfo }
          : { to: `/home${search}`, label: text.common.backToHome }}
      />

      <div aria-hidden="true" className="divide-y divide-brand-700/10 dark:divide-white/10">
        {["ko", "en"].map((languageKey) => (
          <div key={languageKey} className="flex min-h-16 items-center justify-between">
            <div className="skeleton-shimmer h-4 w-28 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="skeleton-shimmer size-6 rounded-full bg-brand-100 dark:bg-brand-400/15" />
          </div>
        ))}
      </div>

      <div className="space-y-2 px-1">
        <div className="h-3 w-full animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
        <div className="h-3 w-2/3 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
      </div>
    </section>
  );
}

function AppInfoLazyFallback() {
  const text = useUiText();
  const isNativeRuntime = nativeBridge.runtime.isAvailable();
  const rows = [
    {
      key: "platform",
      label: text.appInfo.runtimeEnvironment,
      valueWidth: "w-20",
    },
    {
      key: "app-version",
      label: text.appInfo.appVersion,
      valueWidth: "w-24",
    },
    {
      key: "os-version",
      label: text.appInfo.osVersion,
      valueWidth: "w-28",
    },
    {
      key: "web-bundle-version",
      label: text.appInfo.webBundleVersion,
      valueWidth: "w-24",
    },
  ];
  const permissionRows = [
    {
      key: "location",
      icon: <LuMapPin aria-hidden="true" />,
      label: text.appInfo.locationPermission,
    },
    {
      key: "notification",
      icon: <LuBell aria-hidden="true" />,
      label: text.appInfo.notificationPermission,
    },
    {
      key: "camera",
      icon: <LuCamera aria-hidden="true" />,
      label: text.appInfo.cameraPermission,
    },
    {
      key: "photo-library",
      icon: <LuImages aria-hidden="true" />,
      label: text.appInfo.photoLibraryPermission,
    },
  ];

  return (
    <section
      aria-busy="true"
      className="space-y-6 pb-6 text-slate-900 dark:text-slate-100"
    >
      <SettingsPageHeader
        title={text.routeShell.appInfoTitle}
      />

      <section>
        <h2 className="mb-1 text-lg font-semibold">{text.appInfo.infoSection}</h2>
        {rows.map((row, index) => (
          <div key={row.key}>
            <div className="flex items-center justify-between gap-4 py-3">
              <span className="text-base font-medium">
                {row.label}
              </span>
              <div
                className={`skeleton-shimmer h-4 ${row.valueWidth} shrink-0 rounded-full bg-slate-200 dark:bg-slate-700`}
              />
            </div>
            {index < rows.length - 1 ? (
              <div className="border-b border-brand-700/10 dark:border-white/10" />
            ) : null}
          </div>
        ))}
      </section>

      {isNativeRuntime ? (
        <section>
          <h2 className="mb-1 text-lg font-semibold">{text.appInfo.permissionsSection}</h2>
          {permissionRows.map((row, index) => (
            <div key={row.key}>
              <div className="flex w-full items-center gap-3 py-3 text-left">
                <span className="shrink-0 text-xl text-brand-700 dark:text-brand-200">
                  {row.icon}
                </span>
                <span className="min-w-0 flex-1 text-base font-medium">
                  {row.label}
                </span>
                <span className="skeleton-shimmer h-3 w-12 shrink-0 rounded-full bg-slate-200 dark:bg-slate-700" />
                <LuChevronRight aria-hidden="true" className="shrink-0 text-lg text-slate-400" />
              </div>
              {index < permissionRows.length - 1 ? (
                <div className="border-b border-brand-700/10 dark:border-white/10" />
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      <section>
        <h2 className="mb-1 text-lg font-semibold">{text.appInfo.legalSection}</h2>
        <div className="flex w-full items-center gap-3 py-3 text-left">
          <span className="shrink-0 text-xl text-brand-700 dark:text-brand-200">
            <LuShieldCheck aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 text-base font-medium">
            {text.appInfo.privacyPolicy}
          </span>
          <LuChevronRight aria-hidden="true" className="shrink-0 text-lg text-slate-400" />
        </div>
      </section>
    </section>
  );
}

type PreloadableRoute = {
  preload: () => Promise<unknown>;
};

function preloadRoutes(pages: readonly PreloadableRoute[]) {
  pages.forEach((page) => {
    void page.preload();
  });
}

function preloadSecondaryRoutes() {
  preloadRoutes([
    MyRoutePage,
    SharedRoutePage,
    MyRouteHistoryPage,
    LikedSharedRoutePage,
    MyAccountPage,
    LanguageSettingsPage,
    ServiceAreaSettingsPage,
    AppInfoPage,
    NotificationCenterPage,
    NotificationSettingsPage,
    BlockedUsersPage,
  ]);
}

function useRoutePreload() {
  const { isAuthenticated } = useAuthSession();

  useEffect(() => {
    if (!isAuthenticated) {
      void LoginPage.preload();
      void SharedRoutePage.preload();
      return;
    }

    if (typeof window.requestIdleCallback === "function") {
      const idleCallbackId = window.requestIdleCallback(
        preloadSecondaryRoutes,
        {
          timeout: 1800,
        }
      );

      return () => {
        window.cancelIdleCallback(idleCallbackId);
      };
    }

    const timeoutId = globalThis.setTimeout(preloadSecondaryRoutes, 900);

    return () => {
      globalThis.clearTimeout(timeoutId);
    };
  }, [isAuthenticated]);
}

function withRouteSuspense(children: ReactNode, fallback: ReactNode = null) {
  return <Suspense fallback={fallback}>{children}</Suspense>;
}

function AuthSessionTracker() {
  const location = useLocation();
  const { isAuthenticated } = useAuthSession();
  const queryClient = useQueryClient();

  useEffect(() => {
    let wasAuthenticated = Boolean(getAuthToken());
    const handleSessionChange = () => {
      const hasToken = Boolean(getAuthToken());
      // 로그인 화면 전환 전에 사용자·조회 캐시·진행 journal을 비우고 일정 초안은 유지한다.
      if (wasAuthenticated && !hasToken) {
        clearRouteArrivalTransitions();
        clearRouteStartAttempts();
        useAuthUserStore.getState().clearUser();
        void queryClient.cancelQueries();
        queryClient.clear();
      }
      wasAuthenticated = hasToken;
    };
    window.addEventListener(AUTH_SESSION_CHANGE_EVENT, handleSessionChange);
    window.addEventListener("storage", handleSessionChange);
    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGE_EVENT, handleSessionChange);
      window.removeEventListener("storage", handleSessionChange);
    };
  }, [queryClient]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let isActive = true;
    const refreshSession = async () => {
      const result = await refreshAuthSessionIfNeeded();

      if (isActive && result === "expired") return;
    };
    const handleNativeAppActive = () => {
      void refreshSession();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshSession();
      }
    };

    void refreshSession();
    const intervalId = window.setInterval(
      () => void refreshSession(),
      AUTH_SESSION_REFRESH_INTERVAL_MS
    );
    const unsubscribeAppActive = nativeBridge.events.subscribeAppActive(
      handleNativeAppActive
    );
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isActive = false;
      window.clearInterval(intervalId);
      unsubscribeAppActive();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isAuthenticated, location.pathname]);

  return null;
}

function RequireAuth() {
  const { isAuthenticated } = useAuthSession();

  if (!isAuthenticated) {
    return <LoginRequiredCard />;
  }

  return <Outlet />;
}

function LoginRoute() {
  const { isAuthenticated } = useAuthSession();
  const location = useLocation();

  if (isAuthenticated) {
    return <Navigate to={getLoginNavigation(location.state).returnTo} replace />;
  }

  return withRouteSuspense(<LoginPage />, <LoginRouteFallback />);
}

/** 일정 저장에서 로그인으로 이동하는 동안 현재 경로를 배경에 유지해 편집 상태를 보존한다. */
function AppRoutes() {
  const location = useLocation();
  const text = useUiText();
  const isRoot = Boolean(useMatch("/"));
  const isRecommendationHome = Boolean(useMatch("/home"));
  const [hasRenderedHome, setHasRenderedHome] = useState(false);
  const markHomeReady = useCallback(() => setHasRenderedHome(true), []);
  // 루트 이동과 홈 모듈 로딩이 끝나고 본문이 반영될 때까지 네이티브 시작 화면을 유지한다.
  const isWaitingForHome = (isRoot || isRecommendationHome) && !hasRenderedHome;
  const backgroundLocation = location.pathname === "/login"
    ? getLoginNavigation(location.state).backgroundLocation
    : undefined;

  const routeTree = (
    <div inert={Boolean(backgroundLocation)} className="contents">
      <Routes location={backgroundLocation ?? location}>
        <Route path="/login" element={<LoginRoute />} />
        <Route element={<BottomTabLayout />}>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route
            path="/home"
            element={withRouteSuspense(
              <HomeRecommendationPage onReady={markHomeReady} />,
              <HomeRouteFallback />
            )}
          />
          <Route
            path="/home/map"
            element={withRouteSuspense(<HomePage />, <HomeRouteFallback isMap />)}
          />
          <Route
            path="/home/walking"
            element={<Navigate to="/home/map" replace />}
          />
          <Route
            path="/shared-route"
            element={
              <RoutePageShell
                title={text.routeShell.sharedRouteTitle}
                action={
                  <div className="flex items-center gap-1">
                    <Link to={LIKED_ROUTES_PATH} state={{ likedFrom: "/shared-route" }} aria-label={text.sharedRoute.likedTitle}
                      className="inline-flex size-11 items-center justify-center text-[22px] text-brand-800 dark:text-brand-100">
                      <LuHeart aria-hidden="true" />
                    </Link>
                    <TabHelpButton topic="sharedRoute" />
                  </div>
                }
              >
                {withRouteSuspense(
                  <SharedRoutePage />,
                  <SharedRouteLazyFallback />
                )}
              </RoutePageShell>
            }
          />
          <Route
            path="/home/language"
            element={withRouteSuspense(
              <LanguageSettingsPage />,
              <LanguageLazyFallback />
            )}
          />
          <Route
            path="/me/language"
            element={withRouteSuspense(
              <LanguageSettingsPage />,
              <LanguageLazyFallback />
            )}
          />
          <Route path="/me/liked-routes" element={<Navigate to={PROFILE_LIKED_ROUTES_PATH} replace />} />
          <Route path={LIKED_ROUTES_PATH} element={<LikedRoutesLayout />}>
            <Route element={<RequireAuth />}>
              <Route index element={withRouteSuspense(<LikedSharedRoutePage />, <SharedRouteLazyFallback />)} />
            </Route>
          </Route>
          <Route element={<RequireAuth />}>
            <Route
              path="/my-route"
              element={
                <RoutePageShell
                  title={text.routeShell.myRouteTitle}
                  action={<TabHelpButton topic="myRoute" />}
                >
                  {withRouteSuspense(
                    <MyRoutePage />,
                    <RouteListSkeleton variant="my-route" />
                  )}
                </RoutePageShell>
              }
            />
            <Route
              path="/notifications"
              element={withRouteSuspense(<NotificationCenterPage />)}
            />
            <Route path="/me" element={<MyInfoPage />} />
            <Route
              path="/me/routes"
              element={withRouteSuspense(
                <MyRouteHistoryPage />,
                <RouteHistoryLazyFallback />
              )}
            />
            <Route
              path="/me/account"
              element={withRouteSuspense(
                <MyAccountPage />,
                <AccountLazyFallback />
              )}
            />
            <Route
              path="/me/service-area"
              element={withRouteSuspense(<ServiceAreaSettingsPage />)}
            />
            <Route
              path="/me/notifications"
              element={withRouteSuspense(
                <NotificationSettingsPage />,
                <NotificationSettingsSkeleton />
              )}
            />
            <Route
              path="/me/app-info"
              element={withRouteSuspense(
                <AppInfoPage />,
                <AppInfoLazyFallback />
              )}
            />
            <Route
              path="/me/feedback"
              element={withRouteSuspense(
                <FeedbackPage />,
                <FeedbackSkeleton />
              )}
            />
            <Route
              path="/me/photo-reports"
              element={withRouteSuspense(<PhotoReportManagementPage />)}
            />
            <Route
              path="/me/blocked-users"
              element={withRouteSuspense(
                <BlockedUsersPage />,
                <BlockedUsersPageSkeleton />
              )}
            />
          </Route>
        </Route>
      </Routes>
    </div>
  );

  return (
    <>
      {routeTree}
      {backgroundLocation ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={text.auth.login}
          className={`fixed inset-0 ${UI_LAYER_CLASS.loginOverlay} overflow-y-auto`}
        >
          <LoginRoute />
        </div>
      ) : null}
      {!isWaitingForHome ? <NativeWebBundleReadySignal /> : null}
    </>
  );
}

function AppRouter() {
  useRoutePreload();
  const Router =
    window.RouteOneRuntimeConfig?.routerMode === "hash"
      ? HashRouter
      : BrowserRouter;

  return (
    <Router>
      <AuthSessionTracker />
      <NativeNotificationInboxSync />
      <RouteStartAttemptRecoveryCoordinator />
      <RouteArrivalNotificationCoordinator />
      <AppRoutes />
    </Router>
  );
}

export default AppRouter;
