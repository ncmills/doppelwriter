// Index math for the writer carousel window. The window wraps past the end of
// the list, so the last page can show e.g. 8,0,1,2 (1-based: 9, 1-3).

export function windowIndices(start: number, size: number, total: number): number[] {
  return Array.from({ length: size }, (_, k) => (start + k) % total);
}

// Label for a page's window, 1-based, with wrapped runs split out:
// start 0, size 4, total 9 -> "1–4"; start 8 -> "9–9, 1–3".
export function windowLabel(start: number, size: number, total: number): string {
  const runs: Array<[number, number]> = [];
  for (const idx of windowIndices(start, size, total)) {
    const n = idx + 1;
    const last = runs[runs.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => `${a}–${b}`).join(", ");
}
