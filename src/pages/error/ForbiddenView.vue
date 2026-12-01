<template>
  <!-- 403 页：路由守卫判定角色无权访问时进入；服务端仍会对每个接口再次校验。 -->
  <main class="state-page">
    <span class="state-code">403</span>
    <h1>当前账号无权访问该页面</h1>
    <p>管理端页面按岗位开放。若这是工作职责所需，请联系系统管理员调整账号角色。</p>
    <button
      class="submit-button state-action"
      type="button"
      @click="router.replace({ name: 'home' })"
    >
      返回工作台
    </button>
  </main>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
</script>
