import type { ReactNode } from "react";
import type { IconType } from "react-icons";

type EmptyStateProps = {
  icon: IconType;
  title: string;
  description?: string;
  action?: ReactNode;
};

/** 목록에 남은 공간 안에서 안내와 다음 행동을 함께 정렬한다. 스크롤은 목록이 담당한다. */
export default function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex w-full flex-auto flex-col items-center justify-center px-3 py-6 text-center">
      <div className="empty-state flex w-full max-w-xs flex-col items-center break-keep [overflow-wrap:anywhere]">
        <div role="status" className="flex w-full flex-col items-center">
          <Icon aria-hidden="true" strokeWidth={1.5} className="mb-4 size-11 text-brand-700 dark:text-brand-200" />
          <p className="text-lg font-semibold leading-6 tracking-tight text-brand-900 dark:text-brand-100">{title}</p>
          {description && (
            <p className="mt-1.5 text-sm leading-5 text-slate-600 dark:text-slate-300">{description}</p>
          )}
        </div>
        {action && (
          <div className="mt-5 max-w-full [&>*]:inline-flex [&>*]:min-h-11 [&>*]:items-center [&>*]:justify-center [&>*]:gap-2 [&>*]:rounded-full [&>*]:bg-brand-800 [&>*]:px-5 [&>*]:py-2 [&>*]:text-sm [&>*]:font-semibold [&>*]:text-white dark:[&>*]:bg-brand-100 dark:[&>*]:text-brand-900">
            {action}
          </div>
        )}
      </div>
    </div>
  );
}
