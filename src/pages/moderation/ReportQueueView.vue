<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">举报受理</h1>
        <span class="ops-list-count">
          待受理 {{ summary.pending }} · 处理中 {{ summary.processing }} · 今日已处置
          {{ summary.resolvedToday }}
        </span>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
        刷新
      </BaseButton>
    </section>

    <p class="ops-inline-note">列表按被举报次数倒序。</p>

    <section class="ops-panel report-filters" aria-label="举报筛选">
      <form class="report-filters__form" @submit.prevent="load">
        <label class="ops-search report-filters__field">
          <span>举报对象</span>
          <!-- 「全部对象」取空串，组件库按未选择处理，因此同一文案同时用作占位提示。 -->
          <el-select v-model="targetType" placeholder="全部对象" @change="load">
            <el-option value="" label="全部对象" />
            <el-option value="COMMENT" label="评论" />
            <el-option value="AVATAR" label="头像" />
            <el-option value="NICKNAME" label="昵称" />
          </el-select>
        </label>
        <label class="ops-search report-filters__field">
          <span>处理状态</span>
          <el-select v-model="status" placeholder="全部状态" @change="load">
            <el-option value="" label="全部状态" />
            <el-option value="PENDING" label="待受理" />
            <el-option value="PROCESSING" label="处理中" />
            <el-option value="RESOLVED" label="已处置" />
            <el-option value="REJECTED" label="已驳回" />
          </el-select>
        </label>
      </form>
    </section>

    <section class="ops-panel" aria-label="举报队列">
      <TableState
        :loading="loading"
        :error="error"
        :empty="items.length === 0"
        empty-title="没有符合条件的举报"
        empty-description="新的举报会按对象聚合后出现在这里，次数最多的排在最前。"
        @retry="load"
      >
        <div class="ops-table-scroll">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">对象</th>
                <th scope="col">被举报内容</th>
                <th scope="col">被举报账号</th>
                <th scope="col">对象标识</th>
                <th scope="col">举报类型</th>
                <th scope="col">累计次数</th>
                <th scope="col">最近举报</th>
                <th scope="col">状态</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in items" :key="item.targetType + ':' + item.targetId">
                <td>{{ item.targetTypeLabel }}</td>
                <td class="report-content">
                  <img
                    v-if="item.targetType === 'AVATAR' && item.targetContent"
                    class="report-avatar"
                    :src="item.targetContent"
                    :alt="item.targetTypeLabel"
                  />
                  <span v-else-if="item.targetContent" :title="item.targetContent">{{ item.targetContent }}</span>
                  <span v-else>—</span>
                </td>
                <td class="report-account">
                  <template v-if="item.targetUserUuid">
                    <span class="ops-table__primary">{{ item.targetUserName || '未命名账号' }}</span>
                    <span class="ops-table__secondary" :title="item.targetUserUuid">
                      {{ shortUuid(item.targetUserUuid) }}
                    </span>
                  </template>
                  <span v-else class="ops-table__secondary" title="举报未带回作者标识，可按昵称到账号页检索">
                    未定位
                  </span>
                </td>
                <td class="report-target-id" :title="item.targetId">{{ item.targetId }}</td>
                <td>{{ item.reportTypes.join('、') || '—' }}</td>
                <td>
                  <strong class="report-count">{{ item.reportCount }}</strong>
                  <span class="ops-table__secondary">{{ item.reporterCount }} 人举报</span>
                </td>
                <td>{{ formatTime(item.lastReportedAt) }}</td>
                <td>
                  <span class="report-status" :class="`report-status--${item.status.toLowerCase()}`">
                    {{ item.statusLabel }}
                  </span>
                </td>
                <td>
                  <div class="report-actions">
                    <BaseButton
                      v-if="item.targetUserUuid"
                      variant="quiet"
                      @click="goModerate(item)"
                    >
                      去处置
                    </BaseButton>
                    <BaseButton
                      v-if="item.status !== 'PROCESSING'"
                      variant="quiet"
                      :disabled="busy"
                      @click="askResolve(item, 'PROCESSING')"
                    >
                      受理
                    </BaseButton>
                    <BaseButton
                      v-if="item.status !== 'RESOLVED'"
                      variant="quiet"
                      :disabled="busy"
                      @click="askResolve(item, 'RESOLVED')"
                    >
                      已处置
                    </BaseButton>
                    <BaseButton
                      v-if="item.status !== 'REJECTED'"
                      variant="quiet"
                      :disabled="busy"
                      @click="askResolve(item, 'REJECTED')"
                    >
                      驳回
                    </BaseButton>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>

    <ConfirmDialog
      v-model:open="confirmOpen"
      title="确认更新举报状态"
      :description="confirmDescription"
      confirm-label="确认更新"
      :loading="busy"
      :error="actionError"
      @confirm="submitResolve"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  fetchReportSummary,
  listContentReports,
  resolveContentReports,
  type ReportItem,
  type ReportStatus,
  type ReportSummary,
} from '../../api/contentReports.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import TableState from '../../components/TableState.vue'

