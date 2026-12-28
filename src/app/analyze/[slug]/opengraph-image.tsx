import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Writing Voice Analysis — Sand & Ember";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// DW-01 fix 2: no Voice Analyzer result is shown on a share picture. Every
// address gets the same default card, and no database row is read here.
export default async function Image() {
  // Edge/dynamic route (runs per-request, never at build) — a transient fetch
  // failure here fails only one OG image, not the build, so the network fetch
  // is fine. The build-time prerendered OG routes use the bundled local font.
  const fontData = await fetch(
    "https://fonts.gstatic.com/s/spacegrotesk/v22/V8mQoQDjQSkFtoMM3T6r8E7mF71Q-gOoraIAEj4PVksj.ttf"
  ).then((res) => res.arrayBuffer());

  const fontConfig = {
    fonts: [{ name: "Space Grotesk", data: fontData, weight: 700 as const, style: "normal" as const }],
  };

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#faf8f4",
          color: "#1c1a17",
          fontSize: 48,
          fontFamily: "'Space Grotesk', sans-serif",
        }}
      >
        Writing Voice Analysis — Sand &amp; Ember
      </div>
    ),
    { ...size, ...fontConfig }
  );
}
