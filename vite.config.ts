import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 빌드 결과를 index.html 한 파일로 묶어 더블클릭으로도 열 수 있게 한다.
export default defineConfig({ base: './', assetsInclude: ['**/*.bin'], plugins: [viteSingleFile()] });
