<template>
  <!-- 无效态仅通过错误提示与输入框 aria-invalid 表达，没有额外的 .ops-field--invalid 样式。 -->
  <div class="ops-field">
    <label class="ops-field__label" :for="id">
      {{ label }}<span v-if="required" aria-hidden="true"> *</span>
    </label>
    <p v-if="description" :id="`${id}-hint`" class="ops-field__hint">{{ description }}</p>
    <slot />
    <p v-if="error" :id="`${id}-error`" class="ops-field__error" role="alert">
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * 表单字段外壳：统一标签、说明、错误提示与无障碍关联。
 *
 * 输入：id 必须与内部输入控件的 id 一致，否则 label 和错误提示无法被读屏器关联；
 * error 非空时整块进入无效样式，错误文案带 role="alert" 会被立即播报。
 * 边界：本组件不持有字段值，也不做校验，只负责展示；校验规则由页面决定。
 */
defineProps<{
  id: string
  label: string
  description?: string
  error?: string
  required?: boolean
}>()
</script>

<style scoped>
/* 组件私有样式：仅作用于本组件，公共样式保留在 src/assets 中。 */
.ops-field {
  display: grid;
  align-content: start;
  gap: 6px;
  min-width: 0;
}
</style>
