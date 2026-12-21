<template>
  <main class="ops-page knowledge-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">知识库</h1>
        <span class="ops-list-count">{{ total }} 篇文档</span>
      </div>
      <div class="knowledge-heading__actions">
        <BaseButton variant="neutral" :loading="reindexing" @click="runReindex(false)">差量重建</BaseButton>
        <BaseButton variant="neutral" :disabled="reindexing" @click="reindexAllOpen = true">全量重建</BaseButton>
        <BaseButton @click="openCreate">上传文档</BaseButton>
      </div>
    </section>

    <p v-if="actionNotice" class="ops-inline-note">{{ actionNotice }}</p>
    <p v-if="actionError" class="ops-alert ops-alert--error" role="alert">{{ actionError }}</p>

    <section class="ops-panel ops-panel--rise knowledge-panel" style="--i: 0" aria-label="知识文档筛选">
      <form class="knowledge-filters" @submit.prevent="applyFilters">
        <label class="ops-search knowledge-filters__search">
          <span class="ops-visually-hidden">搜索标题或文件名</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input v-model="filters.keyword" type="search" placeholder="搜索标题或文件名" />
        </label>
        <label class="knowledge-filters__field">
          <span>分类</span>
          <select v-model="filters.category" class="ops-input">
            <option value="">全部</option>
            <option v-for="item in categories" :key="item" :value="item">{{ item }}</option>
          </select>
        </label>
        <label class="knowledge-filters__field">
          <span>索引状态</span>
          <select v-model="filters.indexStatus" class="ops-input">
            <option value="">全部</option>
            <option value="PENDING">待索引</option>
            <option value="INDEXING">索引中</option>
            <option value="READY">可用</option>
            <option value="FAILED">失败</option>
          </select>
        </label>
        <label class="knowledge-filters__field">
          <span>启用</span>
          <select v-model="filters.enabled" class="ops-input">
            <option value="">全部</option>
            <option value="true">启用</option>
            <option value="false">停用</option>
          </select>
        </label>
        <BaseButton type="submit" :loading="loading">查询</BaseButton>
        <BaseButton variant="neutral" type="button" :disabled="loading" @click="resetFilters">重置</BaseButton>
      </form>
    </section>

    <section class="ops-panel ops-list-panel ops-panel--rise" style="--i: 1" aria-label="知识文档列表">
      <TableState
        :loading="loading"
        :error="loadError"
        :empty="documents.length === 0"
        empty-title="还没有知识文档"
        empty-description="上传 PDF、Markdown 或 TXT 后，索引完成即可参与帮助中心回答。"
        @retry="loadPage"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="知识文档列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">文档</th>
                <th scope="col">分类</th>
                <th scope="col">索引状态</th>
                <th scope="col">块数</th>
                <th scope="col">最近索引</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="document in documents" :key="document.id">
                <th scope="row">
                  <span class="knowledge-cell">
                    <span class="ops-table__primary">{{ document.title }}</span>
                    <span class="ops-table__secondary knowledge-cell__file" :title="document.fileName">
                      {{ document.fileName }}
                    </span>
                  </span>
                </th>
                <td>{{ document.category }}</td>
                <td>
                  <span class="ops-status" :class="statusClass(document)">
                    <i aria-hidden="true"></i>{{ statusLabel(document) }}
                  </span>
                  <span
                    v-if="document.indexStatus === 'FAILED' && document.lastError"
                    class="ops-table__secondary knowledge-cell__error"
                    :title="document.lastError"
                  >
                    {{ document.lastError }}
                  </span>
                </td>
                <td>{{ document.chunkCount }}</td>
                <td>{{ formatTime(document.lastIndexedAt) }}</td>
                <td class="ops-table__actions">
                  <BaseButton variant="quiet" :disabled="busyId === document.id" @click="openEdit(document)">
                    编辑
                  </BaseButton>
                  <BaseButton variant="quiet" :loading="busyId === document.id" @click="reindexOne(document)">
                    重建
                  </BaseButton>
                  <BaseButton variant="quiet" :disabled="busyId === document.id" @click="toggleEnabled(document)">
                    {{ document.enabled ? '停用' : '启用' }}
                  </BaseButton>
                  <BaseButton variant="quiet" :disabled="busyId === document.id" @click="downloadOriginal(document)">
                    原件
                  </BaseButton>
                  <BaseButton variant="danger" :disabled="busyId === document.id" @click="openDelete(document)">
                    删除
                  </BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>

      <div class="knowledge-pager">
        <BaseButton
          variant="neutral"
          :disabled="loading || page <= 1"
          @click="changePage(page - 1)"
        >
          上一页
        </BaseButton>
        <span>第 {{ page }} / {{ totalPages }} 页</span>
        <BaseButton
          variant="neutral"
          :disabled="loading || page >= totalPages"
          @click="changePage(page + 1)"
        >
          下一页
        </BaseButton>
      </div>
    </section>

    <section class="ops-panel ops-panel--rise knowledge-panel" style="--i: 2" aria-label="检索测试">
      <div class="ops-section-heading">
        <h2>检索测试</h2>
        <span>按语义召回已启用的知识片段</span>
      </div>
      <form class="knowledge-search" @submit.prevent="runSearch">
        <input
          v-model="searchForm.query"
          class="ops-input knowledge-search__input"
          maxlength="500"
          placeholder="输入规则或帮助问题"
          aria-label="检索内容"
        />
        <input
          v-model="searchForm.category"
          class="ops-input knowledge-search__category"
          maxlength="64"
          placeholder="分类（可选）"
          aria-label="检索分类"
        />
        <BaseButton type="submit" :loading="searching" :disabled="!searchForm.query.trim()">
          检索
        </BaseButton>
      </form>
      <p v-if="searchError" class="ops-alert ops-alert--error" role="alert">{{ searchError }}</p>
      <p v-else-if="searched && searchHits.length === 0" class="ops-inline-note">没有匹配片段</p>
      <ul v-if="searchHits.length > 0" class="knowledge-hits">
        <li v-for="hit in searchHits" :key="hit.kbDocId + ':' + hit.chunkIndex" class="knowledge-hit">
          <div class="knowledge-hit__head">
            <strong>{{ hit.title }}</strong>
            <span>{{ hit.section || hit.category }}</span>
            <span>相似度 {{ hit.score.toFixed(3) }}</span>
            <BaseButton variant="quiet" @click="downloadByKey(hit.fileKey, hit.title)">原件</BaseButton>
          </div>
          <p>{{ hit.snippet }}</p>
        </li>
      </ul>
    </section>

    <dialog ref="formDialog" class="ops-dialog" @cancel="onFormCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="saveForm">
        <div class="ops-dialog__header">
          <h2>{{ editingId === null ? '上传知识文档' : '编辑知识文档' }}</h2>
        </div>
        <p v-if="formError" class="ops-alert ops-alert--error" role="alert">{{ formError }}</p>
        <div class="ops-form-grid">
          <FormField id="knowledge-title" label="标题" :error="formErrors.title" required>
            <input
              id="knowledge-title"
              ref="titleField"
              v-model="form.title"
              class="ops-input"
              maxlength="200"
              :aria-invalid="!!formErrors.title"
            />
          </FormField>
          <FormField id="knowledge-category" label="分类" :error="formErrors.category" required>
            <select
              id="knowledge-category"
              v-model="form.category"
              class="ops-input"
              :aria-invalid="!!formErrors.category"
            >
              <option value="" disabled>请选择分类</option>
              <option v-for="item in categories" :key="item" :value="item">{{ item }}</option>
            </select>
          </FormField>
          <FormField id="knowledge-file" label="文档" :error="formErrors.file">
            <div class="knowledge-file">
              <label class="ops-file-picker" :class="{ 'is-disabled': saving }">
                <input
                  class="ops-file-picker__input"
                  type="file"
                  accept=".pdf,.md,.txt,.json,application/pdf,text/markdown,text/plain,application/json"
                  :disabled="saving"
                  @change="onFilePicked"
                />
                {{ pickedFile ? '重新选择' : '选择文件' }}
              </label>
              <span class="ops-table__secondary">{{ pickedFile?.name || currentFileName }}</span>
              <span class="ops-table__secondary">仅支持 PDF、Markdown、TXT、JSON，最大 20 MB</span>
            </div>
          </FormField>
        </div>
        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="saving" @click="closeForm">取消</BaseButton>
          <BaseButton type="submit" :loading="saving">{{ editingId === null ? '上传并登记' : '保存' }}</BaseButton>
        </div>
      </form>
    </dialog>

    <dialog ref="deleteDialog" class="ops-dialog knowledge-delete-dialog" @cancel="onDeleteCancel">
      <form class="ops-dialog__form" @submit.prevent="submitDelete">
        <div class="ops-dialog__header">
          <span class="ops-dialog__eyebrow">请确认此操作</span>
          <h2>删除知识文档</h2>
          <p>{{ deleteTarget?.title }} 将从帮助中心检索中移除，向量与登记同步清理。</p>
        </div>
        <label class="knowledge-delete__option">
          <input v-model="deleteFile" type="checkbox" />
          <span>同时删除文件服务中的原件</span>
        </label>
        <p v-if="deleteError" class="ops-alert ops-alert--error" role="alert">{{ deleteError }}</p>
        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="deleting" @click="closeDelete">取消</BaseButton>
          <BaseButton variant="danger" type="submit" :loading="deleting">确认删除</BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="reindexAllOpen"
      title="全量重建全部启用文档"
      description="将逐篇重新解析原件并写入向量，耗时较长；索引进行中的文档会跳过。"
      confirm-label="开始重建"
      :loading="reindexing"
      :error="reindexAllError"
      @confirm="runReindex(true)"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import {
  createKnowledgeDocument,
  deleteKnowledgeDocument,
  downloadKnowledgeOriginal,
  fetchKnowledgeCategories,
  listKnowledgeDocuments,
  reindexKnowledge,
  reindexKnowledgeDocument,
  searchKnowledge,
  setKnowledgeDocumentEnabled,
  updateKnowledgeDocument,
  uploadKnowledgeFile,
  type KnowledgeDocument,
  type KnowledgeSearchHit,
} from '../../api/ai-knowledge.ts'
import { deleteManagedFile } from '../../api/files.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'

