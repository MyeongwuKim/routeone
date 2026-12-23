/** 날짜와 함께 선택하는 여행 속도. 선택한 속도의 기본 체류 시간을 표시한다. */
import { LuFootprints, LuLeaf, LuRabbit } from "react-icons/lu";
import { useRouteCheckout } from "../../hooks/useRouteCheckout";
import { useUiText } from "@/lib/uiText";

export default function PlaceCartTempoStep() {
  const { cart } = useUiText();
  const { tempo, setTempo } = useRouteCheckout();
  const options = [
    ["relaxed", cart.tempoRelaxedTitle, cart.tempoRelaxedDescription, LuLeaf],
    ["balanced", cart.tempoBalancedTitle, cart.tempoBalancedDescription, LuFootprints],
    ["packed", cart.tempoPackedTitle, cart.tempoPackedDescription, LuRabbit],
  ] as const;

  return (
    <fieldset className="min-w-0 pt-1">
      <legend className="float-left mb-3 w-full text-sm font-bold text-brand-900 dark:text-brand-100">
        {cart.tempoTitle}
      </legend>
      <div className="relative isolate clear-both grid grid-cols-3 rounded-2xl bg-brand-50">
        <span aria-hidden className="segment-indicator absolute inset-y-0 left-0 -z-10 w-1/3 rounded-2xl bg-brand-800 dark:bg-brand-600"
          style={{ transform: `translateX(${options.findIndex(([id]) => id === tempo) * 100}%)` }} />
        {options.map(([id, title, , Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tempo === id}
            onClick={() => setTempo(id)}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-sm font-semibold motion-safe:transition-colors ${
              tempo === id
                ? "text-white"
                : "text-brand-800 dark:text-brand-100"
            }`}
          >
            <Icon aria-hidden size={19} />
            {title}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[13px] text-slate-500" aria-live="polite">
        {options.find(([id]) => id === tempo)?.[2]}
      </p>
    </fieldset>
  );
}
