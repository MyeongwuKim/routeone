import type { TravelCardDraft, TravelCardStyle } from "../models/travelCard";
import type { TravelCardFrame } from "../utils/travelCardPhotoLayout";

export type CardPalette = { paper: string; ink: string; accent: string; tint: string };
type Context = CanvasRenderingContext2D;

/** 하루 카드의 제호와 테두리를 그린다. 사진과 방문 목록은 제호 아래에서 시작한다. */
export function drawCardArtwork(ctx: Context, style: TravelCardStyle, colors: CardPalette, draft: TravelCardDraft) {
  const { ink, accent, tint, paper } = colors;
  const day = draft.dayIndex === undefined ? "MASIL" : `DAY ${String(draft.dayIndex).padStart(2, "0")}`;
  ctx.save();
  ctx.fillStyle = ink;
  ctx.strokeStyle = accent;
  if (style === "journal") {
    ctx.font = "italic bold 76px Georgia, serif";
    ctx.fillText(day, 80, 126);
    ctx.textAlign = "right";
    ctx.font = '700 36px "Pretendard", sans-serif';
    ctx.fillText(document.documentElement?.lang === "en" ? "Travel journal" : "여행 일지", 998, 122);
    ctx.fillRect(80, 150, 920, 3);
    ctx.fillStyle = accent;
    ctx.fillRect(80, 148, 110, 7);
  } else if (style === "blocks") {
    ctx.fillStyle = accent;
    ctx.fillRect(80, 64, 920, 90);
    ctx.fillStyle = tint;
    ctx.fillRect(80, 54, 920, 88);
    ctx.fillStyle = ink;
    ctx.font = "bold 48px sans-serif";
    ctx.fillText(day, 110, 116);
    for (let i = 0; i < 5; i++) {
      const x = 624 + i * 70;
      ctx.fillStyle = [accent, "#edb645", "#52a6a1", "#ed7954", ink][i];
      ctx.fillRect(x, 82, 58, 44);
      ctx.fillRect(x + 15, 71, 28, 12);
    }
  } else if (style === "pixel") {
    ctx.fillStyle = "#16213a";
    ctx.fillRect(28, 28, 1024, 956);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#677ea1";
    ctx.strokeRect(44, 44, 992, 924);
    ctx.fillStyle = "#a5ffc7";
    ctx.font = "bold 46px monospace";
    ctx.fillText(`> ${day} / STAGE CLEAR`, 80, 133, 650);
    const heart = ["0110110","1111111","1111111","0111110","0011100","0001000"];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 2 ? "#ffcc77" : "#ff7183";
      heart.forEach((row, y) => Array.from(row).forEach((bit, x) => {
        if (bit === "1") ctx.fillRect(786 + i * 76 + x * 8, 92 + y * 8, 8, 8);
      }));
    }
  } else if (style === "fantasy") {
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#ab854c";
    ctx.strokeRect(34, 34, 1012, 962);
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 46, 988, 938);
    ctx.textAlign = "center";
    ctx.font = "bold italic 45px Georgia, serif";
    ctx.fillText(`The Traveler’s Quest  ·  ${day}`, 540, 124, 710);
    for (const x of [124, 956]) {
      ctx.save();
      ctx.translate(x, 105);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, -42);
        ctx.lineTo(9, 0);
        ctx.lineTo(-9, 0);
        ctx.fillStyle = i % 2 ? "#ab854c" : ink;
        ctx.fill();
      }
      ctx.fillStyle = paper;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** 각 사진 바깥 여백에만 테마별 액자를 더해 크롭 구도를 보존한다. */
export function drawCardMount(ctx: Context, style: TravelCardStyle, frame: TravelCardFrame, index: number) {
  const { x, y, width, height } = frame;
  ctx.save();
  if (style === "blocks") {
    ctx.fillStyle = ["#efb84c", "#68aba9", "#e68764", "#889eca"][index];
    ctx.fillRect(x - 10, y - 10, width + 20, height + 24);
  } else if (style === "pixel" || style === "fantasy") {
    ctx.strokeStyle = style === "pixel" ? "#97afcf" : "#ab854c";
    ctx.lineWidth = 4;
    ctx.strokeRect(x - 4, y - 4, width + 8, height + 8);
  }
  ctx.restore();
}
