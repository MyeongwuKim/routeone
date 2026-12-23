
import type { ReactNode } from "react";

export type SegmentedToggleOption<TValue extends string> = {
  value: TValue;
  label: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
};

type SegmentedToggleProps<TValue extends string> = {

  options: ReadonlyArray<SegmentedToggleOption<TValue>>;

  value: TValue;

  onChange: (value: TValue) => void;

  ariaLabel?: string;

  className?: string;

  itemClassName?: string;
  /** value와 일치하는 선택 버튼에 기본 선택 스타일 대신 적용할 클래스 */
  selectedItemClassName?: string;

  idleItemClassName?: string;

  fullWidth?: boolean;

  size?: "xs" | "sm";
};

const SIZE_CLASS = {
  xs: "px-2.5 py-1.5 text-[11px]",
  sm: "px-3 py-2 text-xs",
} as const;

function mergeClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function SegmentedToggle<TValue extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  itemClassName,
  selectedItemClassName,
  idleItemClassName,
  fullWidth = false,
  size = "sm",
}: SegmentedToggleProps<TValue>) {
  const index = options.findIndex(option => option.value === value);
  const slide = fullWidth && !selectedItemClassName && index >= 0;
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={mergeClasses(
        "rounded-full bg-brand-50 p-1",
        fullWidth ? "w-full" : "inline-block",
        className
      )}
    >
      <div className="relative isolate flex">
        {slide && (
          <span aria-hidden className="segment-indicator absolute inset-y-0 left-0 -z-10 rounded-xl bg-brand-800 dark:bg-brand-600"
            style={{ width: `${100 / options.length}%`, transform: `translateX(${index * 100}%)` }} />
        )}
        {options.map((option) => {
          const isSelected = option.value === value;

          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isSelected}
              aria-label={option.ariaLabel}
              disabled={option.disabled}
              onClick={() => {
                if (!isSelected) {
                  onChange(option.value);
                }
              }}
              className={mergeClasses(
                "rounded-full font-semibold motion-safe:transition-colors disabled:pointer-events-none disabled:opacity-40",
                SIZE_CLASS[size],
                fullWidth && "min-w-0 flex-1 justify-center px-0",
                itemClassName,
                isSelected
                  ? (selectedItemClassName ?? (slide ? "text-white" : "bg-brand-800 text-white"))
                  : (idleItemClassName ?? "text-brand-700 hover:bg-white/60")
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default SegmentedToggle;