/**
 * 举报受理页（系统管理员）。
 *
 * 只负责展示服务端按对象聚合后的队列与更新状态；次数、排序、类型映射全部来自后端，
 * 前端不做二次统计，避免筛选后本地计数与数据库不一致。
 */
const items = ref<ReportItem[]>([])
const loading = ref(false)
const error = ref('')
const status = ref('')
const targetType = ref('')
/** 概览计数：按对象去重，与队列行数一致。 */
const summary = ref<ReportSummary>({ pending: 0, processing: 0, resolvedToday: 0, totalReports: 0 })
const router = useRouter()

const confirmOpen = ref(false)
const busy = ref(false)
const actionError = ref('')
const pending = ref<{ item: ReportItem; status: ReportStatus } | null>(null)

const statusLabels: Record<ReportStatus, string> = {
  PENDING: '待受理',
  PROCESSING: '处理中',
  RESOLVED: '已处置',
  REJECTED: '已驳回',
}

const confirmDescription = computed(() => {
  if (!pending.value) return ''
  const { item, status: next } = pending.value
  return `将「${item.targetTypeLabel} ${item.targetId}」的举报状态改为「${statusLabels[next]}」？该对象下的 ${item.reportCount} 条举报会一起更新。`
})

function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date)
}

/** UUID 只展示前 8 位：完整值放 title，够辨认又不会把表格撑开。 */
function shortUuid(value: string): string {
  return value.length > 8 ? value.slice(0, 8) + '…' : value
}

/** 跳到账号页并按该账号定位；账号页负责把 uuid 换成检索条件。 */
function goModerate(item: ReportItem): void {
  if (!item.targetUserUuid) return
  void router.push({ name: 'accounts', query: { userUuid: item.targetUserUuid } })
}

async function load(): Promise<void> {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    items.value = await listContentReports({ status: status.value, targetType: targetType.value })
  } catch (reason) {
    items.value = []
    error.value = describeApiError(reason, '举报队列加载失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}

/** 概览失败不阻断列表：计数是增强信息，队列本身仍可处理。 */
async function loadSummary(): Promise<void> {
  try {
    summary.value = await fetchReportSummary()
  } catch {
    // 保留上一次计数，不弹错打断受理操作。
  }
}

/** 列表与概览一起刷新；状态更新后计数必须同步。 */
function reload(): void {
  void load()
  void loadSummary()
}

function askResolve(item: ReportItem, next: ReportStatus): void {
  pending.value = { item, status: next }
  actionError.value = ''
  confirmOpen.value = true
}

async function submitResolve(): Promise<void> {
  const target = pending.value
  if (!target || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    await resolveContentReports(target.item.targetType, target.item.targetId, target.status)
    confirmOpen.value = false
    pending.value = null
    notify(`已将该对象的举报状态改为「${statusLabels[target.status]}」。`)
    await load()
    await loadSummary()
    // 侧栏角标由布局独立维护，处置后主动通知它刷新，不必等下一次切页。
    window.dispatchEvent(new CustomEvent('admin-report-summary-changed'))
  } catch (reason) {
    actionError.value = describeApiError(reason, '举报状态更新失败，请稍后重试。')
  } finally {
    busy.value = false
  }
}

onMounted(reload)
</script>

<style scoped>
.report-filters__form {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.report-filters__field {
  display: grid;
  min-width: 180px;
  gap: 6px;
  font-size: 12px;
  color: var(--ops-muted);
}

.report-content {
  max-width: 320px;
  overflow-wrap: anywhere;
}

/* 被举报账号列：昵称在上、UUID 前缀在下，未定位时只显示弱提示。 */
.report-account {
  max-width: 180px;
  overflow-wrap: anywhere;
}

.report-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  object-fit: cover;
}

.report-target-id {
  max-width: 220px;
  overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.report-count {
  color: var(--ops-danger);
  font-size: 15px;
}

.report-status {
  display: inline-flex;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
}

.report-status--pending {
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
}

.report-status--processing {
  color: var(--ops-primary);
  background: var(--ops-primary-soft);
}

.report-status--resolved,
.report-status--rejected {
  color: var(--ops-muted);
  background: var(--ops-primary-soft);
}

.report-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
</style>
