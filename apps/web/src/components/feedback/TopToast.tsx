import { LuCircleAlert, LuCircleCheck, LuInfo } from "react-icons/lu";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { useUiToastStore } from "@/stores/uiToastStore";

const icons = { success: LuCircleCheck, error: LuCircleAlert, info: LuInfo };

function TopToast() {
  const { message, isVisible, tone } = useUiToastStore();
  const Icon = icons[tone];

  return (
    <div
      role="status"
      aria-atomic="true"
      className={`pointer-events-none fixed inset-x-0 top-[calc(var(--app-safe-area-top)+0.75rem)] ${UI_LAYER_CLASS.toast} flex justify-center px-4`}
    >
      {message && (
        <div
          className={`flex max-w-sm items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-md motion-safe:transition-[transform,opacity] motion-safe:duration-[220ms] motion-safe:ease-out ${tone === "error" ? "bg-rose-800" : "bg-brand-900"} ${isVisible ? "opacity-100" : "opacity-0 motion-safe:-translate-y-2"}`}
        >
          <Icon aria-hidden className="size-5 shrink-0" />
          <span className="min-w-0 break-words">{message}</span>
        </div>
      )}
    </div>
  );
}

export default TopToast;
