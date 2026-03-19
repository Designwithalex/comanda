import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'fjcdthfhsgqctvvziqoo.supabase.co' },
      { protocol: 'https', hostname: 'image.thum.io' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
    ]
  }
};

export default nextConfig;
