<template>
  <div class="ops-image-upload">
    <span class="ops-field__label" :id="id + '-label'">{{ label }}</span>
    <div class="ops-image-upload__row">
      <div class="ops-image-upload__preview" :class="{ 'is-empty': !displayedUrl }">
        <img v-if="displayedUrl" :src="displayedUrl" :alt="currentAlt" />
        <span v-else aria-hidden="true">暂无图片</span>
      </div>
      <div class="ops-image-upload__controls">
        <label class="ops-file-picker" :for="id">
          <span>{{ modelValue ? '重新选择图片' : '选择图片' }}</span>
          <input
            :id="id"
            class="ops-file-picker__input"
            type="file"
            accept=".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp"
            :disabled="disabled"
            :aria-labelledby="id + '-label'"
            @change="chooseFile"
          />
        </label>
        <span class="ops-image-upload__hint">JPG / PNG / GIF / WebP，最大 5 MB</span>
        <span v-if="modelValue" class="ops-image-upload__filename">{{ modelValue.name }}</span>
        <button
          v-if="modelValue"
          class="ops-image-upload__clear"
          type="button"
          :disabled="disabled"
          @click="clearSelection"
        >
          清除所选文件
        </button>
        <span v-if="validationMessage" class="ops-field__error" role="alert">
          {{ validationMessage }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

/**
 * 受控图片选择组件：展示当前图片或本地预览，只负责选文件与前端预校验。
 *
 * 输入：currentUrl 为服务端已有图片地址；modelValue 为由父组件持有的待上传 File。
 * 输出：通过 update:modelValue 抛出选中的文件或 null，上传与业务绑定由父组件发起。
 * 边界：这里的格式与 5 MB 限制只是提前拦截，服务端上传接口仍会再次校验；
 * 预览使用 object URL，切换文件或卸载组件时必须释放，避免内存泄漏。
 */
const props = withDefaults(
  defineProps<{
    id: string
    label: string
    currentUrl?: string | null
    currentAlt?: string
    modelValue?: File | null
    disabled?: boolean
  }>(),
  {
    currentUrl: null,
    currentAlt: '当前图片',
    modelValue: null,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [file: File | null]
}>()

/** 前端预校验失败时的中文提示；为空表示当前选择合法。 */
const validationMessage = ref('')
/** 本地文件的 object URL；只在本组件生命周期内有效，父组件不应缓存。 */
const previewUrl = ref('')
/** 优先展示本地预览，其次回退到服务端已有图片。 */
const displayedUrl = computed(() => previewUrl.value || props.currentUrl || '')

/** 为本地选择文件创建预览地址，并释放上一个文件的对象 URL。 */
watch(
  () => props.modelValue,
  (file, previous) => {
    if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = file ? URL.createObjectURL(file) : ''
    if (!file && previous) validationMessage.value = ''
  },
  { immediate: true },
)

/** 仅接受文件服务白名单中的图片格式和不超过 5 MB 的文件。 */
function chooseFile(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  // 浏览器对同一路径的文件不会再次触发 change，因此读取后立即清空原生输入值；
  // 否则用户选错后重新选择同一张图片时，预览和待上传文件仍是上一次的结果。
  // File 对象已保存在内存中，清空 input.value 不影响后续上传。
  input.value = ''
  validationMessage.value = ''
  if (!file) {
    emit('update:modelValue', null)
    return
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  if (!allowedTypes.includes(file.type.toLocaleLowerCase())) {
    validationMessage.value = '请选择 JPG、PNG、GIF 或 WebP 图片。'
    emit('update:modelValue', null)
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    validationMessage.value = '图片不能超过 5 MB。'
    emit('update:modelValue', null)
    return
  }
  emit('update:modelValue', file)
}

/** 清空待上传文件并同步重置原生文件输入控件。 */
function clearSelection(): void {
  const input = document.getElementById(props.id) as HTMLInputElement | null
  if (input) input.value = ''
  validationMessage.value = ''
  emit('update:modelValue', null)
}

/** 组件卸载时释放浏览器生成的本地预览地址。 */
onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})
</script>

<style scoped>
/* 组件私有样式：仅作用于本组件，公共样式保留在 src/assets 中。 */
.ops-image-upload {
  display: grid;
  gap: 8px;
}

.ops-image-upload__row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.ops-image-upload__preview {
  display: grid;
  width: 112px;
  height: 88px;
  flex: 0 0 auto;
  overflow: hidden;
  place-items: center;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  background: var(--ops-surface-sunken);
}

.ops-image-upload__preview.is-empty {
  color: var(--ops-muted);
  font-size: 12px;
}

.ops-image-upload__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ops-image-upload__controls {
  display: grid;
  justify-items: start;
  gap: 4px;
}

.ops-file-picker {
  position: relative;
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  padding: 0 10px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  background: var(--ops-surface);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.ops-file-picker:hover {
  border-color: var(--ops-primary);
  color: var(--ops-primary);
}

.ops-file-picker:focus-within {
  outline: 2px solid var(--ops-primary);
  outline-offset: 2px;
}

.ops-file-picker__input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.ops-image-upload__hint,
.ops-image-upload__filename {
  color: var(--ops-muted);
  font-size: 11px;
  line-height: 1.6;
}

.ops-image-upload__filename {
  max-width: 260px;
  overflow-wrap: anywhere;
  color: var(--ops-ink-secondary);
}

.ops-image-upload__clear {
  padding: 0;
  border: 0;
  color: var(--ops-primary);
  background: transparent;
  font-size: 11px;
  cursor: pointer;
}

.ops-image-upload__clear:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

@media (max-width: 520px) {
  .ops-image-upload__row {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
