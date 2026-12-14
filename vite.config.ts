import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import { version } from './package.json';

function releaseInfo(): Plugin {
  const source = JSON.stringify({ version });
  return {
    name: 'minlab-version',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source });
    },
  };
}

export default defineConfig(({ command }) => {
  return {
    // GitHub Pages 배포 시 저장소 이름('/MinLab/')을 base 경로로 설정하고,
    // 로컬 및 개발 환경에서는 루트('/')를 유지하여 미리보기가 정상 작동하도록 설정
    base: command === 'build' ? '/MinLab/' : '/',
    plugins: [react(), tailwindcss(), releaseInfo()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // DISABLE_HMR=true 이면 HMR을 끕니다(파일 감시로 화면이 깜빡일 때).
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
