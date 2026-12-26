import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { LuX } from "react-icons/lu";

type Props = {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  /** 검색과 필터는 결과 수가 바뀌어도 패널 높이를 유지한다. */
  expanded?: boolean;
};

/** 중첩된 화면 위에 여는 하단 팝업. 제목과 하단 동작은 고정하고 본문만 스크롤한다. */
export default function BottomSheet({ title, closeLabel, onClose, children, description, footer, expanded }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [title]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onKeyDown={event => event.stopPropagation()}
      onClick={event => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
      // showModal의 자동 포커스가 진입 애니메이션을 따라 외부 화면까지 스크롤하지 않게 한다.
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none items-end justify-center overflow-clip border-0 bg-transparent p-0 text-[#123f34] backdrop:bg-black/45 open:flex dark:text-[#faf8f0]"
    >
      <section className={`route-checkout-bottom-sheet-enter app-safe-area-footer flex max-h-[min(92dvh,calc(100dvh-var(--app-safe-area-top)-0.5rem))] w-full max-w-lg flex-col rounded-t-[28px] bg-paper px-4 pt-3 shadow-xl min-[370px]:px-5 dark:bg-[#102a27] ${expanded ? "h-[min(80dvh,42rem)]" : ""}`}>
        <div aria-hidden className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-current/15" />
        <header className="mb-2 flex shrink-0 items-center justify-between gap-2">
          <h2 id={titleId} ref={heading} tabIndex={-1} className="min-w-0 text-lg font-bold tracking-tight text-balance break-keep outline-none min-[370px]:text-xl">
            {title}
          </h2>
          <button type="button" aria-label={closeLabel} onClick={onClose}
            className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-xl hover:bg-current/5 active:bg-current/10">
            <LuX aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain">
          {description && <div id={descriptionId} className="mb-4 text-sm break-keep text-[#526863] dark:text-[#b8cfc8]">{description}</div>}
          {children}
        </div>
        {footer && <div className="shrink-0 pt-3">{footer}</div>}
      </section>
    </dialog>
  );
}

/** 하단의 주 동작은 선택 여부와 관계없이 같은 높이와 색상 체계를 사용한다. */
export function BottomSheetAction({ children, onClick, disabled }: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="min-h-12 w-full rounded-2xl bg-brand-800 px-4 py-3 text-base font-semibold text-white disabled:opacity-40 dark:bg-brand-200 dark:text-brand-900">
      {children}
    </button>
  );
}
