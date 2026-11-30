<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">售后与资金</p>
        <h1 id="page-title">退款审批</h1>
        <p class="ops-page-lead">{{ scopeLead }}</p>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
        刷新队列
      </BaseButton>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="退款队列">
      <div class="ops-list-toolbar">
        <span class="refund-queue-caption">按申请时间倒序，每页最多 20 条</span>
        <span class="ops-list-count">已加载 {{ records.length }} 条</span>
      </div>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="records.length === 0"
        :empty-title="emptyTitle"
        :empty-description="emptyDescription"
        @retry="reload"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="退款队列，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">退款单</th>
                <th scope="col">菜品</th>
                <th scope="col">金额</th>
                <th scope="col">申请原因</th>
                <th scope="col">状态</th>
                <th scope="col">申请时间</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="record in records" :key="record.refundId">
                <th scope="row">
                  <span class="ops-table__primary">{{ record.refundNo }}</span>
                  <span class="ops-table__secondary">订单 {{ record.orderId }}</span>
                </th>
                <td>
                  <span class="ops-table__primary">{{ record.productName }}</span>
                  <span class="ops-table__secondary">{{ record.quantity }} 份</span>
                </td>
                <td class="refund-amount">¥ {{ money(record.amount) }}</td>
                <td class="refund-reason">{{ record.reason || '—' }}</td>
                <td>
                  <span class="ops-status" :class="statusClass(record.status)">
                    <i aria-hidden="true"></i>{{ statusLabel(record.status) }}
                  </span>
                </td>
                <td>
                  <span class="ops-table__primary">{{ formatTime(record.createdAt) }}</span>
                  <span class="ops-table__secondary">截止 {{ formatTime(record.dueAt) }}</span>
                </td>
                <td class="ops-table__actions">
                  <BaseButton variant="quiet" @click="openDecision(record)">审批</BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="hasMore" class="refund-more">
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

    <dialog ref="decisionDialog" class="ops-dialog" @cancel="onDecisionCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitDecision">
        <div class="ops-dialog__header">
          <span class="ops-dialog__eyebrow">退款审批</span>
          <h2>{{ selected?.productName }} · {{ selected?.quantity }} 份</h2>
          <p>退款金额 ¥ {{ money(selected?.amount) }}。审批说明会写入轨迹，学生可以看到。</p>
        </div>

        <p v-if="decisionError" class="ops-alert ops-alert--error" role="alert">
          {{ decisionError }}
        </p>

        <fieldset class="decision-options">
          <legend>审批结果</legend>
          <label>
            <input v-model="approve" type="radio" :value="true" name="decision-result" />
            同意退款
          </label>
          <label>
            <input v-model="approve" type="radio" :value="false" name="decision-result" />
            拒绝申请
          </label>
        </fieldset>

        <label v-if="approve" class="decision-restock">
          <input v-model="restock" type="checkbox" />
          <span>同意后回补库存（已完成订单不会回补）</span>
        </label>

        <FormField
          id="decision-reason"
          label="审批说明"
          description="同意或拒绝都必须填写，最长 500 字。"
          :error="reasonError"
          required
        >
          <textarea
            id="decision-reason"
            v-model="reason"
            class="ops-input decision-reason-input"
            rows="3"
            maxlength="500"
            :disabled="busy"
            :aria-invalid="!!reasonError"
            :aria-describedby="reasonError ? 'decision-reason-error' : 'decision-reason-hint'"
          ></textarea>
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="busy" @click="closeDecision">取消</BaseButton>
          <BaseButton
            :variant="approve ? 'primary' : 'danger'"
            type="submit"
            :loading="busy"
            :disabled="busy"
          >
            {{ approve ? '确认同意' : '确认拒绝' }}
          </BaseButton>
        </div>
      </form>
    </dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { describeApiError } from '../../api/http.ts'
import {
  decideRefund,
  listManagedRefunds,
  type RefundRecord,
  type RefundStatus,
} from '../../api/orders.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 退款审批页。
 *
 * 职责：展示当前账号可处理的退款队列，提交同意/拒绝决定并记录审批说明。
 * 权限：档口负责人只处理待审批，餐厅经理与总经理处理学生升级的争议；
 * 后端按角色与窗口范围裁剪数据，前端不自行放行。
 * 边界：审批不可撤销且涉及资金，提交前必须二次确认；请求期间禁止重复提交。
 * 分页：沿用后端主键倒序游标，不伪造总数或页码。
 */
const auth = useAuthStore()
/** 当前已加载的退款记录，切换筛选或刷新时整体替换。 */
const records = ref<RefundRecord[]>([])
/** 下一页游标；null 表示没有更多数据。 */
const nextCursor = ref<string | null>(null)
/** 后端是否还有下一页。 */
const hasMore = ref(false)
const loading = ref(false)
const loadingMore = ref(false)
const loadError = ref('')
/** 当前打开审批对话框的退款记录。 */
const selected = ref<RefundRecord | null>(null)
const approve = ref(true)
const restock = ref(false)
const reason = ref('')
const reasonError = ref('')
const decisionError = ref('')
const busy = ref(false)
const decisionDialog = ref<HTMLDialogElement | null>(null)

/** 页面导语按角色说明当前队列口径。 */
const scopeLead = computed(() => {
  const role = auth.profile?.roleCode
  if (role === 'GENERAL_MANAGER') return '查看并处理全平台学生升级的退款争议。'
  if (role === 'RESTAURANT_MANAGER') return '处理本餐厅范围内学生升级的退款争议。'
  return '处理当前档口待审批的退款申请，超过处理时限后系统会自动同意。'
})

const emptyTitle = computed(() =>
  auth.profile?.roleCode === 'STALL_MANAGER' ? '当前没有待审批的退款' : '当前没有待处理的争议退款',
)

