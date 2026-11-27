import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [
      vue(),
      /**
       * Element Plus 按需加载：模板里直接写 <el-xxx> 时自动引入对应组件与样式，
       * 避免整库进入首屏包体；声明文件输出到 src 下，vue-tsc 才能识别这些全局组件。
       * 该插件只在编译期生效，不改变运行时行为。
       */
      Components({
        resolvers: [ElementPlusResolver({ importStyle: 'css' })],
        dts: 'src/components.d.ts',
      }),
    ],
    server: {
      /**
       * 显式绑定 IPv4 回环地址。
       *
       * Vite 默认 host 为 localhost，在 Windows 上可能只解析并监听 IPv6 的 [::1]，
       * 而浏览器或代理优先走 127.0.0.1，表现为服务已启动却“无法访问”。
       * 固定为 127.0.0.1 后地址与浏览器访问方式一致；需要局域网访问时再改为 true。
       */
      host: '127.0.0.1',
      proxy: {
        '/api': {
          target: env.VITE_GATEWAY_URL || 'http://127.0.0.1:9090',
          changeOrigin: true,
        },
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
