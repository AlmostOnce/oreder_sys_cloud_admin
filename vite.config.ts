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
      /**
       * 固定端口 5173，不再让它自动顺延。
       *
       * 端口分工：管理端独占 5173；学生端对外统一走 Nginx 的 8088（托管 H5 构建产物并反向
       * 代理 /api），HBuilderX 的浏览器预览端口不参与分工。Gateway 的跨域来源白名单是精确
       * 匹配的，端口一变，浏览器发出的 POST 就被 CORS 处理器拒绝成 403 空响应体，界面只显示
       * 「当前账号没有执行此操作的权限」，从账号、密码、角色上都查不出原因。strictPort 让
       * 端口被占用时直接启动失败，好过静默换端口后出现这类无法定位的登录失败。
       */
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': {
          target: env.VITE_GATEWAY_URL || 'http://127.0.0.1:9090',
          changeOrigin: true,
          // 通知中心走 /api/notifications/ws；开发服务器必须转发 Upgrade 请求，
          // 否则浏览器会停留在 101 之前，页面只能靠轮询兜底。
          ws: true,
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
