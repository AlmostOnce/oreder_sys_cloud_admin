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
/*
 * 位置搬 Ant / Arco 的 message：顶部居中，而不是右侧角落。
 * 居中一条窄列让提示处在视线正上方，连续出现时向下堆叠，不遮挡页面主内容区。
 */
.ops-toast-host {
  position: fixed;
  z-index: 100;
  top: 20px;
  left: 50%;
  display: grid;
  width: min(420px, calc(100vw - 32px));
  gap: 8px;
  transform: translateX(-50%);
  pointer-events: none;
}

.ops-toast {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-popover);
  color: var(--ops-ink);
  background: var(--ops-glass-strong);
  box-shadow: var(--ops-shadow-float);
  font-size: 12px;
  line-height: 1.6;
  /* 提示条压在内容之上，毛玻璃让它看起来像贴在页面前的一层薄片 */
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
}

.ops-toast--success .ops-toast__mark {
  border-color: var(--ops-success);
  background: var(--ops-success);
}

.ops-toast--info .ops-toast__mark {
  border-color: var(--ops-primary);
  background: var(--ops-primary);
}

.ops-toast--error .ops-toast__mark {
  border-color: var(--ops-danger, #d92d20);
  background: var(--ops-danger, #d92d20);
}

/* 进场从上方落下并放大到 1，离场原路退回；曲线与其它浮层保持一致。 */
.ops-toast-enter-active,
.ops-toast-leave-active,
.ops-toast-move {
  transition:
    opacity var(--ops-dur-base) var(--ops-ease),
    transform var(--ops-dur-base) var(--ops-ease);
}

.ops-toast-enter-from,
.ops-toast-leave-to {
  opacity: 0;
  transform: translate3d(0, -14px, 0) scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .ops-toast-enter-from,
  .ops-toast-leave-to {
    transform: none;
  }
}
</style>
