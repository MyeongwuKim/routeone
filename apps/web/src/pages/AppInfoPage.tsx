/**
 * 진입 경로: 내 정보 → 버전 및 권한
 *
 * 네이티브 브리지에서 받은 실행 환경, 앱·OS·웹 번들 버전과 위치·알림·카메라·사진 권한 상태를 표시한다.
 * 네이티브 정보가 준비되지 않았거나 조회에 실패한 상태를 구분해 안내하고 개인정보 처리방침은 외부 브리지 또는 웹 링크로 연다.
 */
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import type { MouseEvent, ReactNode } from "react";
import {
  LuChevronRight,
  LuInfo,
  LuMapPin,
  LuBell,
  LuCamera,
  LuImages,
  LuShieldCheck,
  LuMonitorDown,
} from "react-icons/lu";
import {
  nativeBridge,
  useNativeAppInfo,
  type NativeAppInfo,
  type NativePermissionStatus,
} from "@/native-bridge";
import { getNativeBridgeApi } from "@/native-bridge/runtime";
import { useUiText, type UiText } from "@/lib/uiText";

const PERMISSION_ROW_CLASS_NAME =
  "flex w-full items-center gap-3 py-3 text-left";
const PRIVACY_POLICY_URL =
  "https://quilled-penalty-91a.notion.site/RouteOne-RouteOne-Privacy-Policy-3d8bc37db9d68028bf05e6c82afdfad8?pvs=74";

function formatPlatform(
  platform: NativeAppInfo["platform"],
  text: UiText["appInfo"]
) {
  if (platform === "ios") {
    return "iOS";
  }

  if (platform === "android") {
    return "Android";
  }

  if (platform === "web") {
    return "Web";
  }

  if (platform === "native") {
    return text.nativeApp;
  }

  return platform;
}

function formatWebBundleVersion(
  info: NativeAppInfo | null,
  text: UiText["appInfo"]
) {
  if (!info) {
    return null;
  }

  if (info.webBundleVersion) {
    return info.webBundleVersion;
  }

  return info.webBundleKind === "embedded" ? text.embeddedBundle : null;
}

function AppInfoRow({
  label,
  value,
  fallback = "-",
}: {
  label: string;
  value?: string | null;
  fallback?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-base font-medium">{label}</span>
      <span className="min-w-0 max-w-[55%] break-all text-right text-[13px] leading-5 text-slate-600 dark:text-slate-300">
        {value || fallback}
      </span>
    </div>
  );
}

function AppInfoRowSkeleton({
  label,
  valueWidth = "w-28",
}: {
  label: string;
  valueWidth?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-base font-medium">
        {label}
      </span>
      <span
        className={`skeleton-shimmer h-4 ${valueWidth} shrink-0 rounded-full bg-slate-200 dark:bg-slate-700`}
      />
    </div>
  );
}

function AppPermissionRowContent({
  icon,
  label,
  trailing,
}: {
  icon: ReactNode;
  label: string;
  trailing: ReactNode;
}) {
  return (
    <>
      <span className="shrink-0 text-xl text-brand-700 dark:text-brand-200">
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-base font-medium">
        {label}
      </span>
      {trailing}
      <LuChevronRight aria-hidden="true" className="shrink-0 text-lg text-slate-400" />
    </>
  );
}

function formatPermissionStatus(
  status: NativePermissionStatus | null | undefined,
  text: UiText["appInfo"]
) {
  return status
    ? text.permissionStatuses[status]
    : text.permissionStatuses.unavailable;
}

