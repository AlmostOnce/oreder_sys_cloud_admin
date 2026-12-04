<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">图片黑名单</h1>
      </div>
      <div class="image-blacklist-heading-actions">
        <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
          刷新
        </BaseButton>
        <BaseButton :disabled="loading" @click="openBanDialog">手动拉黑</BaseButton>
      </div>
    </section>

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <section class="ops-panel ops-list-panel" aria-label="图片黑名单记录">
      <form
        class="ops-list-toolbar image-blacklist-toolbar"
        role="search"
        aria-label="图片黑名单筛选"
        @submit.prevent="reload"
      >
        <label class="ops-search">
          <span class="ops-visually-hidden">按图片地址、文件键或文件名检索</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="filters.keyword"
            type="search"
            placeholder="搜索图片地址、文件键或文件名"
            autocomplete="off"
          />
        </label>
        <el-select
          v-model="filters.bizType"
          class="image-blacklist-toolbar__select"
          clearable
          placeholder="全部业务位"
          aria-label="按业务位筛选"
        >
          <el-option
            v-for="option in BIZ_OPTIONS"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
        <el-select
          v-model="filters.status"
          class="image-blacklist-toolbar__select"
          aria-label="按状态筛选"
        >
          <el-option label="全部状态" value="all" />
          <el-option label="生效" value="1" />
          <el-option label="已解封" value="0" />
        </el-select>
        <BaseButton type="submit" :disabled="loading">查询</BaseButton>
      </form>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="items.length === 0"
        empty-title="没有匹配的记录"
        empty-description="可以更换关键词或清空筛选后重新查询。"
        @retry="reload"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="图片黑名单列表，可横向滚动">
          <table class="ops-table image-blacklist-table">
            <thead>
              <tr>
                <th scope="col">图片</th>
                <th scope="col">来源</th>
                <th scope="col">状态</th>
                <th scope="col">封禁时间</th>
                <th scope="col">原因</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in items" :key="item.id">
                <th scope="row">
                  <span
                    class="ops-table__primary image-blacklist-name"
                    :title="item.originalName || '未命名图片'"
                  >
                    {{ item.originalName || '未命名图片' }}
                  </span>
                  <span class="ops-table__secondary image-blacklist-meta">
                    {{ bizLabel(item.bizType) }} · {{ formatSize(item.fileSize) }}
                  </span>
                </th>
                <td>
                  <span class="ops-table__primary" :title="accountRole(item.uploaderId) || undefined">
                    {{ accountName(item.uploaderId) }}
                  </span>
                  <span class="ops-table__secondary image-blacklist-source">
                    {{ sourceLabel(item.source) }}
                    <template v-if="item.operatorId"> · 操作者 {{ accountName(item.operatorId) }}</template>
                  </span>
                </td>
                <td>
                  <span
                    class="ops-status"
                    :class="item.status === 1 ? 'ops-status--danger' : 'ops-status--inactive'"
                  >
                    <i aria-hidden="true"></i>{{ statusLabel(item.status) }}
                  </span>
                  <span v-if="item.revokedAt" class="ops-table__secondary">
                    {{ formatTime(item.revokedAt) }}
                  </span>
                </td>
                <td>
                  <span class="ops-table__primary">{{ formatTime(item.createdAt) }}</span>
                </td>
                <td>
                  <span class="ops-table__primary image-blacklist-reason" :title="item.reason">
                    {{ item.reason }}
                  </span>
                </td>
                <td class="ops-table__actions">
                  <BaseButton
                    variant="quiet"
                    :disabled="!item.previewAvailable"
                    :title="item.previewAvailable ? '预览图片' : '原始文件已不存在'"
                    @click="openPreview(item)"
                  >
                    预览
                  </BaseButton>
                  <BaseButton
                    v-if="item.status === 1"
                    variant="quiet"
                    @click="askRevoke(item)"
                  >
                    解封
                  </BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="hasMore" class="image-blacklist-more">
          <BaseButton
            variant="neutral"
            :loading="loadingMore"
            :disabled="loadingMore"
            @click="loadMore"
          >
            加载更多
          </BaseButton>
        </div>
      </TableState>
    </section>

    <dialog ref="banDialog" class="ops-dialog image-blacklist-dialog" @cancel="onBanCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitBan">
        <div class="ops-dialog__header">
          <h2>手动拉黑</h2>
        </div>

        <p v-if="banError" class="ops-alert ops-alert--error" role="alert">{{ banError }}</p>

        <FormField id="image-blacklist-target" label="图片地址或文件键" required>
          <input
            id="image-blacklist-target"
            v-model="banDraft.target"
            type="text"
            class="ops-input"
            maxlength="512"
            autocomplete="off"
            placeholder="图片地址、32 位文件键或 64 位内容摘要"
            :disabled="banBusy"
          />
        </FormField>

        <FormField id="image-blacklist-reason" label="原因">
          <input
            id="image-blacklist-reason"
            v-model="banDraft.reason"
            type="text"
            class="ops-input"
            maxlength="255"
            autocomplete="off"
            placeholder="可留空"
            :disabled="banBusy"
          />
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="banBusy" @click="closeBanDialog">取消</BaseButton>
          <BaseButton type="submit" :loading="banBusy" :disabled="banBusy">确认拉黑</BaseButton>
        </div>
      </form>
    </dialog>

    <dialog
      ref="previewDialog"
      class="ops-dialog image-blacklist-preview-dialog"
      aria-labelledby="image-preview-title"
      @cancel="onPreviewCancel"
    >
      <div class="ops-dialog__header">
        <h2 id="image-preview-title">图片预览</h2>
        <p v-if="previewItem">
          {{ previewItem.originalName || '未命名图片' }} ·
          {{ bizLabel(previewItem.bizType) }}
        </p>
      </div>

      <p v-if="previewError" class="ops-alert ops-alert--error" role="alert">{{ previewError }}</p>

      <div class="image-blacklist-preview-frame">
        <span v-if="previewLoading" class="ops-loading-mark" aria-hidden="true"></span>
        <img
          v-else-if="previewUrl"
          :src="previewUrl"
          :alt="previewItem?.originalName || '被封图片'"
        />
      </div>

      <div class="ops-dialog__actions">
        <BaseButton variant="neutral" @click="closePreview">关闭</BaseButton>
      </div>
    </dialog>

    <ConfirmDialog
      v-model:open="revokeDialogOpen"
      title="确认解封图片"
      :description="revokeDescription"
      confirm-label="确认解封"
      :loading="revokeBusy"
      :error="revokeError"
      @confirm="submitRevoke"
    />
  </main>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { getAccountBriefs, type AccountBrief } from '../../api/accounts.ts'