/**
 * 知识库管理页。
 *
 * 原件先直传文件服务，再由 AI 服务登记文件键；页面只持有文件键，不读取正文。
 * 列表筛选、重建、启停与删除都以后端返回的索引状态为准，前端不猜测成功。
 */
const pageSize = 20
const documents = ref<KnowledgeDocument[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const loadError = ref('')
const busyId = ref<number | null>(null)
const actionNotice = ref('')
const actionError = ref('')
let listVersion = 0

const filters = reactive({
  keyword: '',
  category: '',
  indexStatus: '',
  enabled: '' as '' | 'true' | 'false',
})

/** 分类候选只来自服务端白名单，页面不维护第二份分类清单。 */
const categories = ref<string[]>([])

/** 拉取分类白名单；失败时下拉为空，提交仍由服务端校验兜底。 */
async function loadCategories(): Promise<void> {
  try {
    categories.value = await fetchKnowledgeCategories()
  } catch {
    categories.value = []
  }
}

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

/** 索引状态中文名；未知状态按原文展示，避免把新状态误显示为可用。 */
function statusLabel(document: KnowledgeDocument): string {
  switch (document.indexStatus) {
    case 'READY':
      return '可用'
    case 'PENDING':
      return '待索引'
    case 'INDEXING':
      return '索引中'
    case 'FAILED':
      return '失败'
    default:
      return document.indexStatus
  }
}

/** 状态徽章配色：失败为危险，待处理与处理中复用进行中样式。 */
function statusClass(document: KnowledgeDocument): string {
  if (document.indexStatus === 'FAILED') return 'ops-status--danger'
  if (document.indexStatus === 'READY') return 'ops-status--active'
  return 'ops-status--open'
}

/** 读取当前页，只接受最新一次请求结果，避免筛选切换时旧响应覆盖新列表。 */
async function loadPage(): Promise<void> {
  const version = ++listVersion
  loading.value = true
  loadError.value = ''
  try {
    const result = await listKnowledgeDocuments({
      keyword: filters.keyword.trim() || undefined,
      category: filters.category.trim() || undefined,
      indexStatus: filters.indexStatus || undefined,
      enabled: filters.enabled === '' ? null : filters.enabled === 'true',
      page: page.value,
      size: pageSize,
    })
    if (version !== listVersion) return
    documents.value = result.items
    total.value = result.total
    // 删除最后一页的最后一条后，当前页可能已越界，回退一页重新读取。
    if (result.items.length === 0 && result.total > 0 && page.value > 1) {
      page.value -= 1
      await loadPage()
    }
  } catch (reason) {
    if (version !== listVersion) return
    documents.value = []
    total.value = 0
    loadError.value = describeApiError(reason, '知识文档加载失败，请稍后重试。')
  } finally {
    if (version === listVersion) loading.value = false
  }
}

/** 筛选条件变化后回到第一页重新查询。 */
function applyFilters(): void {
  page.value = 1
  void loadPage()
}

/** 清空筛选并重新加载。 */
function resetFilters(): void {
  filters.keyword = ''
  filters.category = ''
  filters.indexStatus = ''
  filters.enabled = ''
  page.value = 1
  void loadPage()
}

/** 翻页；页码由后端返回的总数推导，不越界请求。 */
function changePage(target: number): void {
  if (target < 1 || target > totalPages.value || target === page.value) return
  page.value = target
  void loadPage()
}

/** 时间列只展示到分钟，空值显示占位符。 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

/** 单篇重建并刷新列表，409 表示已有索引任务在跑。 */
async function reindexOne(document: KnowledgeDocument): Promise<void> {
  if (busyId.value !== null) return
  busyId.value = document.id
  actionError.value = ''
  actionNotice.value = ''
  try {
    const result = await reindexKnowledgeDocument(document.id)
    actionNotice.value = `《${document.title}》重建完成，写入 ${result.chunks} 个知识块。`
    await loadPage()
  } catch (reason) {
    actionError.value = describeApiError(reason, '重建失败，请稍后重试。')
  } finally {
    busyId.value = null
  }
}

/** 启停文档；停用会清理向量，启用后等待下一轮索引。 */
async function toggleEnabled(document: KnowledgeDocument): Promise<void> {
  if (busyId.value !== null) return
  busyId.value = document.id
  actionError.value = ''
  actionNotice.value = ''
  try {
    await setKnowledgeDocumentEnabled(document.id, !document.enabled)
    notify(document.enabled ? '已停用，向量已清理。' : '已启用，等待索引完成。')
    await loadPage()
  } catch (reason) {
    actionError.value = describeApiError(reason, '状态更新失败，请稍后重试。')
  } finally {
    busyId.value = null
  }
}

const reindexing = ref(false)
const reindexAllOpen = ref(false)
const reindexAllError = ref('')

/** 差量重建直接执行；全量重建由确认对话框触发。 */
async function runReindex(force: boolean): Promise<void> {
  if (reindexing.value) return
  reindexing.value = true
  reindexAllError.value = ''
  actionError.value = ''
  actionNotice.value = ''
  try {
    const result = await reindexKnowledge(force)
    actionNotice.value = `重建完成：处理 ${result.attempted} 篇，成功 ${result.succeeded} 篇，失败 ${result.failed} 篇，写入 ${result.chunks} 个知识块。`
    reindexAllOpen.value = false
    await loadPage()
  } catch (reason) {
    const message = describeApiError(reason, '重建失败，请稍后重试。')
    if (force) reindexAllError.value = message
    else actionError.value = message
  } finally {
    reindexing.value = false
  }
}

const formDialog = ref<HTMLDialogElement | null>(null)
const titleField = ref<HTMLInputElement | null>(null)
const editingId = ref<number | null>(null)
const editingVersion = ref(1)
const editingFileKey = ref('')
const currentFileName = ref('未选择文件')
const pickedFile = ref<File | null>(null)
const saving = ref(false)
const formError = ref('')
const form = reactive({ title: '', category: '' })
const formErrors = reactive({ title: '', category: '', file: '' })

async function openCreate(): Promise<void> {
  editingId.value = null
  editingVersion.value = 1
  editingFileKey.value = ''
  currentFileName.value = '未选择文件'
  resetForm()
  await showForm()
}

/** 编辑时保留原文件键；只有重新选择文件才上传替换。 */
async function openEdit(document: KnowledgeDocument): Promise<void> {
  editingId.value = document.id
  editingVersion.value = document.docVersion
  editingFileKey.value = document.fileKey
  currentFileName.value = document.fileName
  resetForm()
  form.title = document.title
  form.category = document.category
  await showForm()
}

function resetForm(): void {
  pickedFile.value = null
  form.title = ''
  form.category = ''
  formError.value = ''
  formErrors.title = ''
  formErrors.category = ''
  formErrors.file = ''
}

/** 打开原生对话框并把焦点放到标题输入框。 */
async function showForm(): Promise<void> {
  await nextTick()
  const dialog = formDialog.value
  if (dialog && !dialog.open) dialog.showModal()
  titleField.value?.focus()
}

/** 关闭对话框；保存期间忽略，避免请求结果无处安放。 */
function closeForm(): void {
  if (saving.value) return
  formDialog.value?.close()
}

function onFormCancel(event: Event): void {
  event.preventDefault()
  closeForm()
}

/** 记录新选择的文件，上传在提交时执行，取消编辑不会产生孤儿原件。 */
function onFilePicked(event: Event): void {
  const input = event.target as HTMLInputElement
  pickedFile.value = input.files?.[0] ?? null
  formErrors.file = ''
}

/** 提交登记或修改：先上传新原件，再写入台账；失败时清理本次新上传的文件。 */
async function saveForm(): Promise<void> {
  if (saving.value) return
  formErrors.title = form.title.trim() ? '' : '请填写标题'
  formErrors.category = form.category.trim() ? '' : '请选择分类'
  if (editingId.value === null && !pickedFile.value) {
    formErrors.file = '请选择文件'
  }
  if (formErrors.title || formErrors.category || formErrors.file) return

  saving.value = true
  formError.value = ''
  let uploadedKey = ''
  try {
    let fileKey = ''
    if (pickedFile.value) {
      const uploaded = await uploadKnowledgeFile(pickedFile.value)
      uploadedKey = uploaded.fileKey
      fileKey = uploaded.fileKey
    } else if (editingId.value !== null) {
      // 未替换文件时沿用编辑开始时记录的文件键，避免列表刷新后取不到当前文档。
      fileKey = editingFileKey.value
    }
    if (!fileKey) {
      formErrors.file = '请选择文件'
      return
    }
    if (editingId.value === null) {
      await createKnowledgeDocument({
        title: form.title.trim(),
        category: form.category.trim(),
        fileKey,
      })
      notify('已登记，等待索引完成。')
    } else {
      await updateKnowledgeDocument(editingId.value, {
        version: editingVersion.value,
        title: form.title.trim(),
        category: form.category.trim(),
        fileKey,
      })
      notify('已保存，内容变化将触发重建。')
    }
    formDialog.value?.close()
    await loadPage()
  } catch (reason) {
    // 仅清理本次新上传且未登记成功的原件，已登记文件不能被误删。
    if (uploadedKey) {
      await deleteManagedFile(uploadedKey).catch(() => undefined)
    }
    formError.value = describeApiError(reason, '保存失败，请稍后重试。')
  } finally {
    saving.value = false
  }
}

const deleteDialog = ref<HTMLDialogElement | null>(null)
const deleteTarget = ref<KnowledgeDocument | null>(null)
const deleteFile = ref(false)
const deleting = ref(false)
const deleteError = ref('')

async function openDelete(document: KnowledgeDocument): Promise<void> {
  deleteTarget.value = document
  deleteFile.value = false
  deleteError.value = ''
  await nextTick()
  const dialog = deleteDialog.value
  if (dialog && !dialog.open) dialog.showModal()
}

/** 删除对话框关闭期间不接受确认，避免重复提交。 */
function closeDelete(): void {
  if (deleting.value) return
  deleteDialog.value?.close()
}

function onDeleteCancel(event: Event): void {
  event.preventDefault()
  closeDelete()
}

/** 删除台账并按勾选决定是否删除原件；台账删除后列表立即刷新。 */
async function submitDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteKnowledgeDocument(target.id, deleteFile.value)
    deleteDialog.value?.close()
    notify(deleteFile.value ? '文档与原件已删除。' : '文档已删除，原件保留。')
    await loadPage()
  } catch (reason) {
    deleteError.value = describeApiError(reason, '删除失败，请稍后重试。')
  } finally {
    deleting.value = false
  }
}

