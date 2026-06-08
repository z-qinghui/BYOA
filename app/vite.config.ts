import path from "path"
import { createRequire } from 'node:module'
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { inspectAttr } from 'plugin-inspect-react-code'

const require = createRequire(import.meta.url)

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    inspectAttr(),
    react(),
    {
      name: 'express-backend',
      configureServer(server) {
        const { app } = require('./server/server.js')
        server.middlewares.use(app)
        console.log('[vite] Express backend mounted')
      },
    },
  ],
  server: {
    port: 5173,
    host: '0.0.0.0',  // Listen on all interfaces (IPv4 + IPv6) so Python agent can connect
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