import {
  banImage,
  listImageBlacklist,
  loadImageBlacklistPreview,
  revokeImageBlacklist,
  type ImageBlacklistItem,
} from '../../api/fileBlacklist.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import { roleLabel } from '../../auth/policy.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'

/**
 * 图片黑名单页（仅系统管理员）。
 *
 * 职责：按内容查看被封图片的证据、预览原图、按图片地址手动拉黑并解封。
 * 封禁在全平台生效：同一内容的所有引用都会停止加载，重新上传也会被拒。
 * 边界：本页不删除物理文件；历史记录的物理文件可能已被回收，此时只能看字段，
 * 预览按钮会禁用并说明原因。
 */

/** 每页条数；与后端默认值一致。 */
const PAGE_SIZE = 20

/** 已知业务位；历史或新增值未列出时由 bizLabel 原样展示。 */
const BIZ_OPTIONS = [
  { value: 'USER_AVATAR', label: '头像' },
  { value: 'COMMENT_IMAGE', label: '评论图' },
  { value: 'RESTAURANT_IMAGE', label: '餐厅图' },
  { value: 'WINDOW_IMAGE', label: '档口图' },
  { value: 'PRODUCT_IMAGE', label: '菜品图' },
  { value: 'SUPPORT_IMAGE', label: '工单图' },
  { value: 'TICKET_ATTACHMENT', label: '工单附件' },
  { value: 'OTHER', label: '其他' },
] as const

