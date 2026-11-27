<template>
  <div class="ops-toast-host" aria-live="polite" aria-atomic="false">
    <TransitionGroup name="ops-toast">
      <div
        v-for="item in messages"
        :key="item.id"
        class="ops-toast"
        :class="`ops-toast--${item.kind}`"
        role="status"
      >
        <span class="ops-toast__mark" aria-hidden="true"></span>
        <span>{{ item.message }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
import { useToasts } from '../admin/feedback.ts'

/**
 * 全局轻提示容器：订阅 feedback 的消息队列并按到达顺序渲染。
 * aria-live="polite" 让读屏器在不打断当前朗读的前提下播报操作结果；
 * 容器只展示瞬时反馈，关键错误仍由页面或对话框给出可恢复的说明。
 */
const messages = useToasts()
</script>
