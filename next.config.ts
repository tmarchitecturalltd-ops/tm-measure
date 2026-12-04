import type { NextConfig } from "next";

const isCapacitorExport = process.env.CAPACITOR === "1";

/**
 * A static export for hosting, as distinct from the Capacitor one.
 *
 * Cloudflare Pages serves files, not a Node server, so the site has
 * to be exported. The Capacitor flag could not be reused for it:
 * that flag also swaps the root route to AppHome, which would put
 * the phone's start screen on the web and lose the links to the
 * tools. Two different questions, two different flags.
 */
const isStaticExport = isCapacitorExport || process.env.STATIC_EXPORT === "1";
const isDev = process.env.NODE_ENV !== "production";

/*
 * A visible build stamp.
 *
 * Several rounds were lost to downloading a DXF from a build that
 * had not deployed yet and reasoning about the code from its file
 * size. The page now says which build it is, so that question is
 * answered by looking.
 */
process.env.NEXT_PUBLIC_BUILD_ID =
  process.env.NEXT_PUBLIC_BUILD_ID ||
  new Date().toISOString().slice(0, 16).replace("T", " ");

const nextConfig: NextConfig = {
  output: isStaticExport ? "export" : undefined,
  images: { unoptimized: isStaticExport },
  // Phone testing goes through a Cloudflare quick tunnel. Without listing
  // that origin the dev server rejects its requests for internal assets and
  // the hot-reload socket, so the page arrives as server-rendered HTML that
  // never hydrates — every button dead, no error shown.
  // Also covers reaching the dev server directly over Wi-Fi by the
  // laptop's LAN address (npm run dev:lan), which avoids needing a
  // tunnel installed at all.
  allowedDevOrigins: [
    "*.trycloudflare.com",
    "192.168.*.*",
    "10.*.*.*",
    // Private range is 172.16–172.31, so match the whole 172 block
    // rather than listing sixteen separate patterns.
    "172.*.*.*",
  ],
  /*
   * Hide the Next.js dev badge.
   *
   * It is dev-only and never ships, but it sits bottom-right over the
   * guided screens, and when the person reviewing a layout on a phone
   * asks about "the N logo" it has already cost more than it is worth.
   */
  devIndicators: false,
  transpilePackages: [
    "@tm-designs/measure-core",
    "@tm-designs/capacitor-roomplan",
  ],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              // Google Fonts serves the Material Symbols stylesheet; without
              // it every icon falls back to its raw glyph name.
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' data: https://fonts.gstatic.com",
              // Marketing photography is hosted on Pexels and Unsplash.
              // Blocking it left the hero and carousel as empty boxes, which
              // also collapsed the surrounding layout.
              "img-src 'self' data: blob: https://images.pexels.com https://images.unsplash.com",
              // Voice memos are held as blob: URLs from MediaRecorder. Without
              // an explicit media-src these fall back to default-src 'self',
              // so a memo records successfully and then refuses to play —
              // the <audio> element just shows "Error".
              "media-src 'self' blob: data:",
              // The dev server needs its HMR socket and blob workers. Safari
              // enforces CSP far more strictly than Chrome and will refuse
              // the whole dev runtime — leaving the page as dead server-side
              // HTML with no hydration — so widen these outside production.
              isDev
                ? "connect-src 'self' https: ws: wss: blob:"
                : "connect-src 'self' https:",
              ...(isDev ? ["worker-src 'self' blob:"] : []),
              "frame-ancestors 'none'",
            ].join("; "),
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Camera is needed for corner-tap / auto-scan as well as the
          // photo capture flow; microphone for per-room voice memos.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
