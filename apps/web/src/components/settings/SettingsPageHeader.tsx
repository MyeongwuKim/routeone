import type { ReactNode } from "react";
import { LuArrowLeft } from "react-icons/lu";
import { useNavigate } from "react-router-dom";
import { useUiText } from "@/lib/uiText";

/** 설정 화면과 로딩 화면에서 같은 제목과 복귀 경로를 유지한다. */
export default function SettingsPageHeader({
  title,
  action,
  back,
}: {
  title: string;
  action?: ReactNode;
  back?: { to: string; label: string } | { onClick: () => void; label: string };
}) {
  const navigate = useNavigate();
  const text = useUiText();

  return (
    <header className="flex items-center gap-2 text-brand-700 dark:text-brand-100">
      <button
        type="button"
        aria-label={back?.label ?? text.common.backToMyInfo}
        onClick={back && "onClick" in back
          ? back.onClick
          : () => navigate(back?.to ?? "/me", { replace: Boolean(back) })}
        className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-2xl hover:bg-brand-100/60 dark:hover:bg-brand-400/10"
      >
        <LuArrowLeft aria-hidden="true" />
      </button>
      <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight">{title}</h1>
      {action && <div className="ml-auto shrink-0">{action}</div>}
    </header>
  );
}
