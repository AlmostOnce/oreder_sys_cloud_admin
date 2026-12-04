<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">文件治理</h1>
        <span class="ops-list-count">按文件键定位，删除会写入 FILE_DELETE 审计</span>
      </div>
    </section>

    <p class="ops-inline-note">
      这是排障兜底入口：只处理明确知道来源的文件键。删除为逻辑删除，引用该文件的页面会立即失效。
    </p>

    <section class="ops-panel file-governance__form" aria-label="文件检索">
      <form class="file-governance__row" @submit.prevent="load">
        <label class="ops-search file-governance__search">
          <span class="ops-visually-hidden">文件键</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="fileKey"
            class="ops-input"
            type="text"
            autocomplete="off"
            placeholder="输入文件键，例如 2026/12/abc.png"
          />
        </label>
        <BaseButton type="submit" :loading="loading" :disabled="loading || !fileKey.trim()">
          查询
        </BaseButton>
      </form>
      <p v-if="error" class="ops-alert ops-alert--error" role="alert">{{ error }}</p>
    </section>

    <section v-if="meta" class="ops-panel file-governance__result" aria-label="文件元数据">
      <div class="file-governance__preview">
        <img
          v-if="meta.contentType.startsWith('image/')"
          :src="imageContentUrl('/files/' + meta.fileKey + '/content')"
          :alt="meta.originalName"
        />
        <span v-else aria-hidden="true">{{ meta.fileExt.toUpperCase() }}</span>
      </div>
      <div class="file-governance__detail">
        <strong class="ops-table__primary">{{ meta.originalName || '未命名文件' }}</strong>
        <span class="ops-table__secondary" :title="meta.fileKey">{{ meta.fileKey }}</span>
        <span class="ops-table__secondary">业务类型：{{ meta.bizType || '未标注' }}</span>
        <span class="ops-table__secondary">
          {{ meta.contentType }} · {{ formatSize(meta.fileSize) }} · {{ formatTime(meta.createdAt) }}
        </span>
        <span class="ops-table__secondary" :title="meta.sha256">
          摘要：{{ meta.sha256.slice(0, 16) }}…
        </span>
      </div>
      <BaseButton variant="danger" @click="confirmOpen = true">删除文件</BaseButton>
    </section>

    <ConfirmDialog
      v-model:open="confirmOpen"
      title="确认删除文件"
      :description="`将逻辑删除 ${meta?.originalName || '该文件'}（${meta?.fileKey || ''}），引用该文件的图片或附件会立即失效。此操作会写入审计日志。`"
      confirm-label="确认删除"
      :loading="deleting"
      :error="actionError"
      @confirm="submitDelete"
    />
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { deleteManagedFile, fetchFileMeta, imageContentUrl, type FileMeta } from '../../api/files.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'

/**
 * 系统管理员文件治理入口（台账 B2）。
 *
 * 后端 DELETE /files/{fileKey} 已对系统管理员放行并写 FILE_DELETE 审计；这里补齐
 * 「先按文件键确认对象 + 再二次确认」的前端保护。页面不提供文件列表：文件键来自
 * 工单、日志或举报证据，枚举全库不属于排障兜底的职责。
 */
const fileKey = ref('')
const meta = ref<FileMeta | null>(null)
const loading = ref(false)
const error = ref('')
const confirmOpen = ref(false)
const deleting = ref(false)
const actionError = ref('')

async function load(): Promise<void> {
  const key = fileKey.value.trim()
  if (!key || loading.value) return
  loading.value = true
  error.value = ''
  meta.value = null
  try {
    meta.value = await fetchFileMeta(key)
  } catch (reason) {
    error.value = describeApiError(reason, '文件元数据读取失败，请检查文件键。')
  } finally {
    loading.value = false
  }
}

async function submitDelete(): Promise<void> {
  const target = meta.value
  if (!target || deleting.value) return
  deleting.value = true
  actionError.value = ''
  try {
    await deleteManagedFile(target.fileKey)
    confirmOpen.value = false
    meta.value = null
    notify(`已删除文件 ${target.fileKey}，操作已写入审计日志。`)
  } catch (reason) {
    actionError.value = describeApiError(reason, '删除失败，请稍后重试。')
  } finally {
    deleting.value = false
  }
}

function formatSize(value: number): string {
  if (!value || value < 1024) return `${value || 0} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / 1024 / 1024).toFixed(1)} MB`
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date)
}
</script>

<style scoped>
.file-governance__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.file-governance__search {
  min-width: 320px;
  flex: 1 1 320px;
}

.file-governance__result {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  margin-top: 16px;
}

.file-governance__preview {
  display: grid;
  width: 96px;
  height: 96px;
  flex: 0 0 auto;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface-sunken);
  color: var(--ops-muted);
  font-size: 12px;
}

.file-governance__preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.file-governance__detail {
  display: grid;
  gap: 4px;
  min-width: 0;
  flex: 1 1 280px;
  overflow-wrap: anywhere;
}
</style>
