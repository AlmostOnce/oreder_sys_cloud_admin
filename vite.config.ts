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
       * 监听所有网卡，允许同一局域网内的其他设备访问开发服务器。
       *
       * 只绑定 127.0.0.1 时，手机或其他电脑无法访问；
       * 设为 true 后 Vite 会同时监听 IPv4/IPv6 的 0.0.0.0 与 ::，并在启动日志打印 Network 地址。
       * 首次启动时 Windows 防火墙可能弹窗，需要允许 Node.js 的入站访问。
       * 仅用于本地开发，不要把该端口暴露到公网。
       */
      host: true,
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
