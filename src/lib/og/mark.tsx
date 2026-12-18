/**
 * The approved double-struck D on its ember plate, for the dynamic OG cards.
 * Geometry is copied exactly from the masthead in src/app/opengraph-image.tsx
 * and src/components/Logo.tsx. Change them in the same commit.
 */
const D_PATH =
  "M8 8 H16.2 A8.4 8.4 0 0 1 16.2 24.8 H8 Z M12.6 12.2 H15.8 A4.2 4.2 0 0 1 15.8 20.8 H12.6 Z";

export function OgMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ marginRight: 12 }}>
      <rect width="32" height="32" rx="7.5" fill="#c2410c" />
      <path
        d={D_PATH}
        fill="#1c1a17"
        fillOpacity="0.55"
        fillRule="evenodd"
        transform="translate(4.6,-1.4)"
      />
      <path d={D_PATH} fill="#faf8f4" fillRule="evenodd" />
    </svg>
  );
}
