
type RouteListSkeletonVariant = "my-route" | "history" | "shared";

type RouteCardSkeletonProps = {

  variant?: RouteListSkeletonVariant;
};

type RouteListSkeletonProps = {

  variant?: RouteListSkeletonVariant;
  /** 로딩 목록에 반복해 표시할 경로 카드 자리 수 */
  itemCount?: number;

  className?: string;
};

const DEFAULT_SKELETON_ITEMS = ["first", "second", "third"];

function joinClassNames(...classNames: Array<string | undefined>) {
  return classNames.filter(Boolean).join(" ");
}

function RouteSummarySkeleton() {
  return (
    <article className="motion-safe:animate-pulse overflow-hidden rounded-2xl bg-paper p-4 dark:bg-[#071f1d] dark:shadow-[0_16px_34px_rgba(0,0,0,0.28)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex gap-2">
            <div className="h-6 w-20 rounded-full bg-brand-50 dark:bg-brand-400/15" />
            <div className="h-6 w-14 rounded-full bg-slate-100 dark:bg-slate-800" />
          </div>
          <div className="mt-3 h-4 w-3/4 rounded-full bg-slate-200 dark:bg-slate-700" />
          <div className="mt-2 h-3 w-1/2 rounded-full bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="size-11 shrink-0 rounded-2xl bg-brand-100 dark:bg-brand-400/20" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="h-12 rounded-xl bg-brand-50 dark:bg-brand-400/15" />
        <div className="h-12 rounded-xl bg-slate-50 dark:bg-slate-950/50" />
        <div className="h-12 rounded-xl bg-slate-50 dark:bg-slate-950/50" />
      </div>
      <div className="mt-3 flex gap-2">
        <div className="h-7 flex-1 rounded-full bg-brand-50 dark:bg-brand-400/15" />
        <div className="h-7 flex-1 rounded-full bg-slate-100 dark:bg-slate-800" />
      </div>
    </article>
  );
}

function SharedRouteSkeleton() {
  return (
    <article aria-hidden className="space-y-3 border-t border-brand-800/15 pt-4 motion-safe:animate-pulse dark:border-brand-200/20">
      <div className="flex h-11 items-center gap-2">
        <div className="size-8 rounded-full bg-brand-100 dark:bg-slate-700" />
        <div className="h-3 w-24 rounded-full bg-brand-50 dark:bg-slate-800" />
        <div className="ml-auto size-5 rounded-full bg-brand-100 dark:bg-slate-700" />
      </div>
      <div className="aspect-[1.76] max-h-96 rounded-2xl bg-brand-50 dark:bg-slate-800" />
      <div className="h-6 w-2/3 rounded-lg bg-brand-100 dark:bg-slate-700" />
      <div className="h-3 w-1/3 rounded-full bg-brand-50 dark:bg-slate-800" />
      <div className="my-5 h-4 w-5/6 rounded-full bg-brand-50 dark:bg-slate-800" />
    </article>
  );
}

function RouteCardSkeleton({ variant = "my-route" }: RouteCardSkeletonProps) {
  if (variant === "shared") {
    return <SharedRouteSkeleton />;
  }

  if (variant === "history") {
    return (
      <article aria-hidden className="space-y-4 motion-safe:animate-pulse">
        <div className="aspect-[1.74] rounded-2xl bg-brand-50 dark:bg-slate-800" />
        <div className="h-6 w-2/3 rounded-lg bg-brand-100 dark:bg-slate-700" />
        <div className="h-3 w-1/3 rounded-full bg-brand-50 dark:bg-slate-800" />
      </article>
    );
  }

  return <RouteSummarySkeleton />;
}

export default function RouteListSkeleton({
  variant = "my-route",
  itemCount = DEFAULT_SKELETON_ITEMS.length,
  className,
}: RouteListSkeletonProps) {
  const items = Array.from(
    { length: itemCount },
    (_, index) => DEFAULT_SKELETON_ITEMS[index] ?? `item-${index}`
  );

  return (
    <div
      aria-busy="true"
      className={joinClassNames(variant !== "my-route" ? "space-y-8" : "space-y-3 px-px pb-1 pt-1", className)}
    >
      {items.map((item) => (
        <RouteCardSkeleton key={item} variant={variant} />
      ))}
    </div>
  );
}
