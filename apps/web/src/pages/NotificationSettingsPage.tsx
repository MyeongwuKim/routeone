/**
 * 진입 경로: 내 정보 → 알림 설정
 *
 * 여행 시작·장소 도착·축제 알림의 서버 설정을 조회하고 각 수신 여부를 즉시 저장한다.
 * 알림을 켤 때 네이티브 푸시 권한과 토큰 등록을 요청하며, 권한이 거부되면 앱 설정으로 이동하도록 안내한다.
 * 축제 알림은 지원 시도의 시군구를 최대 두 곳까지 임시 선택한 뒤 완료 시 활성 여부와 지역 코드를 함께 저장한다.
 * 장소 도착 알림을 끄면 네이티브에 등록된 도착 대상도 빈 목록으로 동기화한다.
 */
import SettingsSwitch from "@/components/settings/SettingsSwitch";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LuClock,
  LuArrowLeft,
  LuPartyPopper,
  LuCheck,
  LuChevronDown,
  LuInfo,
  LuMapPin,
  LuRoute,
} from "react-icons/lu";
import { useNavigate } from "react-router-dom";
import {
  notificationApi,
  NOTIFICATION_SETTINGS_QUERY_KEY,
} from "@/api/notificationApi";
import NotificationSettingsSkeleton from "@/components/feedback/NotificationSettingsSkeleton";
import FestivalRegionPicker from "@/features/notifications/components/FestivalRegionPicker";
import { normalizeFestivalRegionCodes, resolveFestivalRegion } from "@/lib/festivalRegions";
import { useDefaultServiceArea } from "@/stores/serviceAreaStore";
import { useUiText } from "@/lib/uiText";
import { nativeBridge } from "@/native-bridge";
import { useUiToastStore } from "@/stores/uiToastStore";

type NotificationSettingKey =
  | "routeStartEnabled"
  | "routeReviewEnabled"
  | "routeArrivalEnabled";

function NotificationToggleRow({
  checked,
  description,
  disabled,
  icon,
  onToggle,
  title,
}: {
  checked: boolean;
  description: string;
  disabled?: boolean;
  icon: ReactNode;
  onToggle: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className="flex w-full items-center gap-3 py-4 text-left transition hover:bg-brand-100/40 disabled:cursor-wait disabled:opacity-60 dark:hover:bg-brand-400/5"
    >
      <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center text-xl text-brand-700 dark:text-brand-200">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium text-slate-900 dark:text-white">
          {title}
        </span>
        <span className="mt-1 block break-keep text-[13px] leading-5 text-slate-600 dark:text-slate-300">
          {description}
        </span>
      </span>
      <SettingsSwitch checked={checked} />
    </button>
  );
}

