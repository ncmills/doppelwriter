// Display-only name overrides. The data name stays as-is because it is also the
// slug and photo key (e.g. "Brene Brown" -> brene-brown).
const DISPLAY_NAMES: Record<string, string> = {
  "Brene Brown": "Brené Brown",
};

export function displayName(name: string): string {
  return DISPLAY_NAMES[name] ?? name;
}
