import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const server = {
  host: '0.0.0.0',
  allowedHosts: ['.e2b.app'],
  proxy: {
    '/__voxelcraft': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/__voxelcraft/, ''),
    },
  },
}

export default defineConfig({
  base: './',
  plugins: [react()],
  server,
  preview: server,
})