/** 下载原件；文件名优先使用响应头，缺失时回退台账文件名。 */
async function downloadOriginal(document: KnowledgeDocument): Promise<void> {
  await downloadByKey(document.fileKey, document.fileName)
}

async function downloadByKey(fileKey: string, fallbackName: string): Promise<void> {
  try {
    const result = await downloadKnowledgeOriginal(fileKey)
    const url = URL.createObjectURL(result.blob)
    const anchor = window.document.createElement('a')
    anchor.href = url
    anchor.download = result.filename || fallbackName || 'knowledge-document'
    anchor.click()
    URL.revokeObjectURL(url)
  } catch (reason) {
    actionError.value = describeApiError(reason, '原件下载失败，请稍后重试。')
  }
}

const searchForm = reactive({ query: '', category: '' })
const searching = ref(false)
const searched = ref(false)
const searchError = ref('')
const searchHits = ref<KnowledgeSearchHit[]>([])

/** 检索测试只读，不改变索引；结果用于确认文档是否能被帮助中心召回。 */
async function runSearch(): Promise<void> {
  const query = searchForm.query.trim()
  if (!query || searching.value) return
  searching.value = true
  searchError.value = ''
  searched.value = false
  try {
    const result = await searchKnowledge({
      query,
      category: searchForm.category.trim() || undefined,
      topK: 5,
    })
    searchHits.value = result.hits
    searched.value = true
  } catch (reason) {
    searchHits.value = []
    searchError.value = describeApiError(reason, '检索失败，请稍后重试。')
  } finally {
    searching.value = false
  }
}

