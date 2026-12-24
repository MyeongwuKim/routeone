import { useId, type RefObject } from "react";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { getTravelCardText } from "../travelCardText";

type Props = {
  dialog: RefObject<HTMLDialogElement | null>;
  onDiscard: () => void;
  heading?: string;
};

/** 편집 내용을 버릴 때만 세션을 종료한다. Escape와 계속 편집은 확인창만 닫는다. */
export default function CardDiscardDialog({ dialog, onDiscard, heading }: Props) {
  const title = useId();
  const text = getTravelCardText(useAppLanguageStore(state => state.language));
  const button = "min-h-12 flex-1 rounded-2xl px-2 text-sm font-bold";
  return (
    <dialog ref={dialog} aria-labelledby={title} className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-paper p-5 text-brand-900 backdrop:bg-slate-950/40 dark:bg-slate-900 dark:text-brand-100">
      <h3 id={title} className="text-lg font-bold">{heading ?? text.discardTitle}</h3>
      <p className="mt-2 break-keep text-sm leading-6 text-slate-600 dark:text-slate-300">
        {text.discardHint}
      </p>
      <div className="mt-5 flex gap-2">
        <button type="button" className={`${button} bg-brand-800 text-white`} onClick={() => dialog.current?.close()}>{text.keepEditing}</button>
        <button type="button" className={`${button} bg-rose-50 text-rose-800`} onClick={onDiscard}>{text.discard}</button>
      </div>
    </dialog>
  );
}
