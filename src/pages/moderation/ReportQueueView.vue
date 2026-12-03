<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">举报受理</h1>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="load">
        刷新
      </BaseButton>
    </section>

    <p class="ops-inline-note">列表按被举报次数倒序。</p>

    <section class="ops-panel report-filters" aria-label="举报筛选">
      <form class="report-filters__form" @submit.prevent="load">
        <label class="ops-search report-filters__field">
          <span>举报对象</span>
          <select v-model="targetType" class="ops-input" @change="load">
            <option value="">全部对象</option>
            <option value="COMMENT">评论</option>
            <option value="AVATAR">头像</option>
            <option value="NICKNAME">昵称</option>
          </select>
        </label>
        <label class="ops-search report-filters__field">
          <span>处理状态</span>
          <select v-model="status" class="ops-input" @change="load">
            <option value="">全部状态</option>
            <option value="PENDING">待受理</option>
            <option value="PROCESSING">处理中</option>
            <option value="RESOLVED">已处置</option>
            <option value="REJECTED">已驳回</option>
          </select>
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
                <td class="report-target-id" :title="item.targetId">{{ item.targetId }}</td>
                <td>{{ item.reportTypes.join('、') || '—' }}</td>
                <td><strong class="report-count">{{ item.reportCount }}</strong></td>
                <td>{{ formatTime(item.lastReportedAt) }}</td>
                <td>
                  <span class="report-status" :class="`report-status--${item.status.toLowerCase()}`">
                    {{ item.statusLabel }}
                  </span>
                </td>
                <td>
                  <div class="report-actions">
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
import {
  listContentReports,
  resolveContentReports,
  type ReportItem,
  type ReportStatus,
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
  } catch (reason) {
    actionError.value = describeApiError(reason, '举报状态更新失败，请稍后重试。')
  } finally {
    busy.value = false
  }
}

onMounted(load)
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
