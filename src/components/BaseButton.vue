<template>
  <button
    class="ops-button"
    :class="[`ops-button--${variant}`, { 'is-loading': loading }]"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading"
  >
    <span v-if="loading" class="ops-button__spinner" aria-hidden="true"></span>
    <slot />
  </button>
</template>

<script setup lang="ts">
/**
 * 运营端统一按钮。
 *
 * 职责：只负责外观与加载/禁用状态，不包含任何业务校验；点击语义由父组件通过 @click 决定。
 * 输入：variant 表示操作意图（主操作/中性/危险/安静），type 映射原生 button 类型，
 * loading 为 true 时自动置为 disabled 并显示加载圈。
 * 边界：loading 或 disabled 任一为真都会阻断重复点击，防止表单被重复提交。
 */
withDefaults(
  defineProps<{
    variant?: 'primary' | 'neutral' | 'danger' | 'quiet'
    type?: 'button' | 'submit' | 'reset'
    loading?: boolean
    disabled?: boolean
  }>(),
  {
    variant: 'primary',
    type: 'button',
    loading: false,
    disabled: false,
  },
)
</script>

<style scoped>
/* 组件私有样式：仅作用于本组件，公共样式保留在 src/assets 中。 */
.ops-button {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 15px;
  border: 1px solid transparent;
  border-radius: var(--ops-radius-control);
  font-size: 12px;
  font-weight: 680;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease,
    transform 140ms ease;
}

.ops-button:not(:disabled):active {
  transform: translateY(1px);
}

.ops-button:disabled {
  cursor: not-allowed;
  opacity: 0.62;
}

.ops-button--primary {
  color: #fff;
  background: var(--ops-primary);
}

.ops-button--primary:not(:disabled):hover {
  background: var(--ops-primary-hover);
}

.ops-button--neutral {
  border-color: var(--ops-border);
  color: var(--ops-ink);
  background: var(--ops-surface);
}

.ops-button--neutral:not(:disabled):hover {
  border-color: #aabcb7;
  background: #f3f7f5;
}

.ops-button--danger {
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
}

.ops-button--danger:not(:disabled):hover {
  color: #fff;
  background: var(--ops-danger);
}

.ops-button--quiet {
  min-height: 34px;
  padding: 0 10px;
  color: var(--ops-primary);
  background: transparent;
}

.ops-button--quiet:not(:disabled):hover {
  background: #edf4f2;
}

.ops-button__spinner {
  width: 14px;
  height: 14px;
  border: 2px solid currentcolor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: ops-spin 700ms linear infinite;
}

@media (max-width: 760px) {
  .ops-page-heading > .ops-button {
    align-self: flex-start;
  }
}

@media (max-width: 520px) {
  .ops-dialog__actions .ops-button {
    flex: 1 1 auto;
  }
}
</style>
