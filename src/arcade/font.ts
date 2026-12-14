/** 3x5 pixel font, drawn with fillRect at art resolution. Uppercase, digits and a little punctuation. */
const G: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101110100110101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100110101010', '7': '111001010010010', '8': '010101010101010',
  '9': '010101011001110', ' ': '000000000000000', ':': '000010000010000', '-': '000000111000000', '!': '010010010000010',
  '.': '000000000000010', '%': '101001010100101', '/': '001001010100100', '+': '000010111010000', x: '000101010101000',
};

/** Draw `text` at (x, y) with pixel size `s`. Returns the width drawn. */
export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, s = 1, shadow = true): number {
  const glyphs = text.split('');
  const draw = (ox: number, oy: number, c: string) => {
    ctx.fillStyle = c;
    glyphs.forEach((ch, k) => {
      const g = G[ch] ?? G[ch.toUpperCase()] ?? G[' ']!;
      for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(ox + (k * 4 + (i % 3)) * s, oy + Math.floor(i / 3) * s, s, s);
    });
  };
  if (shadow) draw(x + s, y + s, '#141216');
  draw(x, y, color);
  return glyphs.length * 4 * s - s;
}

export const textWidth = (text: string, s = 1) => text.length * 4 * s - s;
