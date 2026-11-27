<script setup lang="ts">
import { RouterView } from 'vue-router'
// 中文语言包决定分页、日期、空状态等内置文案；管理端面向国内运营人员，固定使用简体中文。
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import ToastHost from './components/ToastHost.vue'
</script>

<template>
  <!-- ElConfigProvider 由 unplugin-vue-components 按需引入，负责向全部子组件下发中文语言包 -->
  <el-config-provider :locale="zhCn">
    <RouterView />
  </el-config-provider>
  <div class="ops-toast-layer operations-theme">
    <ToastHost />
  </div>
</template>