onMounted(() => {
  void loadCategories()
  loadPage()
})
</script>

<style scoped>
.knowledge-heading__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.knowledge-panel {
  margin-top: 16px;
  padding: 18px;
}

.knowledge-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 12px;
}

.knowledge-filters__search {
  flex: 1 1 240px;
  min-width: 220px;
}

.knowledge-filters__field {
  display: grid;
  gap: 6px;
  font-size: 12px;
  color: var(--ops-muted);
}

.knowledge-filters__field select {
  min-width: 120px;
}

.knowledge-cell {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.knowledge-cell__file,
.knowledge-cell__error {
  overflow: hidden;
  max-width: 320px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.knowledge-cell__error {
  display: block;
  color: var(--ops-danger);
}

.knowledge-pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 14px;
  font-size: 12px;
  color: var(--ops-muted);
}

.knowledge-search {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.knowledge-search__input {
  flex: 1 1 260px;
}

.knowledge-search__category {
  flex: 0 1 180px;
}

.knowledge-hits {
  display: grid;
  gap: 12px;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
}

.knowledge-hit {
  padding: 14px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: rgb(255 255 255 / 72%);
}

.knowledge-hit__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: var(--ops-muted);
}

.knowledge-hit__head strong {
  font-size: 13px;
  color: var(--ops-ink);
}

.knowledge-hit p {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ops-ink-secondary);
}

.knowledge-file {
  display: grid;
  gap: 6px;
}

.knowledge-delete-dialog {
  width: min(440px, calc(100vw - 24px));
}

.knowledge-delete__option {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--ops-ink-secondary);
}

@media (prefers-reduced-motion: reduce) {
  .knowledge-page * {
    transition: none;
  }
}
</style>
