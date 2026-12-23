/** 알림 설정을 조회하는 동안 실제 설정 화면과 같은 헤더와 행 배치의 로딩 뼈대를 표시한다. */
import { LuArrowLeft } from "react-icons/lu";
import { useNavigate } from "react-router-dom";
import { useUiText } from "@/lib/uiText";

const SETTING_ROW_SKELETONS = [
  {
    key: "festival",
    titleWidth: "w-24",
    descriptionWidth: "w-48",
    festival: true,
  },
  {
    key: "route-start",
    titleWidth: "w-28",
    descriptionWidth: "w-52",
    festival: false,
  },
  {
    key: "route-review",
    titleWidth: "w-28",
    descriptionWidth: "w-52",
    festival: false,
  },
  {
    key: "route-arrival",
    titleWidth: "w-24",
    descriptionWidth: "w-44",
    festival: false,
  },
] as const;

export default function NotificationSettingsSkeleton() {
  const navigate = useNavigate();
  const text = useUiText();

  return (
    <section
      aria-busy="true"
      aria-label={text.notificationSettings.loading}
      className="space-y-4 pb-4 text-slate-900 dark:text-slate-100"
    >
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
          <h1 className="text-2xl font-bold">
            {text.routeShell.notificationSettingsTitle}
          </h1>
        </div>
      </header>

      <section>
        <h2 className="text-lg font-semibold">
          {text.notificationSettings.sectionTitle}
        </h2>

        {SETTING_ROW_SKELETONS.map((row, index) => (
          <div key={row.key}>
            {index === 1 && <h2 className="pt-5 text-lg font-semibold">{text.notificationSettings.tripSectionTitle}</h2>}
            <div className="flex w-full items-center gap-3 py-4">
              <div className="skeleton-shimmer size-5 shrink-0 rounded-full bg-brand-100 dark:bg-brand-400/10" />
              <div className="min-w-0 flex-1">
                <div
                  className={`skeleton-shimmer h-4 ${row.titleWidth} rounded-full bg-slate-200 dark:bg-slate-700`}
                />
                <div
                  className={`skeleton-shimmer mt-2 h-3 ${row.descriptionWidth} max-w-full rounded-full bg-slate-100 dark:bg-slate-800`}
                />
              </div>
              {row.festival ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <div className="skeleton-shimmer h-6 w-10 rounded-full bg-brand-50 dark:bg-brand-400/10" />
                  <div className="skeleton-shimmer size-5 rounded-full bg-slate-100 dark:bg-slate-800" />
                </div>
              ) : (
                <div className="skeleton-shimmer h-7 w-12 shrink-0 rounded-full bg-slate-200 dark:bg-slate-700" />
              )}
            </div>
            {index < SETTING_ROW_SKELETONS.length - 1 ? (
              <div className="border-b border-brand-900/10 dark:border-brand-400/15" />
            ) : null}
          </div>
        ))}
      </section>
    </section>
  );
}
