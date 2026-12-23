import type { ReactNode } from "react";

/** 내 여행과 둘러보기의 제목 옆에 각 화면의 바로가기와 도움말을 둔다. */
export default function RoutePageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex min-h-11 shrink-0 items-center justify-between gap-3">
      <h1 className="break-keep text-2xl font-bold tracking-tight text-brand-800 dark:text-brand-100">
        {title}
      </h1>
      {action}
    </header>
  );
}
