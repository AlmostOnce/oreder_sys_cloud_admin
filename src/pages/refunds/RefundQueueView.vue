<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">退款审批</h1>
      </div>
      <BaseButton
        variant="neutral"
        :loading="loading"
        :disabled="loading || !hasWindowSelection"
        @click="reload"
      >
        刷新队列
      </BaseButton>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="退款队列">
      <!--
        筛选条沿用公共 .ops-list-toolbar：左筛选、右计数。
        档口选择是必需的：服务端对非全平台范围的账号要求 windowId，
        不传会直接 400「请选择权限范围内的店铺」，页面必须先选定档口再查队列。
      -->
      <div class="ops-list-toolbar refund-toolbar">
        <div class="refund-toolbar__filters">
          <label class="refund-filter">
            <span>档口</span>
            <el-select
              v-model="selectedWindowId"
              class="refund-filter__select"
              :disabled="windowsLoading"
              @change="onWindowChange"
            >
              <el-option :value="0" :label="isGeneralManager ? '全部档口' : '请选择档口'" />
              <el-option
                v-for="window in windows"
                :key="window.windowId"
                :value="window.windowId"
                :label="`${window.windowName}${window.status === 0 ? '（已停用）' : ''}`"
              />
            </el-select>
          </label>
          <span class="refund-queue-caption">每页最多 20 条</span>
        </div>
        <span class="ops-list-count">已加载 {{ records.length }} 条</span>
      </div>

      <p v-if="windowsError" class="ops-inline-note" role="alert">{{ windowsError }}</p>
      <p
        v-else-if="!hasWindowSelection && !windowsLoading"
        class="ops-inline-note"
      >
        当前账号没有可管理的档口，无法查看退款队列。
      </p>

      <TableState
        v-if="hasWindowSelection"
        :loading="loading"
        :error="loadError"
        :empty="records.length === 0"
        :empty-title="emptyTitle"
        :empty-description="emptyDescription"
        @retry="reload"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="退款队列，可横向滚动">
          <table class="ops-table refund-table">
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
                  <span class="ops-table__primary refund-no">{{ record.refundNo }}</span>
                  <span class="ops-table__secondary">订单 {{ record.orderId }}</span>
                </th>
                <td>
                  <span class="ops-table__primary">{{ record.productName }}</span>
                  <span class="ops-table__secondary">{{ record.quantity }} 份</span>
                </td>
                <td class="refund-amount">¥ {{ money(record.amount) }}</td>
                <td class="refund-reason">
                  <span class="refund-reason__text">{{ record.reason || '—' }}</span>
                </td>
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

    <dialog ref="decisionDialog" class="ops-dialog refund-dialog" @cancel="onDecisionCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitDecision">
        <div class="ops-dialog__header">
          <h2>{{ selected?.productName }} · {{ selected?.quantity }} 份</h2>
          <p>退款金额 ¥ {{ money(selected?.amount) }}</p>
        </div>

        <p v-if="decisionError" class="ops-alert ops-alert--error" role="alert">
          {{ decisionError }}
        </p>

        <!--
          审批结果做成两张可选卡片而不是两个裸圆点：命中面积更大，
          资金类决定误点对面的代价高；选中态用主色描边加蜂蜜金软底表示。
          原生 radio 保留，键盘方向键切换与读屏播报都不受影响。
        -->
        <fieldset class="decision-options">
          <legend>审批结果</legend>
          <div class="decision-options__row">
            <label class="decision-option">
              <input v-model="approve" type="radio" :value="true" name="decision-result" />
              <span>同意退款</span>
            </label>
            <label class="decision-option">
              <input v-model="approve" type="radio" :value="false" name="decision-result" />
              <span>拒绝申请</span>
            </label>
          </div>
        </fieldset>

        <label v-if="approve" class="decision-restock">
          <input v-model="restock" type="checkbox" />
          <span>同意后回补库存</span>
        </label>

        <FormField
          id="decision-reason"
          label="审批说明"
          description="最长 500 字。"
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
import { listWindows } from '../../api/catalog.ts'
import { listBrowseWindows } from '../../api/reviews.ts'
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
 * 档口筛选选项。
 *
 * 两个来源字段不同：管理端窗口接口带启停状态，顾客侧摘要没有，统一成筛选需要的最小集合。
 */
