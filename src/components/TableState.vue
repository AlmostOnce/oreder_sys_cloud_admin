<template>
  <div v-if="loading" class="ops-table-state" role="status" aria-live="polite">
    <span class="ops-loading-mark" aria-hidden="true"></span>
    <span>正在读取数据…</span>
  </div>
  <div v-else-if="error" class="ops-table-state ops-table-state--error" role="alert">
    <h2>暂时无法读取</h2>
    <p>{{ error }}</p>
    <BaseButton variant="neutral" @click="$emit('retry')">重新加载</BaseButton>
  </div>
  <div v-else-if="empty" class="ops-table-state" role="status">
    <slot name="empty">
      <span class="ops-state-rule" aria-hidden="true"></span>
      <h2>{{ emptyTitle || '这里还没有记录' }}</h2>
      <p>{{ emptyDescription || '创建第一条记录后，它会显示在这里。' }}</p>
    </slot>
  </div>
  <slot v-else />
</template>

<script setup lang="ts">
import BaseButton from './BaseButton.vue'

/**
 * 列表数据的状态分流组件。
 *
 * 展示优先级：加载中 > 请求失败 > 空列表 > 默认插槽（正常数据），保证同一时刻只出现一种状态。
 * 输入：error 由调用方传入已本地化的错误文案；emptyTitle/emptyDescription 可覆盖默认空态文案。
 * 边界：本组件不发请求，点击“重新加载”只触发 retry 事件，由父组件决定如何重新拉取数据。
 */
defineProps<{
  loading: boolean
  error: string
  empty: boolean
  emptyTitle?: string
  emptyDescription?: string
}>()

defineEmits<{
  retry: []
}>()
</script>