function FestivalNotificationSettingRow({
  description,
  disabled,
  expanded,
  onOpen,
  status,
}: {
  description: string;
  disabled?: boolean;
  expanded: boolean;
  onOpen: () => void;
  status: string;
}) {
  const text = useUiText();
  const noticeId = useId();
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);
  const noticeButtonRef = useRef<HTMLButtonElement | null>(null);
  const noticeRef = useRef<HTMLElement | null>(null);
  const [noticePosition, setNoticePosition] = useState<{
    arrowLeft: number;
    left: number;
    placement: "top" | "bottom";
    top: number;
    width: number;
  } | null>(null);

  const handleSettingOpen = () => {
    setNoticePosition(null);
    setIsNoticeOpen(false);
    onOpen();
  };

  const handleNoticeToggle = () => {
    if (isNoticeOpen) {
      setNoticePosition(null);
    }

    setIsNoticeOpen((current) => !current);
  };

  useLayoutEffect(() => {
    if (!isNoticeOpen) {
      return;
    }

    const updatePosition = () => {
      const button = noticeButtonRef.current;
      const notice = noticeRef.current;

      if (!button || !notice) {
        return;
      }

      const viewportMargin = 12;
      const gap = 10;
      const buttonRect = button.getBoundingClientRect();
      const width = Math.min(340, window.innerWidth - viewportMargin * 2);
      const height = notice.offsetHeight;
      const spaceAbove = buttonRect.top - viewportMargin;
      const spaceBelow = window.innerHeight - buttonRect.bottom - viewportMargin;
      const placement =
        (expanded && spaceAbove >= height + gap) ||
        (spaceBelow < height + gap && spaceAbove > spaceBelow)
          ? "top"
          : "bottom";
      const centeredLeft =
        buttonRect.left + buttonRect.width / 2 - width / 2;
      const left = Math.max(
        viewportMargin,
        Math.min(centeredLeft, window.innerWidth - viewportMargin - width)
      );
      const top =
        placement === "top"
          ? buttonRect.top - height - gap
          : buttonRect.bottom + gap;
      const arrowLeft = Math.max(
        18,
        Math.min(
          buttonRect.left + buttonRect.width / 2 - left - 6,
          width - 30
        )
      );

      setNoticePosition({ arrowLeft, left, placement, top, width });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [expanded, isNoticeOpen]);

  useEffect(() => {
    if (!isNoticeOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !noticeButtonRef.current?.contains(event.target) &&
        !noticeRef.current?.contains(event.target)
      ) {
        setNoticePosition(null);
        setIsNoticeOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNoticePosition(null);
        setIsNoticeOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isNoticeOpen]);

  return (
    <div className="relative">
      <div className="flex items-center py-4 transition hover:bg-brand-100/40 dark:hover:bg-brand-400/5">
        <button
          type="button"
          aria-controls="festival-region-settings"
          aria-expanded={expanded}
          disabled={disabled}
          onClick={handleSettingOpen}
          className="flex min-w-0 flex-1 items-center gap-3 pr-2 text-left disabled:cursor-wait disabled:opacity-60"
        >
          <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center text-xl text-brand-700 dark:text-brand-200">
            <LuPartyPopper aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-base font-medium text-slate-900 dark:text-white">
              {text.notificationSettings.festivalTitle}
              <span className="ml-2 inline-block text-[13px] font-medium text-brand-700 dark:text-brand-200">
                {status}
              </span>
            </span>
            <span className="mt-1 block [overflow-wrap:anywhere] text-[13px] leading-5 text-slate-600 dark:text-slate-300">
              {description}
            </span>
          </span>
        </button>
        <button
          ref={noticeButtonRef}
          type="button"
          aria-controls={noticeId}
          aria-expanded={isNoticeOpen}
          aria-label={text.notificationSettings.festivalNoticeButtonAria}
          onClick={handleNoticeToggle}
          className={`flex size-11 shrink-0 items-center justify-center rounded-full text-lg transition ${
            isNoticeOpen
              ? "bg-brand-600 text-white"
              : "text-brand-600 hover:bg-brand-50 dark:text-brand-200 dark:hover:bg-brand-400/10"
          }`}
        >
          <LuInfo aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-controls="festival-region-settings"
          aria-expanded={expanded}
          aria-label={text.notificationSettings.regionSectionTitle}
          disabled={disabled}
          onClick={handleSettingOpen}
          className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-xl text-brand-700 dark:text-brand-200 transition hover:bg-brand-100 disabled:cursor-wait disabled:opacity-60 dark:hover:bg-brand-400/10"
        >
          <LuChevronDown
            aria-hidden="true"
            className={`transition-transform duration-300 motion-reduce:transition-none ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {isNoticeOpen
        ? createPortal(
            <aside
              ref={noticeRef}
              id={noticeId}
              role="tooltip"
              style={
                noticePosition
                  ? {
                      left: noticePosition.left,
                      top: noticePosition.top,
                      width: noticePosition.width,
                    }
                  : {
                      left: 0,
                      top: 0,
                      visibility: "hidden",
                      width: Math.min(340, window.innerWidth - 24),
                    }
              }
              className="fixed z-[3450] rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-3 text-left shadow-xl dark:border-brand-400/30 dark:bg-[#0b2b28]"
            >
              {noticePosition ? (
                <span
                  aria-hidden="true"
                  style={{ left: noticePosition.arrowLeft }}
                  className={`absolute size-3 rotate-45 border-brand-200 bg-brand-50 dark:border-brand-400/30 dark:bg-[#0b2b28] ${
                    noticePosition.placement === "top"
                      ? "-bottom-1.5 border-b border-r"
                      : "-top-1.5 border-l border-t"
                  }`}
                />
              ) : null}
              <p className="text-[13px] font-semibold text-brand-800 dark:text-brand-100">
                {text.notificationSettings.festivalNoticeTitle}
              </p>
              <ul className="mt-2 space-y-1 text-[13px] leading-5 text-slate-600 dark:text-slate-300">
                {text.notificationSettings.festivalNoticeItems.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span
                      aria-hidden="true"
                      className="text-brand-600 dark:text-brand-200"
                    >
                      •
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </aside>,
            document.body
          )
        : null}
    </div>
  );
}

function NotificationSettingsPage() {
  const serviceArea = useDefaultServiceArea();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const text = useUiText();
  const showToast = useUiToastStore((state) => state.showToast);
  const [isRegionPickerOpen, setIsRegionPickerOpen] = useState(false);
  const [draftRegionCodes, setDraftRegionCodes] = useState<string[] | null>(
    null
  );
  const settingsQuery = useQuery({
    queryKey: NOTIFICATION_SETTINGS_QUERY_KEY,
    queryFn: notificationApi.settings,
  });
  const updateMutation = useMutation({
    mutationFn: notificationApi.updateSettings,
    onSuccess: (result) => {
      queryClient.setQueryData(NOTIFICATION_SETTINGS_QUERY_KEY, {
        notificationSettings: result.updateNotificationSettings,
      });
    },
  });
  const settings =
    updateMutation.data?.updateNotificationSettings ??
    settingsQuery.data?.notificationSettings ??
    null;
  const savedFestivalRegionCodes = normalizeFestivalRegionCodes(
    settings?.festivalEnabled ? settings.festivalRegionCodes : []
  );
  const localizedSelectedRegionLabels = savedFestivalRegionCodes.map(code => {
    const selection = resolveFestivalRegion(code)!;
    return `${text.labels.regions[selection.area.label] ?? selection.area.label} ${text.labels.regions[selection.region.label] ?? selection.region.label}`;
  });
  const activeDraftRegionCodes =
    draftRegionCodes ?? savedFestivalRegionCodes;

  const registerPushToken = async () => {
    const pushToken = await nativeBridge.notifications.getPushToken(true);

    if (!pushToken) {
      return;
    }

    if (!pushToken.expoPushToken) {
      if (pushToken.permissionStatus === "denied") {
        showToast(text.notificationSettings.permissionDeniedToast, 2600);
        nativeBridge.permissions.openSettings();
      }
      return;
    }

    if (pushToken.platform !== "ios" && pushToken.platform !== "android") {
      return;
    }

    await notificationApi.registerPushDevice({
      expoPushToken: pushToken.expoPushToken,
      platform: pushToken.platform === "ios" ? "IOS" : "ANDROID",
      appVariant: pushToken.appVariant,
    });
  };

  const updateSettings = async (
    input: Parameters<typeof notificationApi.updateSettings>[0],
    requestPermission = false
  ) => {
    try {
      await updateMutation.mutateAsync(input);

      if (requestPermission) {
        void registerPushToken().catch((error) => {
          console.warn(
            "[push-device] token registration failed",
            error instanceof Error ? error.message : error
          );
        });
      }

      showToast(text.notificationSettings.savedToast);
      return true;
    } catch {
      showToast(text.notificationSettings.saveError, 2600);
      return false;
    }
  };

  const handleToggle = (key: NotificationSettingKey) => {
    if (!settings || updateMutation.isPending) {
      return;
    }

    const nextEnabled = !settings[key];

    void updateSettings(
      {
        [key]: nextEnabled,
      },
      nextEnabled
    );

    if (key === "routeArrivalEnabled" && !nextEnabled) {
      void nativeBridge.notifications.syncRouteArrivals({
        places: [],
      });
    }
  };

  const handleFestivalSettingOpen = () => {
    if (updateMutation.isPending) {
      return;
    }

    if (isRegionPickerOpen) {
      setIsRegionPickerOpen(false);
      setDraftRegionCodes(null);
      return;
    }

    setDraftRegionCodes([...savedFestivalRegionCodes]);
    setIsRegionPickerOpen(true);
  };

  const handleRegionToggle = (regionCode: string) => {
    const nextRegions = activeDraftRegionCodes.includes(regionCode)
      ? activeDraftRegionCodes.filter((code) => code !== regionCode)
      : [...activeDraftRegionCodes, regionCode];

    if (nextRegions.length > 2) {
      showToast(text.notificationSettings.maxRegionToast);
      return;
    }

    setDraftRegionCodes(nextRegions);
  };

  const handleFinishRegionSelection = async () => {
    const shouldEnableFestivalNotification =
      activeDraftRegionCodes.length > 0;

    const isSaved = await updateSettings(
      {
        festivalEnabled: shouldEnableFestivalNotification,
        festivalRegionCodes: activeDraftRegionCodes,
      },
      shouldEnableFestivalNotification
    );

    if (!isSaved) {
      return;
    }

    setIsRegionPickerOpen(false);
    setDraftRegionCodes(null);
  };

  if (!settings) {
    if (!settingsQuery.isError) {
      return <NotificationSettingsSkeleton />;
    }

    return (
      <section className="space-y-4 pb-4 text-slate-900 dark:text-slate-100">
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label={text.common.backToMyInfo}
            onClick={() => navigate("/me")}
            className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl text-brand-700 transition hover:bg-brand-100 dark:text-brand-200 dark:hover:bg-brand-400/10"
          >
            <LuArrowLeft aria-hidden="true" />
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-brand-800 dark:text-brand-100">
            {text.routeShell.notificationSettingsTitle}
          </h1>
        </header>
        <p className="px-1 text-[13px] text-slate-600 dark:text-slate-300">
          {text.notificationSettings.saveError}
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4 pb-4 text-slate-900 dark:text-slate-100">
      <header className="flex items-center gap-3">
        <button
          type="button"
          aria-label={text.common.backToMyInfo}
          onClick={() => navigate("/me")}
          className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xl text-brand-700 transition hover:bg-brand-100 dark:text-brand-200 dark:hover:bg-brand-400/10"
        >
          <LuArrowLeft aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-brand-800 dark:text-brand-100">
            {text.routeShell.notificationSettingsTitle}
          </h1>
        </div>
      </header>

      <section>
        <h2 className="text-lg font-semibold">
          {text.notificationSettings.sectionTitle}
        </h2>
        <FestivalNotificationSettingRow
          disabled={updateMutation.isPending}
          expanded={isRegionPickerOpen}
          description={
            settings.festivalEnabled && localizedSelectedRegionLabels.length
              ? text.notificationSettings.festivalOnDescription(
                  localizedSelectedRegionLabels.join(", ")
                )
              : text.notificationSettings.festivalOffDescription
          }
          status={text.notificationSettings.festivalStatus(
            savedFestivalRegionCodes.length
          )}
          onOpen={handleFestivalSettingOpen}
        />
        <div
          id="festival-region-settings"
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
            isRegionPickerOpen
              ? "grid-rows-[1fr] opacity-100"
              : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <section
              aria-hidden={!isRegionPickerOpen}
              inert={!isRegionPickerOpen}
              className="pb-5 pt-1"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">
                    {text.notificationSettings.regionSectionTitle}
                  </h3>
                  <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-300">
                    {text.notificationSettings.regionSectionDescription}
                  </p>
                </div>
                <span className="shrink-0 text-[13px] font-medium text-brand-700 dark:text-brand-200">
                  {text.notificationSettings.selectedRegionCount(
                    activeDraftRegionCodes.length
                  )}
                </span>
              </div>

              {isRegionPickerOpen ? (
                <FestivalRegionPicker
                  initialAreaId={serviceArea.id}
                  selectedRegionCodes={activeDraftRegionCodes}
                  onToggle={handleRegionToggle}
                />
              ) : null}

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={() => void handleFinishRegionSelection()}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-base font-medium text-white transition hover:bg-brand-700 disabled:bg-slate-300"
                >
                  <LuCheck />
                  {text.notificationSettings.finishRegionSelection}
                </button>
                <button
                  type="button"
                  disabled={updateMutation.isPending}
                  onClick={handleFestivalSettingOpen}
                  className="h-12 w-full rounded-lg border border-slate-200 bg-white px-4 text-base font-medium text-slate-500 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 dark:border-brand-400/25 dark:bg-[#0b211f] dark:text-slate-300 dark:hover:bg-brand-400/10"
                >
                  {text.common.cancel}
                </button>
              </div>
            </section>
          </div>
        </div>
      </section>
      <section className="border-t border-brand-900/15 pt-5 dark:border-brand-400/25">
        <h2 className="text-lg font-semibold">{text.notificationSettings.tripSectionTitle}</h2>
        <NotificationToggleRow
          checked={settings.routeStartEnabled}
          disabled={updateMutation.isPending}
          icon={<LuClock />}
          title={text.notificationSettings.routeStartTitle}
          description={text.notificationSettings.routeStartDescription}
          onToggle={() => handleToggle("routeStartEnabled")}
        />
        <div className="border-b border-brand-900/10 dark:border-brand-400/15" />
        <NotificationToggleRow
          checked={settings.routeArrivalEnabled}
          disabled={updateMutation.isPending}
          icon={<LuMapPin />}
          title={text.notificationSettings.routeArrivalTitle}
          description={text.notificationSettings.routeArrivalDescription}
          onToggle={() => handleToggle("routeArrivalEnabled")}
        />
        <div className="border-b border-brand-900/10 dark:border-brand-400/15" />
        <NotificationToggleRow
          checked={settings.routeReviewEnabled}
          disabled={updateMutation.isPending}
          icon={<LuRoute />}
          title={text.notificationSettings.routeReviewTitle}
          description={text.notificationSettings.routeReviewDescription}
          onToggle={() => handleToggle("routeReviewEnabled")}
        />
      </section>
    </section>
  );
}

export default NotificationSettingsPage;