const items = ref<ImageBlacklistItem[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const loadError = ref('')
const actionError = ref('')
const nextCursor = ref<string | null>(null)
const hasMore = ref(false)

/** 请求序号：筛选切换或刷新时丢弃已经过期的响应。 */
let loadSequence = 0

const filters = reactive<{ keyword: string; bizType: string; status: 'all' | '1' | '0' }>({
  keyword: '',
  bizType: '',
  status: 'all',
})

/** 账号摘要缓存：key 为用户主键。失败时页面回退显示编号，不阻断列表。 */
const accountBriefs = reactive<Record<number, AccountBrief>>({})

const banDialog = ref<HTMLDialogElement | null>(null)
const banBusy = ref(false)
const banError = ref('')
const banDraft = reactive({ target: '', reason: '' })

const revokeDialogOpen = ref(false)
const revokeBusy = ref(false)
const revokeError = ref('')
const revokeTarget = ref<ImageBlacklistItem | null>(null)
const revokeDescription = ref('')

const previewDialog = ref<HTMLDialogElement | null>(null)
const previewItem = ref<ImageBlacklistItem | null>(null)
const previewUrl = ref('')
const previewLoading = ref(false)
const previewError = ref('')
let previewAbort: AbortController | null = null

onMounted(() => {
  void reload()
})

onBeforeUnmount(() => {
  releasePreview()
})

/** 按当前筛选读取第一页，替换已有列表。 */
async function reload(): Promise<void> {
  const sequence = ++loadSequence
  loading.value = true
  loadError.value = ''
  actionError.value = ''
  try {
    const page = await listImageBlacklist(queryParams(null))
    if (sequence !== loadSequence) return
    items.value = page.items
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
    void ensureAccountBriefs(page.items)
  } catch (error) {
    if (sequence !== loadSequence) return
    loadError.value = describeApiError(error, '图片黑名单加载失败，请稍后重试。')
  } finally {
    if (sequence === loadSequence) loading.value = false
  }
}

/** 按游标追加下一页；失败时保留已加载内容并提示。 */
async function loadMore(): Promise<void> {
  if (loadingMore.value || !nextCursor.value) return
  const sequence = loadSequence
  loadingMore.value = true
  actionError.value = ''
  try {
    const page = await listImageBlacklist(queryParams(nextCursor.value))
    if (sequence !== loadSequence) return
    items.value = [...items.value, ...page.items]
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
    void ensureAccountBriefs(page.items)
  } catch (error) {
    if (sequence === loadSequence) {
      actionError.value = describeApiError(error, '加载更多失败，请重试。')
    }
  } finally {
    if (sequence === loadSequence) loadingMore.value = false
  }
}

/** 组装查询参数：空筛选不进入查询串，状态从字符串转回数字。 */
function queryParams(cursor: string | null): {
  keyword?: string
  bizType?: string
  status?: number
  cursor?: string | null
  size: number
} {
  return {
    keyword: filters.keyword.trim() || undefined,
    bizType: filters.bizType || undefined,
    status: filters.status === 'all' ? undefined : Number(filters.status),
    cursor,
    size: PAGE_SIZE,
  }
}

/** 为当前页涉及的上传者/操作者补全姓名，已有缓存不重复请求。 */
async function ensureAccountBriefs(rows: ImageBlacklistItem[]): Promise<void> {
  const missing = new Set<number>()
  for (const row of rows) {
    for (const id of [row.uploaderId, row.operatorId]) {
      if (typeof id === 'number' && id > 0 && !accountBriefs[id]) missing.add(id)
    }
  }
  if (missing.size === 0) return
  try {
    const briefs = await getAccountBriefs([...missing])
    for (const brief of briefs) accountBriefs[brief.userId] = brief
  } catch {
    // 姓名补全失败只影响展示，不能让整页数据看起来像加载失败。
  }
}

/** 账号展示名：已注销账号明确标注，找不到摘要时回退编号。 */
function accountName(id: number | null): string {
  if (id == null) return '—'
  const brief = accountBriefs[id]
  if (!brief) return `用户 #${id}`
  return brief.deleted ? `${brief.username}（已注销）` : brief.username
}

/** 业务位中文名；未知值原样展示，便于发现后端新增类型。 */
function bizLabel(bizType: string | null): string {
  if (!bizType) return '未知业务位'
  const option = BIZ_OPTIONS.find((entry) => entry.value === bizType)
  return option?.label ?? bizType
}

/** 封禁来源中文名。 */
function sourceLabel(source: string): string {
  return source === 'ADMIN_MANUAL' ? '手动拉黑' : source === 'MODERATION' ? '违规处置' : source
}

/** 状态中文名。 */
function statusLabel(status: number): string {
  return status === 1 ? '生效' : '已解封'
}

/** 字节数展示；缺失时用短横线，不显示 0 B。 */
function formatSize(size: number | null): string {
  if (size == null || size <= 0) return '大小未知'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

/** 时间展示到分钟。 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 打开手动拉黑对话框并清空上一轮输入。 */
function openBanDialog(): void {
  banDraft.target = ''
  banDraft.reason = ''
  banError.value = ''
  void nextTick(() => banDialog.value?.showModal())
}

/** 关闭手动拉黑对话框；提交期间禁止关闭。 */
function closeBanDialog(): void {
  if (banBusy.value) return
  banDialog.value?.close()
}

/** Escape 统一走关闭逻辑。 */
function onBanCancel(event: Event): void {
  event.preventDefault()
  closeBanDialog()
}

/** 提交手动拉黑；成功后刷新列表并回到第一页。 */
async function submitBan(): Promise<void> {
  if (banBusy.value) return
  const target = banDraft.target.trim()
  if (!target) {
    banError.value = '请输入图片地址或文件键。'
    return
  }
  banBusy.value = true
  banError.value = ''
  try {
    const record = await banImage(target, banDraft.reason.trim() || undefined)
    banDialog.value?.close()
    notify(`已拉黑「${record.originalName || '该图片'}」。`)
    await reload()
  } catch (error) {
    banError.value = describeApiError(error, '拉黑失败，请检查地址或文件键后重试。')
  } finally {
    banBusy.value = false
  }
}

/** 记录待解封记录并打开确认框。 */
function askRevoke(item: ImageBlacklistItem): void {
  revokeTarget.value = item
  revokeError.value = ''
  revokeDescription.value = `解封「${item.originalName || '该图片'}」后，该图片会重新可访问，同一内容也不再被上传拦截。`
  revokeDialogOpen.value = true
}

/** 提交解封；成功后刷新当前筛选结果。 */
async function submitRevoke(): Promise<void> {
  const item = revokeTarget.value
  if (!item || revokeBusy.value) return
  revokeBusy.value = true
  revokeError.value = ''
  try {
    await revokeImageBlacklist(item.id)
    revokeDialogOpen.value = false
    revokeTarget.value = null
    notify(`已解封「${item.originalName || '该图片'}」。`)
    await reload()
  } catch (error) {
    revokeError.value = describeApiError(error, '解封失败，请稍后重试。')
  } finally {
    revokeBusy.value = false
  }
}

/** 打开预览：带令牌取流并生成对象 URL，关闭时释放。 */
async function openPreview(item: ImageBlacklistItem): Promise<void> {
  if (!item.previewAvailable) {
    notify('原始文件已不存在，无法预览。', 'error')
    return
  }
  previewItem.value = item
  previewError.value = ''
  previewLoading.value = true
  releasePreview()
  void nextTick(() => previewDialog.value?.showModal())

  previewAbort = new AbortController()
  const signal = previewAbort.signal
  try {
    const { blob } = await loadImageBlacklistPreview(item.id, signal)
    if (signal.aborted) return
    previewUrl.value = URL.createObjectURL(blob)
  } catch (error) {
    if (!signal.aborted) {
      previewError.value = describeApiError(error, '图片预览失败，请稍后重试。')
    }
  } finally {
    if (!signal.aborted) previewLoading.value = false
  }
}

/** 关闭预览并释放对象 URL；并发请求一并取消。 */
function closePreview(): void {
  previewDialog.value?.close()
  previewItem.value = null
  previewLoading.value = false
  releasePreview()
}

/** Escape 统一走关闭逻辑。 */
function onPreviewCancel(event: Event): void {
  event.preventDefault()
  closePreview()
}

/** 取消预览请求并回收对象 URL。 */
function releasePreview(): void {
  previewAbort?.abort()
  previewAbort = null
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }
}

/** 角色名仅用于辅助判断来源，不在表格里展开成独立列。 */
function accountRole(id: number | null): string {
  if (id == null) return ''
  const brief = accountBriefs[id]
  return brief ? roleLabel(brief.roleCode) : ''
}
</script>

<style scoped>
.image-blacklist-heading-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.image-blacklist-toolbar {
  align-items: center;
}

.image-blacklist-toolbar__select {
  width: auto;
  min-width: 132px;
  flex: 0 0 auto;
  cursor: pointer;
}

.image-blacklist-name {
  display: block;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.image-blacklist-meta,
.image-blacklist-source {
  display: block;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.image-blacklist-reason {
  display: block;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.image-blacklist-more {
  display: flex;
  justify-content: center;
  padding: 16px 0 4px;
}

.image-blacklist-dialog {
  width: min(520px, calc(100vw - 24px));
  padding: 24px;
}

.image-blacklist-preview-dialog {
  width: min(720px, calc(100vw - 24px));
  padding: 24px;
}

/* 预览区限制高度，长图按比例缩放，不撑破对话框。 */
.image-blacklist-preview-frame {
  display: grid;
  min-height: 160px;
  max-height: 62vh;
  place-items: center;
  overflow: auto;
  padding: 12px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-md);
  background: var(--ops-surface-sunken);
}

.image-blacklist-preview-frame img {
  display: block;
  max-width: 100%;
  max-height: 58vh;
  border-radius: var(--ops-radius-sm);
  object-fit: contain;
}

@media (max-width: 640px) {
  .image-blacklist-heading-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .image-blacklist-toolbar__select {
    flex: 1 1 140px;
  }
}
</style>
