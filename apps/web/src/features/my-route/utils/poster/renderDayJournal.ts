/** 하루 카드의 표지와 사진·목록에 흩어진 방문 번호를 순서대로 잇는 하단 경로를 그린다. */
import type { RoutePosterThemeInput } from "../../models/routePosterTheme";
import { escapePosterText as xml, fitPosterText } from "./routePosterSvgParts";

const INK = "#123f34";


/** 앱이 적용한 언어를 따르며 외부에서 출력 언어를 지정할 수도 있다. */
export function posterLabels(input: RoutePosterThemeInput) {
  const en = (input.language ?? (typeof document === "undefined" ? "ko" : document.documentElement.lang)) === "en";
  const places = en ? `${input.stopCount} ${input.stopCount === 1 ? "place" : "places"} visited` : `${input.stopCount}곳 방문`;
  const photos = en ? `${input.photoCount} ${input.photoCount === 1 ? "photo" : "photos"}` : `사진 ${input.photoCount}장`;
  return { en, places, photos, itinerary: en ? "Itinerary" : "방문 순서", other: en ? "Other stops" : "함께 들른 곳" };
}

function renderRoute(input: RoutePosterThemeInput, ink: string, accent: string) {
  const stops = [...input.items, ...input.visits].map((stop, i) => stop.order ?? i + 1).sort((a,b) => a - b);
  const step = Math.min(112, 840 / Math.max(1, stops.length - 1));
  const start = 540 - step * (stops.length - 1) / 2;
  return `<g data-route="stops" fill="${ink}">
    <path d="M84 1160H996" stroke="${ink}" stroke-width="2" opacity=".35"/>
    ${stops.map((order, i) => {
      const x = start + step * i;
      return `<circle cx="${x}" cy="1160" r="30" fill="${accent}"/>
        <text x="${x}" y="1169" text-anchor="middle" font-size="25" font-weight="700" fill="${ink}">${String(order).padStart(2, "0")}</text>`;
    }).join("")}
  </g>`;
}

/** 매거진은 제호와 판선, 필름은 천공, 엽서는 산과 해가 담긴 우표로 구분한다. */
export function renderDayJournalHeader(input: RoutePosterThemeInput) {
  const { en, places, photos } = posterLabels(input);
  const { themeId, dayIndex, dateLabel } = input;
  const day = `DAY ${String(dayIndex).padStart(2, "0")}`;
  const date = xml(fitPosterText(dateLabel || day, 10));
  const title = xml(fitPosterText(input.title, 15));
  const film = themeId === "film";
  const ink = film ? "#fff6df" : INK;
  const accent = film ? "#40504b" : "#d7e6da";
  const meta = dateLabel ? `${day}  ·  ${date}` : day;
  const footer = `${renderRoute(input, ink, accent)}
    <text x="84" y="1260" font-size="32" font-weight="700">Masil</text>
    <text x="996" y="1260" text-anchor="end" font-size="30" font-weight="600">${places}${input.photoCount ? `  ·  ${photos}` : ""}</text>`;
  let header: string;
  if (themeId === "magazine") {
    header = `<text x="78" y="160" style="font-family:Georgia,serif" font-size="138" font-weight="700" letter-spacing="-7">Masil</text>
      <text x="996" y="101" text-anchor="end" font-size="30" font-weight="700" letter-spacing="3">${en ? "TRAVEL MAGAZINE" : "여행 매거진"}</text>
      <text x="996" y="155" text-anchor="end" font-size="30">${meta}</text>
      <path d="M84 188H996" stroke="${ink}" stroke-width="6"/>
      <text x="84" y="273" font-size="60" font-weight="800">${title}</text>`;
  } else if (film) {
    header = `<defs><pattern id="sprocket" width="60" height="48" patternUnits="userSpaceOnUse"><rect x="14" y="12" width="32" height="22" rx="5" fill="#ece4cf"/></pattern></defs>
      <path d="M0 0H1080V48H0Z M0 1296H1080V1344H0Z" fill="url(#sprocket)"/>
      <text x="84" y="138" font-size="30" letter-spacing="4" font-weight="700" fill="#ffbc73">MASIL  /  35 MM</text>
      <text x="996" y="138" font-size="30" text-anchor="end">${meta}</text>
      <text x="84" y="242" font-size="58" font-weight="700">${title}</text>
      <path d="M84 284H996" stroke="#ffbc73" stroke-width="2"/>`;
  } else if (themeId === "postcard") {
    header = `<rect x="30" y="30" width="1020" height="1290" fill="none" stroke="${ink}" stroke-width="9" stroke-dasharray="34 22"/>
      <g transform="translate(895 165) rotate(8)" data-stamp="masil">
        <rect x="-77" y="-93" width="154" height="186" fill="#fffefa" stroke="#fffefa" stroke-width="10" stroke-dasharray="9 6"/>
        <rect x="-67" y="-83" width="134" height="128" fill="#d2e5dc"/>
        <circle cx="22" cy="-40" r="22" fill="#cc6645"/>
        <path d="M-67 5L-22-38 21 9 46-12 67 8V45H-67Z"/>
        <text y="77" text-anchor="middle" font-size="23" letter-spacing="4">MASIL</text>
      </g>
      <text x="84" y="112" font-size="31" letter-spacing="4" fill="#954830">${en ? "POSTCARD" : "여행 엽서"}</text>
      <text x="84" y="195" font-size="52" font-weight="700">${xml(fitPosterText(input.title, 13))}</text>
      <text x="84" y="259" font-size="31">${meta}</text>`;
  } else if (themeId === "polaroid") {
    header = `<text x="540" y="103" text-anchor="middle" font-size="30" letter-spacing="4">${en ? "SNAPSHOTS" : "하루의 순간들"}</text>
      <text x="540" y="194" text-anchor="middle" font-size="58" font-weight="800">${title}</text>
      <text x="540" y="258" text-anchor="middle" font-size="32">${meta}</text>`;
  } else {
    header = `<text x="84" y="185" font-size="${date.length > 7 ? 58 : 96}" font-weight="800" letter-spacing="-3">${date}</text>
      <text x="996" y="120" text-anchor="end" font-size="32" font-weight="700">${en ? "Travel journal" : "여행 일지"}</text>
      ${dateLabel ? `<text x="996" y="180" text-anchor="end" font-size="30">${day}</text>` : ""}
      <text x="84" y="253" font-size="40" font-weight="700">${xml(fitPosterText(input.title, 22))}</text>
      <path d="M84 288H996" stroke="${ink}" stroke-width="2"/>`;
  }
  return `<g fill="${ink}">${header}${footer}</g>`;
}
