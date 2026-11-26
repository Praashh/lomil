/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  serverExternalPackages: ["@repo/schemas"],
  transpilePackages: ["@repo/schemas"],
};

export default nextConfig;
