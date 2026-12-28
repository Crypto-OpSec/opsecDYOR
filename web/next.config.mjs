/** @type {import('next').NextConfig} */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
];

const nextConfig = {
  reactStrictMode: true,
  // Zero-downtime deploys: deploy/web-build.sh builds into .next-build while the
  // running server keeps serving .next, then swaps and restarts (see DEPLOY.md).
  // `next start` must run WITHOUT this variable so it serves the swapped-in .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,            // no "X-Powered-By: Next.js"
  compress: true,
  async headers() {
    // /embed/<id> is the one route other sites may frame (it sets its own
    // frame-ancestors CSP); everything else stays SAMEORIGIN.
    const NO_FRAME = SECURITY_HEADERS;
    const FRAMEABLE = SECURITY_HEADERS.filter((h) => h.key !== "X-Frame-Options");
    return [
      { source: "/((?!embed/).*)", headers: NO_FRAME },
      { source: "/embed/:id", headers: FRAMEABLE },
    ];
  },
};
export default nextConfig;
