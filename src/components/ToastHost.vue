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

<style scoped>
/* 组件私有样式：仅作用于本组件，公共样式保留在 src/assets 中。 */
.ops-toast-host {
  position: fixed;
  z-index: 100;
  top: 16px;
  right: 16px;
  display: grid;
  width: min(380px, calc(100vw - 32px));
  gap: 8px;
  pointer-events: none;
}

.ops-toast {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-card);
  color: var(--ops-ink);
  background: var(--ops-surface);
  box-shadow: var(--ops-shadow-panel);
  font-size: 12px;
  line-height: 1.6;
}

.ops-toast--success .ops-toast__mark {
  border-color: var(--ops-success);
  background: var(--ops-success);
}

.ops-toast--info .ops-toast__mark {
  border-color: var(--ops-primary);
  background: var(--ops-primary);
}

.ops-toast-enter-active,
.ops-toast-leave-active,
.ops-toast-move {
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}

.ops-toast-enter-from,
.ops-toast-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
