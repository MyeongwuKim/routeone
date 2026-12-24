/** 사진이 없는 페이지는 세로 경로로, 사진과 함께 담을 때는 두 열로 방문지를 배치한다. */
import type { RoutePosterThemeInput } from "../../models/routePosterTheme";
import { posterLabels } from "./renderDayJournal";
import { escapePosterText as xml, fitPosterText } from "./routePosterSvgParts";

/** 사진 영역과 겹치지 않도록 방문 수에 맞춰 확보한 공간 안에서 행을 나눈다. */
export function renderPosterVisits(input: RoutePosterThemeInput, height: number) {
  const { visits, themeId, items } = input;
  if (!visits.length) return "";
  const compact = items.length > 0;
  const dark = themeId === "pixel" || themeId === "film";
  const ink = dark ? "#fffefa" : "#123f34";
  const muted = dark ? "#d2dfdc" : "#476457";
  const surface = themeId === "pixel" ? "#344159" : dark ? "#24332f" : "#fffefa";
  const accent = dark ? "#506760" : "#dbeadf";
  const { itinerary, other } = posterLabels(input);
  const y = 1092 - height;
  const columns = compact && visits.length > 1 ? 2 : 1;
  const rows = Math.ceil(visits.length / columns);
  const step = Math.min(225, (height - 76) / rows);
  const single = !compact && rows === 1;
  const first = single ? y + 586 : y + 66 + (height - 76 - step * (rows - 1)) / 2;
  const size = compact ? 34 : rows === 1 ? 54 : 43;
  const width = columns === 2 ? 364 : 770;
  const layout = rows === 1 ? "single" : "itinerary";
  return `<g ${compact ? 'data-visits="compact"' : `data-no-photo-layout="${layout}"`} fill="${ink}">
    <rect x="84" y="${y}" width="912" height="${height}" fill="${surface}"/>
    <text x="110" y="${y + 45}" font-size="31" font-weight="700">${compact ? other : itinerary}</text>
    ${!compact ? `<path d="M110 ${y + 78}H970 M146 ${first}v${step * (rows - 1)}" stroke="${muted}" stroke-width="2" opacity=".55"/>` : ""}
    ${single ? `<g transform="translate(110 466)">
      <rect width="860" height="354" fill="${accent}"/>
      <circle cx="624" cy="99" r="52" fill="#e99b73"/>
      <path d="M0 244Q116 205 216 118T431 147T676 183T860 97V354H0Z" fill="#83a79b"/>
      <path d="M0 162Q122 129 275 224T576 240T860 198V354H0Z" fill="#396859"/>
      <path d="M0 283Q159 215 339 274T644 278T860 246V354H0Z" fill="#123f34"/>
      <path d="M468 248C356 289 628 276 439 354H350C604 270 346 304 468 248" fill="#fff2cb"/>
    </g>` : ""}
    ${visits.map((stop, i) => {
      const x = compact ? 134 + (i % columns) * 442 : 146;
      const cy = first + Math.floor(i / columns) * step;
      const labelX = x + (compact ? 37 : 54);
      const subtitle = stop.subtitle && (!compact || step >= 78);
      const baseline = cy + (subtitle ? -2 : size * 0.34);
      return `<circle cx="${x}" cy="${cy}" r="${compact ? 24 : 33}" fill="${accent}"/>
        <text x="${x}" y="${cy + 8}" font-size="24" font-weight="700" text-anchor="middle">${stop.order ?? items.length + i + 1}</text>
        <text x="${labelX}" y="${baseline}" font-size="${size}" font-weight="800">${xml(fitPosterText(stop.title, width / size))}</text>
        ${subtitle ? `<text x="${labelX}" y="${cy + (compact ? 29 : 38)}" font-size="${compact ? 24 : 28}" fill="${muted}">${xml(fitPosterText(stop.subtitle, width / (compact ? 24 : 28)))}</text>` : ""}`;
    }).join("")}
  </g>`;
}
