/** uiModalStore의 현재 안내와 선택지를 표시하고 각 버튼에 지정된 동작과 닫기 설정을 따른다. */
import { useUiText } from "@/lib/uiText";
import { LuX } from "react-icons/lu";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { useUiModalStore, type UiModalAction } from "@/stores/uiModalStore";

function getActionClassName(action: UiModalAction) {
  if (action.variant === "danger") {
    return "bg-rose-600 text-white";
  }

  if (action.variant === "secondary") {
    return "bg-brand-100 text-brand-800 dark:bg-slate-800 dark:text-brand-100";
  }

  return "bg-brand-800 text-white";
}

function GlobalModal() {
  const text = useUiText();
  const { modalId, isOpen, title, description, detail, actions, closeModal } = useUiModalStore();

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className={`global-modal-backdrop-enter fixed inset-0 ${UI_LAYER_CLASS.globalModal} flex items-end justify-center bg-slate-900/35 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-4`}
      onClick={() => closeModal(modalId)}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="global-modal-title"
        className="global-modal-panel-enter max-h-[85dvh] w-full overflow-y-auto overscroll-contain max-w-sm rounded-[1.4rem] bg-paper p-5 shadow-lg dark:bg-slate-950"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3">
          <h2
            id="global-modal-title"
            className="min-w-0 self-center break-words text-lg font-bold text-brand-900 dark:text-brand-100"
          >
            {title}
          </h2>
          <button
            type="button"
            aria-label={text.common.close}
            onClick={() => closeModal(modalId)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-slate-500 dark:text-slate-300"
          >
            <LuX size={20} aria-hidden />
          </button>
        </header>

        {description && (
          <p className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-slate-600 dark:text-slate-300">
            {description}
          </p>
        )}
        {detail ? (
          <div className="mt-4 rounded-2xl bg-brand-50 px-3 py-2 text-xs leading-5 text-brand-900 dark:bg-slate-800 dark:text-brand-100">
            {detail}
          </div>
        ) : null}

        <div className={`mt-5 grid gap-2 ${actions.length === 2 ? "grid-cols-2" : ""}`}>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => {
                action.onClick?.();
                if (action.autoClose !== false) {
                  closeModal(modalId);
                }
              }}
              className={`min-h-12 rounded-2xl px-3 py-3 motion-safe:transition-transform motion-safe:active:scale-[0.98] text-sm font-bold ${getActionClassName(
                action,
              )}`}
            >
              {action.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export default GlobalModal;
