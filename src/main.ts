import './assets/main.css'
// 组件库主题桥接必须排在业务样式之后，保证 CSS 变量覆盖到 Element Plus 默认值。
import './assets/element-plus.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