interface RefundWindowOption {
  windowId: number
  windowName: string
  status: number
}

/**
 * 退款审批页。
 *
 * 职责：展示当前账号可处理的退款队列，提交同意/拒绝决定并记录审批说明。
 * 权限：档口负责人只处理待审批，餐厅经理与总经理处理学生升级的争议；
 * 后端按角色与窗口范围裁剪数据，前端不自行放行。
 * 边界：审批不可撤销且涉及资金，提交前必须二次确认；请求期间禁止重复提交。
 * 分页：沿用后端主键倒序游标，不伪造总数或页码。
 * 档口：非全平台范围的账号必须带 windowId，页面先选档口再查队列。
 */
const auth = useAuthStore()
/** 总经理持平台范围，可跨档口查看争议，因此允许「全部档口」。 */
const isGeneralManager = computed(() => auth.profile?.roleCode === 'GENERAL_MANAGER')
/** 当前已加载的退款记录，切换筛选或刷新时整体替换。 */
const records = ref<RefundRecord[]>([])
/** 档口筛选选项；档口负责人通常只有一项。 */
const windows = ref<RefundWindowOption[]>([])
const windowsLoading = ref(false)
const windowsError = ref('')
/** 选中的档口；0 表示未选择（总经理的 0 表示全部档口）。 */
const selectedWindowId = ref(0)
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

const emptyTitle = computed(() =>
  auth.profile?.roleCode === 'STALL_MANAGER' ? '当前没有待审批的退款' : '当前没有待处理的争议退款',
)

const emptyDescription = computed(() =>
  auth.profile?.roleCode === 'STALL_MANAGER'
    ? '新的退款申请会出现在这里。'
    : '学生升级为争议后会出现在这里。',
)

/**
 * 是否已经具备查询条件：总经理可看全部，其余角色必须先选中档口。
 */
const hasWindowSelection = computed(
  () => isGeneralManager.value || selectedWindowId.value > 0,
)

onMounted(() => {
  void bootstrap()
})

/** 先取档口，再按默认选中项拉第一页；避免带着空 windowId 打出一次必失败请求。 */
async function bootstrap(): Promise<void> {
  await loadWindows()
  if (hasWindowSelection.value) await reload()
}

/**
 * 读取可选档口。
 *
 * 档口负责人与餐厅经理走管理端窗口接口，服务端按管理范围裁剪并包含已停用档口；
 * 总经理没有该接口的访问权，改用顾客侧启用档口列表。
 */
async function loadWindows(): Promise<void> {
  windowsLoading.value = true
  windowsError.value = ''
  try {
    if (isGeneralManager.value) {
      windows.value = (await listBrowseWindows()).map((window) => ({
        windowId: window.windowId,
        windowName: window.windowName,
        status: 1,
      }))
      return
    }
    windows.value = (await listWindows()).map((window) => ({
      windowId: window.windowId,
      windowName: window.windowName,
      status: window.status,
    }))
    const firstWindow = windows.value[0]
    if (firstWindow && selectedWindowId.value === 0) {
      selectedWindowId.value = firstWindow.windowId
    }
  } catch (error) {
    windows.value = []
    windowsError.value = describeApiError(error, '档口列表加载失败，请稍后重试。', {
      forbidden: '当前账号没有读取档口列表的权限。',
    })
  } finally {
    windowsLoading.value = false
  }
}

/** 当前查询用的档口：总经理的 0 表示不限档口，其余角色必须给出具体档口。 */
function currentWindowId(): number | null {
  return selectedWindowId.value > 0 ? selectedWindowId.value : null
}

