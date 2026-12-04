<template>
  <button
    class="ops-button"
    :class="`ops-button--${variant}`"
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
/*
 * 按钮动效：悬停时整颗上浮 1px 并浮出投影，按下回缩到 0.97。
 * 只动 transform 与阴影，不动宽高，所以同一行的按钮不会互相推挤。
 */
.ops-button {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: var(--ops-radius-control);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background-color var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    color var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.ops-button:disabled {
  cursor: not-allowed;
  opacity: 0.62;
}

/*
 * 键盘聚焦画内描边，与输入框同一套焦点语言；鼠标点击不出现，
 * 避免主按钮在点击后多出一圈看起来像选中态的边框。
 */
.ops-button:focus-visible {
  outline: none;
  box-shadow: var(--ops-focus-ring-inset);
}

/* 悬停统一上浮；禁用态不响应，避免看起来还能点。 */
.ops-button:not(:disabled):hover {
  transform: translateY(-1px);
}

.ops-button:not(:disabled):active {
  box-shadow: none;
  transform: translateY(0) scale(0.97);
}

/* 主按钮：赭金渐变 + 顶部内高光，像一颗有厚度的键，而不是一块平色。 */
.ops-button--primary {
  border-color: rgb(116 74 10 / 55%);
  color: #fff;
  background: linear-gradient(180deg, #9a6710, var(--ops-primary));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 18%),
    0 1px 2px rgb(42 37 33 / 12%);
}

.ops-button--primary:not(:disabled):hover {
  background: linear-gradient(180deg, var(--ops-primary), var(--ops-primary-hover));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 22%),
    0 8px 20px -8px rgb(192 138 46 / 58%);
}

/* 次按钮：半透明白，悬停时透出底色，与卡片的磨砂质感保持一致。 */
.ops-button--neutral {
  border-color: var(--ops-border);
  color: var(--ops-ink);
  background: rgb(255 255 255 / 82%);
}

.ops-button--neutral:not(:disabled):hover {
  border-color: var(--ops-border-strong);
  background: var(--ops-surface);
  box-shadow: 0 4px 12px -6px rgb(42 37 33 / 30%);
}

.ops-button--danger {
  border-color: rgb(180 35 24 / 12%);
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
}

.ops-button--danger:not(:disabled):hover {
  color: #fff;
  background: var(--ops-danger);
  box-shadow: 0 6px 16px -6px rgb(180 35 24 / 45%);
}

.ops-button--quiet {
  min-height: 32px;
  padding: 0 10px;
  color: var(--ops-primary);
  background: transparent;
}

.ops-button--quiet:not(:disabled):hover {
  background: var(--ops-primary-soft);
}

.ops-button__spinner {
  width: 14px;
  height: 14px;
  border: 2px solid currentcolor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: ops-spin 700ms linear infinite;
}
</style>
