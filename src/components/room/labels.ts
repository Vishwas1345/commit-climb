// Words and pictures drawn on a canvas, to hang in the room.
import * as THREE from "three";

type Draw = (pen: CanvasRenderingContext2D, width: number, height: number) => void;

export function picture(width: number, height: number, draw: Draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d")!;
  draw(pen, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export const font = (size: number) => `600 ${size}px Fredoka, system-ui, sans-serif`;

/** Largest size up to `most` at which the text fits on one line. */
export function fit(pen: CanvasRenderingContext2D, text: string, width: number, most: number) {
  pen.font = font(most);
  const size = Math.min(most, (most * width) / Math.max(1, pen.measureText(text).width));
  pen.font = font(size);
  return size;
}

/** At most `rows` centred lines; what does not fit ends in an ellipsis. */
export function wrapText(pen: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, rows: number) {
  pen.font = font(size);
  const lines: string[] = [""];
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && pen.measureText(`${last} ${word}`).width > width) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  const shown = lines.slice(0, rows);
  if (lines.length > rows) shown[rows - 1] += "…";
  shown.forEach((line, i) => pen.fillText(line, x, y + (i - (shown.length - 1) / 2) * size * 1.15, width));
}

/** Text as a glowing tube. */
export function neon(text: string, colour: string) {
  return picture(1536, 320, (pen, w, h) => {
    const size = fit(pen, text, w * 0.88, 210);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    pen.shadowColor = colour;
    pen.strokeStyle = colour;
    for (const blur of [60, 28]) {
      pen.shadowBlur = blur;
      pen.lineWidth = size * 0.09;
      pen.strokeText(text, w / 2, h / 2);
    }
    pen.shadowBlur = 0;
    pen.fillStyle = "#fffbe9";
    pen.fillText(text, w / 2, h / 2);
  });
}
