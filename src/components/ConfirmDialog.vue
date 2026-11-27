<template>
  <dialog
    ref="dialogElement"
    class="ops-dialog ops-confirm-dialog"
    :aria-labelledby="'confirm-title'"
    :aria-describedby="'confirm-description'"
    @cancel="onCancel"
    @close="onClose"
  >
    <div class="ops-dialog__header">
      <span class="ops-dialog__eyebrow">请确认此操作</span>
      <h2 id="confirm-title">{{ title }}</h2>
      <p id="confirm-description">{{ description }}</p>
    </div>
    <p v-if="error" class="ops-alert ops-alert--error" role="alert">{{ error }}</p>
    <div class="ops-dialog__actions">
      <BaseButton variant="neutral" :disabled="loading" @click="closeDialog">取消</BaseButton>
      <BaseButton
        :variant="danger ? 'danger' : 'primary'"
        :loading="loading"
        @click="$emit('confirm')"
      >
        {{ confirmLabel }}
      </BaseButton>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import BaseButton from './BaseButton.vue'

/**
 * 受控确认对话框，基于原生 <dialog> 的模态与焦点管理。
 *
 * 输入：open 由父组件控制显隐；title/description 说明操作对象与后果；
 * loading 表示服务端请求进行中，error 用于展示服务端拒绝原因。
 * 输出：取消或 Escape 只发出 update:open 事件，确认则发出 confirm 事件，
 * 由父组件执行写操作并在失败时回填 error，对话框保持打开以便重试。
 * 边界：请求期间禁止取消，避免关闭后无法回收已发出的请求结果。
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    description: string
    confirmLabel?: string
    danger?: boolean
    loading?: boolean
    error?: string
  }>(),
  {
    confirmLabel: '确认操作',
    danger: false,
    loading: false,
    error: '',
  },
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: []
}>()

/** 原生 dialog 元素引用；showModal/close 直接操作它，而不是用 v-if 重建 DOM。 */
const dialogElement = ref<HTMLDialogElement | null>(null)

/** 将 Vue 可见状态同步到原生模态对话框及其焦点管理。 */
watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    const dialog = dialogElement.value
    if (!dialog) return
    if (isOpen && !dialog.open) dialog.showModal()
    if (!isOpen && dialog.open) dialog.close()
  },
  { immediate: true },
)

/** 取消操作时通知父组件关闭对话框；服务请求期间忽略取消。 */
function closeDialog(): void {
  if (props.loading) return
  emit('update:open', false)
}

/** 浏览器 Escape 事件不直接卸载内容，由父组件负责状态同步。 */
function onCancel(event: Event): void {
  event.preventDefault()
  closeDialog()
}

/** 处理原生关闭事件，保持 Vue 状态与 DOM 对话框一致。 */
function onClose(): void {
  if (props.open && !props.loading) emit('update:open', false)
}
</script>

<style scoped>
/* 组件私有样式：仅作用于本组件，公共样式保留在 src/assets 中。 */
.ops-confirm-dialog {
  width: min(440px, calc(100vw - 24px));
  padding: 24px;
}

.ops-confirm-dialog .ops-dialog__header {
  margin-bottom: 16px;
}

.ops-confirm-dialog .ops-dialog__actions {
  margin-top: 16px;
}

@media (max-width: 520px) {
  .ops-confirm-dialog {
    padding: 20px;
  }
}
</style>