function AppPermissionRow({
  icon,
  isLoading,
  label,
  permissionCheckingAria,
  status,
  text,
}: {
  icon: ReactNode;
  isLoading: boolean;
  label: string;
  permissionCheckingAria: string;
  status?: NativePermissionStatus | null;
  text: UiText["appInfo"];
}) {
  const isPending =
    isLoading && (status === null || status === undefined);
  const statusLabel = formatPermissionStatus(status, text);
  const isGranted = status === "granted";

  return (
    <button
      type="button"
      onClick={nativeBridge.permissions.openSettings}
      className={`${PERMISSION_ROW_CLASS_NAME} transition hover:bg-brand-50/70 active:bg-brand-50 dark:hover:bg-brand-400/10 dark:active:bg-brand-400/15`}
    >
      <AppPermissionRowContent
        icon={icon}
        label={label}
        trailing={
          isPending ? (
            <span
              role="status"
              aria-label={permissionCheckingAria}
              className="skeleton-shimmer h-3 w-12 shrink-0 rounded-full bg-slate-200 dark:bg-slate-700"
            />
          ) : (
            <span
              className={`text-[13px] font-medium ${
                isGranted ? "text-brand-700 dark:text-brand-200" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {statusLabel}
            </span>
          )
        }
      />
    </button>
  );
}

function AppInfoNotice({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="text-slate-900 dark:text-slate-100" role="status">
      <div className="flex gap-3">
        <span className="shrink-0 text-xl text-brand-700 dark:text-brand-200">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-base font-medium">{title}</p>
          <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-300">
            {description}
          </p>
        </div>
      </div>
    </div>
  );
}

function AppInfoPage() {
  const text = useUiText();
  const {
    appInfoState,
    isNativeBridgePending,
    isNativeRuntime,
    isPermissionLookupPending,
  } = useNativeAppInfo();

  const appInfo = appInfoState.info;
  const appInfoText = text.appInfo;
  const appInfoRowSkeletons = [
    { label: appInfoText.runtimeEnvironment, valueWidth: "w-20" },
    { label: appInfoText.appVersion, valueWidth: "w-24" },
    { label: appInfoText.osVersion, valueWidth: "w-28" },
    { label: appInfoText.webBundleVersion, valueWidth: "w-24" },
  ] as const;
  const handleOpenPrivacyPolicy = (
    event: MouseEvent<HTMLAnchorElement>
  ) => {
    if (getNativeBridgeApi()?.openExternalUrl?.(PRIVACY_POLICY_URL)) {
      event.preventDefault();
    }
  };

  return (
    <section className="space-y-6 pb-6 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader title={text.routeShell.appInfoTitle} />

      {isNativeBridgePending ? (
        <AppInfoNotice
          icon={<LuMonitorDown aria-hidden="true" />}
          title={appInfoText.bridgePendingTitle}
          description={appInfoText.bridgePendingDescription}
        />
      ) : null}

      {appInfoState.status === "error" ? (
        <AppInfoNotice
          icon={<LuInfo aria-hidden="true" />}
          title={appInfoText.loadErrorTitle}
          description={appInfoText.loadErrorDescription}
        />
      ) : null}

      <section>
        <h2 className="mb-1 text-lg font-semibold">{appInfoText.infoSection}</h2>

        {appInfoState.status === "loading" ? (
          appInfoRowSkeletons.map((row, index) => (
            <div key={row.label}>
              {index > 0 ? <div className="border-b border-brand-700/10 dark:border-white/10" /> : null}
              <AppInfoRowSkeleton
                label={row.label}
                valueWidth={row.valueWidth}
              />
            </div>
          ))
        ) : (
          <>
            <AppInfoRow
              label={appInfoText.runtimeEnvironment}
              value={
                appInfo
                  ? formatPlatform(appInfo.platform, appInfoText)
                  : appInfoText.checking
              }
            />
            <div className="border-b border-brand-700/10 dark:border-white/10" />
            <AppInfoRow
              label={appInfoText.appVersion}
              value={appInfo?.appVersion}
              fallback={
                isNativeRuntime ? appInfoText.nativeIntegrationPending : "-"
              }
            />
            <div className="border-b border-brand-700/10 dark:border-white/10" />
            <AppInfoRow
              label={appInfoText.osVersion}
              value={appInfo?.osVersion}
            />
            <div className="border-b border-brand-700/10 dark:border-white/10" />
            <AppInfoRow
              label={appInfoText.webBundleVersion}
              value={formatWebBundleVersion(appInfo, appInfoText)}
            />
          </>
        )}
      </section>

      {isNativeRuntime ? (
        <section>
          <h2 className="mb-1 text-lg font-semibold">{appInfoText.permissionsSection}</h2>

          <AppPermissionRow
            icon={<LuMapPin aria-hidden="true" />}
            isLoading={isPermissionLookupPending}
            label={appInfoText.locationPermission}
            permissionCheckingAria={appInfoText.permissionCheckingAria}
            status={appInfo?.locationPermissionStatus}
            text={appInfoText}
          />
          <div className="border-b border-brand-700/10 dark:border-white/10" />
          <AppPermissionRow
            icon={<LuBell aria-hidden="true" />}
            isLoading={isPermissionLookupPending}
            label={appInfoText.notificationPermission}
            permissionCheckingAria={appInfoText.permissionCheckingAria}
            status={appInfo?.notificationPermissionStatus}
            text={appInfoText}
          />
          <div className="border-b border-brand-700/10 dark:border-white/10" />
          <AppPermissionRow
            icon={<LuCamera aria-hidden="true" />}
            isLoading={isPermissionLookupPending}
            label={appInfoText.cameraPermission}
            permissionCheckingAria={appInfoText.permissionCheckingAria}
            status={appInfo?.cameraPermissionStatus}
            text={appInfoText}
          />
          <div className="border-b border-brand-700/10 dark:border-white/10" />
          <AppPermissionRow
            icon={<LuImages aria-hidden="true" />}
            isLoading={isPermissionLookupPending}
            label={appInfoText.photoLibraryPermission}
            permissionCheckingAria={appInfoText.permissionCheckingAria}
            status={appInfo?.photoLibraryPermissionStatus}
            text={appInfoText}
          />
        </section>
      ) : null}

      <section>
        <h2 className="mb-1 text-lg font-semibold">{appInfoText.legalSection}</h2>
        <a
          href={PRIVACY_POLICY_URL}
          target="_blank"
          rel="noreferrer"
          aria-label={appInfoText.openPrivacyPolicyAria}
          onClick={handleOpenPrivacyPolicy}
          className={`${PERMISSION_ROW_CLASS_NAME} transition hover:bg-brand-50/70 active:bg-brand-50 dark:hover:bg-brand-400/10 dark:active:bg-brand-400/15`}
        >
          <AppPermissionRowContent
            icon={<LuShieldCheck aria-hidden="true" />}
            label={appInfoText.privacyPolicy}
            trailing={null}
          />
        </a>
      </section>
    </section>
  );
}

export default AppInfoPage;
