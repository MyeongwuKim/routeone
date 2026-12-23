/**
 * 하단 마이 탭에서 계정과 여행 기록, 앱 설정, 고객 지원으로 연결한다.
 * 다크 모드는 즉시 전환하며 콘텐츠 관리 메뉴는 OWNER에게만 표시한다.
 */
import { PROFILE_LIKED_ROUTES_PATH } from "@/features/shared-route/likedRoutesNavigation";
import SettingsSwitch from "@/components/settings/SettingsSwitch";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  LuBan, LuBell, LuChevronRight, LuHeart, LuHistory, LuInfo, LuLanguages,
  LuMail, LuMapPin, LuMoon, LuShieldCheck,
} from "react-icons/lu";
import AccountSummaryCard from "@/components/account/AccountSummaryCard";
import { useAccountUser } from "@/components/account/useAccountUser";
import { useUiText } from "@/lib/uiText";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useDefaultServiceArea, useServiceAreaStore } from "@/stores/serviceAreaStore";
import { useUiThemeStore } from "@/stores/uiThemeStore";

function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-brand-700/10 pt-4 dark:border-white/10">
      <h2 className="mb-1 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** 이동 메뉴는 현재 값과 화살표를, 다크 모드는 스위치와 선택 상태를 제공한다. */
function MyInfoMenuRow({
  icon,
  title,
  value,
  checked,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  value?: string;
  checked?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? undefined : "switch"}
      aria-checked={checked}
      onClick={onClick}
      className="flex min-h-12 w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-brand-100/50 dark:hover:bg-white/5"
    >
      <span aria-hidden="true" className="shrink-0 text-xl text-brand-700 dark:text-brand-200">
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-base font-medium">{title}</span>
      {value && (
        <span className="max-w-[45%] text-right text-[13px] text-brand-700 dark:text-brand-200">
          {value}
        </span>
      )}
      {checked === undefined ? (
        <LuChevronRight aria-hidden="true" className="shrink-0 text-lg text-slate-500 dark:text-slate-400" />
      ) : (
        <SettingsSwitch checked={checked} />
      )}
    </button>
  );
}

function MyInfoPage() {
  const text = useUiText();
  const navigate = useNavigate();
  const language = useAppLanguageStore((state) => state.language);
  const isDarkMode = useUiThemeStore((state) => state.mode === "dark");
  const toggleDarkMode = useUiThemeStore((state) => state.toggleDarkMode);
  const serviceArea = useDefaultServiceArea();
  const regionCode = useServiceAreaStore(state => state.selectedRegionCode);
  const region = serviceArea.regions.find(item => item.sigunguCode === regionCode) ?? serviceArea.defaultRegion;
  const { user, isLoading, retry } = useAccountUser();

  return (
    <section className="space-y-4 pb-8 text-slate-900 dark:text-slate-100">
      <h1 className="text-2xl font-bold tracking-tight text-brand-700 dark:text-brand-100">{text.routeShell.myInfoTitle}</h1>
      <AccountSummaryCard
        user={user}
        isLoading={isLoading}
        onRetry={retry}
        onClick={() => navigate("/me/account")}
      />
      <MenuGroup title={text.myInfo.menuSection}>
        <MyInfoMenuRow
          icon={<LuHistory />}
          title={text.myInfo.visitedRoutes}
          onClick={() => navigate("/me/routes")}
        />
        <MyInfoMenuRow
          icon={<LuHeart />}
          title={text.myInfo.likedRoutes}
          onClick={() => navigate(PROFILE_LIKED_ROUTES_PATH, { state: { likedFrom: "/me" } })}
        />
      </MenuGroup>
      <MenuGroup title={text.myInfo.settingsSection}>
        <MyInfoMenuRow
          icon={<LuMapPin />}
          title={text.myInfo.serviceArea}
          value={text.labels.regions[region.label] ?? region.label}
          onClick={() => navigate("/me/service-area")}
        />
        <MyInfoMenuRow
          icon={<LuLanguages />}
          title={language === "ko" ? "언어" : "Language"}
          value={language === "ko" ? "한국어" : "English"}
          onClick={() => navigate("/me/language")}
        />
        <MyInfoMenuRow
          icon={<LuMoon />}
          title={text.myInfo.darkMode}
          checked={isDarkMode}
          onClick={toggleDarkMode}
        />
        <MyInfoMenuRow
          icon={<LuBell />}
          title={text.myInfo.notificationSettings}
          onClick={() => navigate("/me/notifications")}
        />
        <MyInfoMenuRow
          icon={<LuBan />}
          title={text.userBlock.menuTitle}
          onClick={() => navigate("/me/blocked-users")}
        />
        {user?.role === "OWNER" && (
          <MyInfoMenuRow
            icon={<LuShieldCheck />}
            title={text.photoReport.managementTitle}
            onClick={() => navigate("/me/photo-reports")}
          />
        )}
      </MenuGroup>
      <MenuGroup title={language === "ko" ? "도움말 및 지원" : "Help & support"}>
        <MyInfoMenuRow
          icon={<LuInfo />}
          title={text.myInfo.appInfo}
          onClick={() => navigate("/me/app-info")}
        />
        <MyInfoMenuRow
          icon={<LuMail />}
          title={text.feedback.title}
          onClick={() => navigate("/me/feedback")}
        />
      </MenuGroup>
    </section>
  );
}

export default MyInfoPage;
