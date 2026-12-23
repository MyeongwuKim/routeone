/** 관광지 혼잡도 시계열을 최근 7일·30일 선 그래프로 전환해 표시하고 로딩·오류·데이터 없음 상태를 구분한다. */
import { useMemo, useState, type CSSProperties } from "react";
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  type TooltipItem,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { LuChartColumn } from "react-icons/lu";
import {
  toWeeklyAndMonthlySeries,
  type TouristConcentrationPoint,
} from "@/lib/visitKoreaTourApi";
import { useUiText } from "@/lib/uiText";

type TrendTabType = "weekly" | "monthly";

type PlaceTrendChartProps = {
  isDarkMode: boolean;

  points: TouristConcentrationPoint[];

  isLoading: boolean;

  errorMessage: string | null;

  isTouristAttraction: boolean;
};

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
);

function formatYmdLabel(ymd: string) {
  if (!/^\d{8}$/.test(ymd)) {
    return ymd;
  }

  const month = ymd.slice(4, 6);
  const day = ymd.slice(6, 8);
  return `${month}.${day}`;
}

function buildTrendChartData(
  points: TouristConcentrationPoint[],
  trendLabel: string,
  isDarkMode: boolean
) {
  return {
    labels: points.map((point) => formatYmdLabel(point.baseYmd)),
    datasets: [
      {
        label: trendLabel,
        data: points.map((point) => point.concentrationRate),
        borderColor: isDarkMode ? "#83d9ac" : "#197052",
        backgroundColor: "rgba(60, 161, 115, 0.14)",
        borderWidth: 2.5,
        pointRadius: 2.5,
        pointHoverRadius: 4,
        fill: true,
        tension: 0.34,
      },
    ],
  };
}

function SkeletonBar({
  className,
  rounded = "rounded-full",
  style,
}: {
  className: string;
  rounded?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={`skeleton-shimmer block bg-slate-200 dark:bg-slate-700 ${rounded} ${className}`}
      style={style}
    />
  );
}

function TrendChartSkeleton() {
  return (
    <div className="flex min-h-44 flex-col justify-end gap-3 rounded-xl bg-brand-50 px-4 py-4 dark:bg-slate-950/35">
      <div className="grid h-28 grid-cols-7 items-end gap-2">
        {[44, 72, 52, 88, 66, 96, 58].map((height, index) => (
          <SkeletonBar
            key={index}
            className="w-full"
            rounded="rounded-t-lg rounded-b-sm"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
      <SkeletonBar className="h-3 w-3/4" />
      <SkeletonBar className="h-3 w-1/2" />
    </div>
  );
}

function PlaceTrendChart({
  isDarkMode,
  points,
  isLoading,
  errorMessage,
  isTouristAttraction,
}: PlaceTrendChartProps) {
  const text = useUiText();
  const [trendTab, setTrendTab] = useState<TrendTabType>("monthly");
  const concentrationSeries = useMemo(
    () => toWeeklyAndMonthlySeries(points),
    [points]
  );
  const activeTrendPoints =
    trendTab === "weekly"
      ? concentrationSeries.weekly
      : concentrationSeries.monthly;
  const trendChartData = useMemo(
    () => buildTrendChartData(activeTrendPoints, text.placeSheet.trendLabel, isDarkMode),
    [activeTrendPoints, text.placeSheet.trendLabel, isDarkMode]
  );
  const trendChartOptions = useMemo(
    () => ({
      responsive: true,
      animation: false as const,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          mode: "index" as const,
          intersect: false,
          callbacks: {
            label: (context: TooltipItem<"line">) =>
              text.placeSheet.trendTooltip(context.parsed.y ?? 0),
          },
        },
      },
      scales: {
        x: {
          ticks: {
            maxTicksLimit: trendTab === "weekly" ? 7 : 8,
            color: isDarkMode ? "#cbd5e1" : "#475569",
            font: {
              size: 12,
            },
          },
          grid: {
            display: false,
          },
        },
        y: {
          beginAtZero: true,
          suggestedMax: 100,
          ticks: {
            color: isDarkMode ? "#cbd5e1" : "#475569",
            callback: (value: string | number) => `${value}`,
            font: {
              size: 12,
            },
          },
          grid: {
            color: "rgba(148, 163, 184, 0.25)",
          },
        },
      },
      interaction: {
        mode: "nearest" as const,
        intersect: false,
      },
    }),
    [text.placeSheet, trendTab, isDarkMode]
  );

  return (
    <section className="border-t border-brand-100 pt-5 dark:border-brand-400/20">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-bold text-brand-900 dark:text-brand-100">
          {text.placeSheet.trendTitle}
        </p>
        <div className="inline-flex rounded-full border border-brand-200 bg-brand-50 p-1 dark:border-brand-400/30 dark:bg-slate-950/45">
          <button
            type="button"
            aria-pressed={trendTab === "weekly"}
            onClick={() => setTrendTab("weekly")}
            className={`min-h-10 rounded-full px-3 py-1 text-[13px] font-semibold ${
              trendTab === "weekly"
                ? "bg-brand-800 text-white dark:bg-brand-700 shadow-sm"
                : "text-brand-700 dark:text-brand-200"
            }`}
          >
            {text.placeSheet.weekly}
          </button>
          <button
            type="button"
            aria-pressed={trendTab === "monthly"}
            onClick={() => setTrendTab("monthly")}
            className={`min-h-10 rounded-full px-3 py-1 text-[13px] font-semibold ${
              trendTab === "monthly"
                ? "bg-brand-800 text-white dark:bg-brand-700 shadow-sm"
                : "text-brand-700 dark:text-brand-200"
            }`}
          >
            {text.placeSheet.monthly}
          </button>
        </div>
      </div>

      <div className="py-2">
        {isLoading ? (
          <TrendChartSkeleton />
        ) : activeTrendPoints.length > 0 ? (
          <div className="h-44 w-full">
            <Line data={trendChartData} options={trendChartOptions} />
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-300">
            <LuChartColumn className="mb-2 text-lg text-brand-500" />
            <p>
              {errorMessage ??
                (isTouristAttraction
                  ? text.placeSheet.touristTrendEmpty
                  : text.placeSheet.nonTouristTrendEmpty)}
            </p>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">
        {text.placeSheet.trendDescription}
      </p>
    </section>
  );
}

export default PlaceTrendChart;
