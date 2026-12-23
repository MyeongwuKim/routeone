/** 계정 정보 조회 중에는 실제 행 배치와 같은 뼈대를, 실패 시에는 오류 문구와 재시도 버튼을 제공한다. */
import { useUiText } from "@/lib/uiText";

function AccountInfoSkeletonRow() {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="skeleton-shimmer h-6 w-20 rounded-full bg-slate-200 dark:bg-slate-700" />
      <div className="skeleton-shimmer h-4 w-32 rounded-full bg-slate-100 dark:bg-slate-800" />
    </div>
  );
}

export function AccountLoadingState({
  variant = "summary",
}: {
  variant?: "summary" | "details";
}) {
  const text = useUiText();
  const isDetailed = variant === "details";

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={text.account.loading}
      className="space-y-4"
    >
      <div
        aria-hidden="true"
        className="flex items-center gap-4 py-2"
      >
        <div className="skeleton-shimmer size-16 shrink-0 rounded-full bg-brand-100 dark:bg-brand-400/20" />
        <div className="min-w-0 flex-1">
          <div className="skeleton-shimmer h-7 w-28 max-w-full rounded-full bg-slate-200 dark:bg-slate-700" />
          {!isDetailed && (
            <>
              <div className="skeleton-shimmer mt-1 h-5 w-40 max-w-full rounded-full bg-slate-100 dark:bg-slate-800" />
              <div className="skeleton-shimmer h-5 w-20 rounded-full bg-brand-100 dark:bg-brand-400/15" />
            </>
          )}
        </div>
      </div>

      {isDetailed ? (
        <section
          aria-hidden="true"
          className="space-y-1"
        >
          <div className="pb-1 pt-2">
            <p className="text-lg font-semibold">
              {text.account.accountSection}
            </p>
          </div>
          <div className="space-y-1">
            {[0, 1, 2].map((index) => (
              <AccountInfoSkeletonRow key={index} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function AccountLoadError({ onRetry }: { onRetry: () => void }) {
  const text = useUiText();

  return (
    <section
      role="alert"
      className="rounded-2xl bg-rose-50 p-5 text-center dark:bg-rose-950/20"
    >
      <p className="text-[13px] font-medium text-rose-700 dark:text-rose-200">
        {text.account.loadError}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 rounded-xl bg-brand-700 px-5 py-3 text-base font-medium text-white transition hover:bg-brand-800"
      >
        {text.common.retry}
      </button>
    </section>
  );
}