const emptyDescription = computed(() =>
  auth.profile?.roleCode === 'STALL_MANAGER'
    ? '新的退款申请会出现在这里，也可以稍后刷新队列。'
    : '学生升级为争议后才会进入管理队列。',
)

onMounted(() => {
  void reload()
})

/** 重新拉取第一页；刷新时保留列表直到新数据返回，避免整页闪烁。 */
async function reload(): Promise<void> {
  if (loading.value) return
  loading.value = true
  loadError.value = ''
  try {
    const page = await listManagedRefunds(null)
    records.value = page.items
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    loadError.value = describeApiError(error, '退款队列加载失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}

/** 按游标追加下一页，并按 refundId 去重，避免重复点击造成重复行。 */
async function loadMore(): Promise<void> {
  if (loadingMore.value || !nextCursor.value) return
  loadingMore.value = true
  try {
    const page = await listManagedRefunds(nextCursor.value)
    const known = new Set(records.value.map((record) => record.refundId))
    records.value = [
      ...records.value,
      ...page.items.filter((record) => !known.has(record.refundId)),
    ]
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    notify(describeApiError(error, '加载更多失败，请稍后重试。'), 'info')
  } finally {
    loadingMore.value = false
  }
}

/** 打开审批对话框，默认同意并沿用申请时的回补建议。 */
async function openDecision(record: RefundRecord): Promise<void> {
  selected.value = record
  approve.value = true
  restock.value = record.restock
  reason.value = ''
  reasonError.value = ''
  decisionError.value = ''
  await nextTick()
  decisionDialog.value?.showModal()
}

/** 请求期间禁止关闭，避免结果返回时对话框已不存在。 */
function closeDecision(): void {
  if (busy.value) return
  decisionDialog.value?.close()
  selected.value = null
}

/** 原生 Escape 关闭前先走统一关闭逻辑。 */
function onDecisionCancel(event: Event): void {
  event.preventDefault()
  closeDecision()
}

/** 校验审批说明并提交决定；成功后把该记录移出队列。 */
async function submitDecision(): Promise<void> {
  if (!selected.value || busy.value) return
  reasonError.value = ''
  decisionError.value = ''
  const trimmedReason = reason.value.trim()
  if (!trimmedReason) {
    reasonError.value = '请填写审批说明。'
    return
  }
  busy.value = true
  try {
    await decideRefund(selected.value.refundId, {
      approve: approve.value,
      restock: approve.value && restock.value,
      reason: trimmedReason,
    })
    const refundId = selected.value.refundId
    records.value = records.value.filter((record) => record.refundId !== refundId)
    decisionDialog.value?.close()
    selected.value = null
    notify(approve.value ? '退款已批准，资金处理由支付服务继续完成。' : '退款申请已拒绝。')
  } catch (error) {
    decisionError.value = describeApiError(error, '审批提交失败，请稍后重试。', {
      forbidden: '当前账号没有审批这笔退款的权限。',
      notFound: '退款记录不存在或已不在当前管理范围内。',
      conflict: '退款状态已变化，请关闭后刷新队列。',
    })
  } finally {
    busy.value = false
  }
}

/** 退款状态中文名；未知状态原样展示，便于排查后端新增枚举。 */
function statusLabel(status: RefundStatus): string {
  const labels: Record<RefundStatus, string> = {
    PENDING: '待审批',
    APPEALED: '争议介入',
    APPROVED: '已批准',
    PROCESSING: '退款处理中',
    SUCCESS: '退款成功',
    REJECTED: '已拒绝',
    CLOSED: '已关闭',
  }
  return labels[status] ?? status
}

/** 状态徽标配色：待处理用警示色，完成态用绿色，终态用中性色。 */
function statusClass(status: RefundStatus): string {
  if (status === 'PENDING' || status === 'APPEALED') return 'ops-status--open'
  if (status === 'APPROVED' || status === 'PROCESSING' || status === 'SUCCESS')
    return 'ops-status--active'
  return 'ops-status--inactive'
}

/** 金额统一保留两位小数，前端不重新计算退款金额。 */
function money(value: number | undefined): string {
  return Number(value ?? 0).toFixed(2)
}

/** 后端 LocalDateTime 无时区，按浏览器本地时间展示到分钟。 */
function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value || '—'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}
</script>

<style scoped>
/* 退款队列：原因列限制宽度，金额使用等宽数字，避免表格被长文本撑开。 */
.refund-queue-caption {
  color: var(--ops-muted);
  font-size: 12px;
}

.refund-amount {
  color: var(--ops-ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.refund-reason {
  max-width: 260px;
  color: var(--ops-ink-secondary);
  line-height: 1.6;
}

.refund-more {
  display: flex;
  justify-content: center;
  padding: 16px;
  border-top: 1px solid var(--ops-border-soft);
}

.ops-dialog {
  width: min(520px, calc(100vw - 24px));
  padding: 24px;
}

.decision-options {
  display: flex;
  gap: 20px;
  margin: 0 0 4px;
  padding: 0;
  border: 0;
}

.decision-options legend {
  margin-bottom: 8px;
  color: var(--ops-ink);
  font-size: 12px;
  font-weight: 500;
}

.decision-options label,
.decision-restock {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-ink);
  font-size: 13px;
}

.decision-restock {
  color: var(--ops-ink-secondary);
}

.decision-reason-input {
  min-height: 88px;
  padding: 10px 12px;
  resize: vertical;
  line-height: 1.6;
}

@media (max-width: 900px) {
  .refund-reason {
    max-width: 180px;
  }
}

@media (max-width: 640px) {
  .refund-queue-caption {
    display: none;
  }
}
</style>