/** 切换档口后旧游标与旧记录都失效，必须从第一页重来。 */
function onWindowChange(): void {
  records.value = []
  nextCursor.value = null
  hasMore.value = false
  void reload()
}

/** 重新拉取第一页；刷新时保留列表直到新数据返回，避免整页闪烁。 */
async function reload(): Promise<void> {
  if (loading.value) return
  if (!hasWindowSelection.value) {
    records.value = []
    nextCursor.value = null
    hasMore.value = false
    return
  }
  loading.value = true
  loadError.value = ''
  try {
    const page = await listManagedRefunds(currentWindowId())
    records.value = page.items
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    loadError.value = describeApiError(error, '退款队列加载失败，请稍后重试。', {
      forbidden: '当前账号没有查看该档口退款的权限。',
      notFound: '档口不存在或不在当前账号的管理范围内。',
    })
  } finally {
    loading.value = false
  }
}

/** 按游标追加下一页，并按 refundId 去重，避免重复点击造成重复行。 */
async function loadMore(): Promise<void> {
  if (loadingMore.value || !nextCursor.value) return
  loadingMore.value = true
  try {
    const page = await listManagedRefunds(currentWindowId(), nextCursor.value)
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
    // 拒绝不是终点：学生可以把 REJECTED 升级为 APPEALED，之后由餐厅经理或总经理裁决。
    notify(
      approve.value
        ? '退款已批准（待执行），资金处理由支付服务继续完成。'
        : '退款申请已拒绝，学生可请求餐厅经理介入。',
    )
    window.dispatchEvent(new Event('admin-todo-changed'))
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
/*
 * 退款审批页私有样式。
 *
 * 列表骨架（面板、筛选条、表格、状态胶囊、加载/空态）沿用 operations.css 的公共类，
 * 这里只补本页特有内容：
 * 1. 队列头部的说明与计数排布；
 * 2. 退款单号、金额的等宽数字，以及申请原因两行截断（列宽稳定，长文本不撑开表格）；
 * 3. 审批对话框：只收窄宽度，进场面板、16px 圆角、玻璃底与遮罩模糊全部由
 *    .ops-dialog 提供，页面不再重复声明；
 * 4. 审批结果改成两张可选卡片，选中态用主色描边 + 蜂蜜金软底。
 * 所有颜色、圆角、阴影、时长引用 --ops-* 令牌，页面内不写死新的十六进制色值。
 */
/* 筛选条允许换行：档口名很长时只让筛选组内部换行，右侧计数仍贴在行尾。 */
.refund-toolbar {
  flex-wrap: wrap;
  row-gap: 10px;
}

.refund-toolbar__filters {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
}

.refund-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12px;
  white-space: nowrap;
}

/* 标签列不参与收缩，窄容器下不会把「档口」压成两行。 */
.refund-filter > span {
  flex: 0 0 auto;
}

/* 下拉固定宽度，容纳「名称 +（已停用）」；窄屏媒体查询里再放开到整行。 */
.refund-filter .refund-filter__select {
  width: 240px;
}

/* 与订单工作台的筛选下拉同高，两页来回切换时基线不跳。 */
.refund-filter .refund-filter__select :deep(.el-select__wrapper) {
  min-height: 36px;
}

.refund-queue-caption {
  color: var(--ops-muted);
  font-size: 12px;
}

/* 七列在窄屏依次压缩会挤成竖排，给一个下限让横向滚动接管。 */
.refund-table {
  min-width: 940px;
}

/* 退款单号用等宽字体，与订单号同一套数字字形，跨页面扫读更快。 */
.refund-no {
  font-family: var(--font-mono);
  font-size: 12.5px;
  letter-spacing: 0.01em;
}

/* 金额是这一列的判断依据，字重加粗并锁死等宽数字，两位小数永远对齐。 */
.refund-amount {
  color: var(--ops-ink);
  font-family: var(--font-mono);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  white-space: nowrap;
}

/*
 * 申请原因截断到两行：完整表述在审批对话框里，列表只做扫读。
 * 截断写在内层 span 上：td 一旦改成非 table-cell 的 display，
 * 列宽与分隔线会脱离表格布局，内层块级截断才不会影响表格结构。
 */
.refund-reason {
  max-width: 260px;
}

.refund-reason__text {
  display: -webkit-box;
  overflow: hidden;
  color: var(--ops-ink-secondary);
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* 分页按钮与表格之间补一条区段线，和订单、工单队列的尾部一致。 */
.refund-more {
  display: flex;
  justify-content: center;
  padding: 14px 16px;
  border-top: 1px solid var(--ops-border-soft);
}

/*
 * 对话框只收窄宽度：内边距由 .ops-dialog__form 的 24px 统一提供，
 * 这里必须显式复位为 0，否则内外两层内边距叠加成 48px，内容被挤成窄条。
 */
.refund-dialog {
  width: min(540px, calc(100vw - 24px));
  padding: 0;
}

.decision-options {
  margin: 0;
  padding: 0;
  border: 0;
}

.decision-options legend {
  margin-bottom: 8px;
  color: var(--ops-ink-secondary);
  font-size: 12px;
  font-weight: 500;
}

/* 两项等宽并排：拒绝与同意在视觉上同权，不用大小暗示推荐项。 */
.decision-options__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

/*
 * 选项卡片：8px 圆角（控件档）、半透明白底，与对话框玻璃底叠出层次。
 * 只动描边、底色、阴影与按下回缩，不改宽高，两项不会互相推挤。
 */
.decision-option {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  background: var(--ops-glass);
  font-size: 13px;
  cursor: pointer;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.decision-option:hover {
  border-color: var(--ops-border-strong);
}

.decision-option:active {
  transform: scale(0.99);
}

/* 选中态：主色描边 + 主色软底 + 内侧金色细线，与侧栏选中胶囊同一套语言。 */
.decision-option:has(input:checked) {
  border-color: var(--ops-primary);
  color: var(--ops-primary);
  background: var(--ops-primary-soft);
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
  font-weight: 500;
}

/* 键盘聚焦到卡片内的 radio 时，整张卡片一并描边，焦点位置不会只落在小圆点上。 */
.decision-option:has(input:focus-visible) {
  border-color: var(--ops-primary);
  box-shadow: var(--ops-focus-ring-inset);
}

/* 卡片已经画出焦点轮廓，原生圆点不再叠一圈偏移到卡片外的小外框。 */
.decision-option input:focus-visible,
.decision-restock input:focus-visible {
  outline: none;
}

/* 原生圆点只染成主色，形状与键盘行为都不改。 */
.decision-option input,
.decision-restock input {
  accent-color: var(--ops-primary);
}

.decision-restock {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-ink-secondary);
  font-size: 12.5px;
  cursor: pointer;
}

/* 审批说明：多行固定 96px 起，留出三行可见高度，仍可手动拉高。 */
.decision-reason-input {
  min-height: 96px;
  padding: 10px 12px;
  line-height: 1.6;
  resize: vertical;
}

@media (max-width: 900px) {
  .refund-reason {
    max-width: 180px;
  }
}

@media (max-width: 760px) {
  .refund-toolbar__filters {
    width: 100%;
  }

  /* 窄屏筛选项占满一行：标签在左、下拉吃掉剩余宽度，不会只露出半个档口名。 */
  .refund-filter {
    flex: 1 1 100%;
  }

  .refund-filter .refund-filter__select {
    width: 100%;
  }
}

@media (max-width: 640px) {
  .refund-queue-caption {
    display: none;
  }
}

@media (max-width: 520px) {
  /* 窄屏两项竖排，避免卡片里的中文标签被压成两行。 */
  .decision-options__row {
    grid-template-columns: 1fr;
  }
}

/* 减少动态：按下不回缩，只保留颜色与阴影变化。 */
@media (prefers-reduced-motion: reduce) {
  .decision-option {
    transition-property: color, border-color, background-color, box-shadow;
  }

  .decision-option:active {
    transform: none;
  }
}
</style>
