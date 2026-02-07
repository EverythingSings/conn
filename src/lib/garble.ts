const CORRUPTION_GLYPHS = [
  "\u2588", "\u2591", "\u2592", "\u2593", "\u2580", "\u2584",
  "\u0300", "\u0301", "\u0302", "\u0303", "\u0304", "\u0305",
  "\u0306", "\u0307", "\u0308", "\u0309", "\u030A", "\u030B",
];

/** Corrupt text based on coherence level. Lower coherence = more corruption. */
export function garbleText(text: string, coherence: number): string {
  if (coherence >= 50) return text;

  const intensity = (50 - coherence) / 50; // 0-1
  const chars = text.split("");

  for (let i = 0; i < chars.length; i++) {
    // Use deterministic-ish corruption based on char position + coherence
    const seed = (i * 31 + Math.floor(coherence * 7)) % 100;
    const threshold = intensity * 30; // up to 30% of chars corrupted

    if (seed < threshold && chars[i] !== " ") {
      const glyphIdx = (i * 13 + Math.floor(coherence)) % CORRUPTION_GLYPHS.length;
      chars[i] = CORRUPTION_GLYPHS[glyphIdx];
    }
  }

  return chars.join("");
}
