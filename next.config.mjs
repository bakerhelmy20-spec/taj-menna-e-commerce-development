/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    agentUpgrade: 'security',
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  optimizePackageImports: ['lucide-react', 'recharts'],
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    deviceSizes: [360, 640, 750, 828, 1080, 1200, 1440, 1920],
    imageSizes: [48, 96, 128, 256, 384, 640],
    qualities: [75, 80, 95],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'kazkeonarfkcnhwjosdz.supabase.co',
        pathname: '/storage/v1/object/public/product-images/**',
        search: '',
      },
      {
        protocol: 'https',
        hostname: 'hebbkx1anhila5yf.public.blob.vercel-storage.com',
        search: '',
      },
      {
        protocol: 'https',
        hostname: 'i.ibb.co',
        search: '',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        search: '',
      },
    ],
  },
  async headers() {
    return [{ source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'Strict-Transport-Security', value: 'max-age=63072000' }, { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self)' }] }]
  },
}

export default nextConfig
