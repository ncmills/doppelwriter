import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // /writers has no route: the auth middleware sent it to /login. Point it at the public index.
      { source: "/writers", destination: "/write-like", permanent: false },
      // D9 (ANSWERS-1218-F): essay slug renamed; old address 301s to the new one.
      { source: "/blog/write-a-essay-for-me", destination: "/blog/write-an-essay-for-me", permanent: true },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.doppelwriter.com" }],
        destination: "https://doppelwriter.com/:path*",
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "upload.wikimedia.org",
      },
    ],
  },
  async headers() {
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.posthog.com https://vercel.live https://va.vercel-scripts.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self'",
      "connect-src 'self' https://*.posthog.com https://vercel.live https://*.neon.tech https://api.anthropic.com",
      "frame-ancestors 'none'",
    ].join("; ");

    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          // HSTS — preload-eligible (max-age >= 31536000, includeSubDomains, preload).
          // After this ships, submit doppelwriter.com at https://hstspreload.org
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
};

export default nextConfig;
