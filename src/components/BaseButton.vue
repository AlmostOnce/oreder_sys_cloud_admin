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
