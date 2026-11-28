/** @type {import('next').NextConfig} */
const nextConfig = {
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'ecomv2.kivugreen.cd',
            },
            {
                protocol: 'https',
                hostname: 'ecom-test.kivugreen.cd',
            },
        ],
    },
    // Optimisation pour éviter ChunkLoadError
    experimental: {
        optimizePackageImports: [
            'lucide-react',
            '@radix-ui/react-icons',
            '@ant-design/icons',
            '@mui/icons-material',
            '@mui/material',
            'react-icons',
        ],
    },
    webpack: (config, { dev, isServer }) => {
        if (dev && !isServer) {
            // Augmenter le timeout de chargement des chunks en développement
            config.output.chunkLoadTimeout = 60000;
        }

        return config;
    },
};

export default nextConfig;
