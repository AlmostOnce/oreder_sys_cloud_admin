<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">订单工作台</h1>
      </div>
      <BaseButton
        variant="neutral"
        :loading="loading"
        :disabled="loading || !selectedWindowId"
        @click="reload"
      >
        刷新队列
      </BaseButton>
    </section>

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <section class="ops-panel ops-list-panel" aria-label="订单队列">
      <!--
        筛选条沿用公共 .ops-list-toolbar：左筛选、右计数。
        两个下拉收进 .order-toolbar__filters，档口名过长时只让这一组内部换行，
        右侧「已加载 N 条」不会被挤到第二行。
      -->
      <div class="ops-list-toolbar order-toolbar">
        <div class="order-toolbar__filters">
          <label class="order-filter">
            <span>档口</span>
            <el-select
              v-model="selectedWindowId"
              class="order-filter__select order-filter__select--window"
              :disabled="windowsLoading"
              @change="reload"
            >
              <el-option :value="0" label="请选择档口" />
              <el-option
                v-for="window in windows"
                :key="window.windowId"
                :value="window.windowId"
                :label="`${window.windowName}${window.status === 1 ? '' : '（已停用）'}`"
              />
            </el-select>
          </label>
          <label class="order-filter">
            <span>状态</span>
            <el-select
              v-model="statusFilter"
              class="order-filter__select order-filter__select--status"
              @change="reload"
            >
              <el-option
                v-for="option in statusOptions"
                :key="option.value"
                :value="option.value"
                :label="option.label"
              />
            </el-select>
          </label>
        </div>
        <span class="ops-list-count">已加载 {{ orders.length }} 条</span>
      </div>

      <p v-if="windowsError" class="ops-inline-note" role="alert">{{ windowsError }}</p>
      <p v-else-if="windows.length === 0 && !windowsLoading" class="ops-inline-note">
        当前账号没有可管理的档口，无法查看订单队列。
      </p>

      <TableState
        v-if="selectedWindowId"
        :loading="loading"
        :error="loadError"
        :empty="orders.length === 0"
        :empty-title="emptyTitle"
        :empty-description="emptyDescription"
        @retry="reload"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="订单队列，可横向滚动">
          <table class="ops-table order-table">
            <thead>
              <tr>
                <th scope="col">订单</th>
                <th scope="col">菜品</th>
                <th scope="col">金额</th>
                <th scope="col">状态</th>
                <th scope="col">学生备注</th>
                <th scope="col">下单时间</th>
                <th scope="col" class="ops-table__actions-heading">履约</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="order in orders" :key="order.orderId">
                <th scope="row">
                  <span class="ops-table__primary order-no">{{ order.orderNo }}</span>
                  <span class="ops-table__secondary">{{
                    order.windowName || `档口 #${order.windowId}`
                  }}</span>
                </th>
                <td class="order-items">
                  <template v-if="order.items?.length">
                    <span v-for="line in order.items" :key="line.itemId" class="order-items__line">
                      {{ line.productName || '菜品' }}
                      <span v-if="line.specificationText" class="order-items__spec"
                        >（{{ line.specificationText }}）</span
                      >
                      <span class="order-items__qty">× {{ line.fulfillableQuantity }}</span>
                    </span>
                  </template>
                  <span v-else class="ops-table__secondary">—</span>
                </td>
                <td>
                  <span class="ops-table__primary order-amount"
                    >¥ {{ money(order.payableAmount) }}</span
                  >
                  <span v-if="order.discountAmount > 0" class="ops-table__secondary">
                    已优惠 ¥ {{ money(order.discountAmount) }}
                  </span>
                </td>
                <td>
                  <span class="ops-status" :class="statusClass(order.status)">
                    <i aria-hidden="true"></i>{{ order.status }}
                  </span>
                </td>
                <td class="order-remark">
                  <span class="order-remark__text">{{ order.remark || '—' }}</span>
                </td>
                <td>
                  <span class="ops-table__primary">{{ formatTime(order.createdAt) }}</span>
                  <span class="ops-table__secondary">更新 {{ formatTime(order.updatedAt) }}</span>
                </td>
                <td class="ops-table__actions">
                  <BaseButton
                    v-if="order.status === '已支付'"
                    :loading="busyOrderId === order.orderId"
                    :disabled="rowBusy"
                    @click="advance(order, 'PREPARING')"
                  >
                    开始制作
                  </BaseButton>
                  <BaseButton
                    v-else-if="order.status === '制作中'"
                    variant="quiet"
                    :loading="busyOrderId === order.orderId"
                    :disabled="rowBusy"
                    @click="advance(order, 'WAITING_FOR_PICKUP')"
                  >
                    制作完成
                  </BaseButton>
                  <router-link
                    v-else-if="order.status === '待取货'"
                    class="order-pickup-link"
                    to="/pickup"
                  >
                    去核销取餐
                  </router-link>
                  <span v-else class="order-terminal">{{ terminalHint(order.status) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="hasMore" class="order-more">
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

      <div v-else class="ops-table-state" role="status">
        <span class="ops-state-rule" aria-hidden="true"></span>
        <h2>先选择档口</h2>
        <p>选择上方档口查看队列。</p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  advanceOrderStatus,
  listWindowQueue,
  type AdminOrderSummary,
  type ManagerOrderTarget,
  type QueueStatusFilter,
} from '../../api/order-admin.ts'
import { listWindows, type WindowAdmin } from '../../api/catalog.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import TableState from '../../components/TableState.vue'

/**
 * 订单工作台（档口负责人、餐厅经理）。
 *
 * 职责：选择档口后查看订单队列，按合法顺序推进“已支付 → 制作中 → 待取货”。
 * 边界：取餐完成必须走取餐核销接口，本页不提供“标记已完成”；档口管理范围由服务端
 * 再次校验。状态推进成功后使用服务端返回的状态更新当前行，避免乐观写入错误状态。
 */
const windows = ref<WindowAdmin[]>([])
const windowsLoading = ref(false)
const windowsError = ref('')
const selectedWindowId = ref(0)

const statusFilter = ref<QueueStatusFilter>('active')
const orders = ref<AdminOrderSummary[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const loadError = ref('')
const actionError = ref('')
const cursor = ref<string | null>(null)
const hasMore = ref(false)
const busyOrderId = ref<number | null>(null)
const rowBusy = computed(() => busyOrderId.value !== null)

/** 队列状态筛选；active 覆盖已支付、制作中与待取货，是默认出餐视图。 */
const statusOptions: ReadonlyArray<{ value: QueueStatusFilter; label: string }> = [
  { value: 'active', label: '进行中（已支付/制作中/待取货）' },
  { value: 'paid', label: '待接单（已支付）' },
  { value: 'preparing', label: '制作中' },
  { value: 'waiting', label: '待取货' },
  { value: 'all', label: '全部状态' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消/已退款' },
]

/** 空态文案随筛选变化，避免“没有订单”与“筛选后没有结果”混淆。 */
const emptyTitle = computed(() =>
  statusFilter.value === 'all' ? '该档口还没有订单' : '没有符合筛选的订单',
)
const emptyDescription = computed(() =>
  statusFilter.value === 'all' ? '学生支付后订单会出现在这里。' : '可以切换状态查看其他订单。',
)

onMounted(() => {
  void loadWindows()
})

/** 读取当前账号范围内的档口，默认选择第一个，减少额外点击。 */
async function loadWindows(): Promise<void> {
  windowsLoading.value = true
  windowsError.value = ''
  try {
    windows.value = await listWindows()
    const firstWindow = windows.value[0]
    if (firstWindow && selectedWindowId.value === 0) {
      selectedWindowId.value = firstWindow.windowId
      await reload()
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

/** 切换档口或状态后从第一页重新读取。 */
async function reload(): Promise<void> {
  if (!selectedWindowId.value) {
    orders.value = []
    return
  }
  loading.value = true
  loadError.value = ''
  cursor.value = null
  hasMore.value = false
  try {
    const page = await listWindowQueue(selectedWindowId.value, statusFilter.value)
    orders.value = page.items
    cursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    loadError.value = describeApiError(error, '订单队列加载失败，请稍后重试。', {
      forbidden: '当前账号没有查看该档口订单的权限。',
      notFound: '档口不存在或不在当前账号的管理范围内。',
    })
  } finally {
    loading.value = false
  }
}

/** 按游标追加下一页。 */
async function loadMore(): Promise<void> {
  if (!hasMore.value || loadingMore.value || cursor.value === null) return
  loadingMore.value = true
  try {
    const page = await listWindowQueue(selectedWindowId.value, statusFilter.value, cursor.value)
    orders.value = [...orders.value, ...page.items]
    cursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    actionError.value = describeApiError(error, '加载更多订单失败，请重新刷新队列。')
  } finally {
    loadingMore.value = false
  }
}

/** 推进单笔订单状态；成功后用服务端返回的状态更新当前行。 */
async function advance(order: AdminOrderSummary, target: ManagerOrderTarget): Promise<void> {
  if (busyOrderId.value !== null) return
  busyOrderId.value = order.orderId
  actionError.value = ''
  try {
    const result = await advanceOrderStatus(order.orderId, target)
    orders.value = orders.value.map((item) =>
      item.orderId === order.orderId ? { ...item, status: result.status } : item,
    )
    notify(`${order.orderNo} 已更新为「${result.status}」。`)
    window.dispatchEvent(new Event('admin-todo-changed'))
  } catch (error) {
    actionError.value = describeApiError(error, '订单状态推进失败，请刷新队列后重试。', {
      forbidden: '当前账号没有推进该订单的权限。',
      notFound: '订单不存在或不在当前档口范围内。',
      conflict: '订单状态已变化，请刷新队列后再操作。',
    })
  } finally {
    busyOrderId.value = null
  }
}

/** 终态提示：不再提供操作，避免误解为可以回退。 */
function terminalHint(status: string): string {
  if (status === '已完成') return '已完成'
  if (status === '已退款') return '已退款'
  if (status === '已取消') return '已取消'
  return '无需操作'
}

/** 状态徽标配色。 */
function statusClass(status: string): string {
  if (status === '已支付' || status === '制作中') return 'ops-status--open'
  if (status === '待取货') return 'ops-status--active'
  if (status === '已取消' || status === '已退款') return 'ops-status--inactive'
  return 'ops-status--active'
}

/** 金额展示，保留两位小数；数值来自后端。 */
function money(value: number | null | undefined): string {
  if (value === null || value === undefined) return '0.00'
  return Number(value).toFixed(2)
}

/** 时间展示到分钟。 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style scoped>
/*
 * 订单工作台私有样式。
 *
 * 列表骨架（筛选条、表格、状态胶囊、空态、加载态）全部沿用 operations.css 的
 * .ops-list-toolbar / .ops-search / .ops-table / .ops-status / .ops-table-state，
 * 这里只补本页特有三件事：
 * 1. 档口与状态两个筛选的排布（工具条内的空间分配）；
 * 2. 订单号等宽字体与备注两行截断（列宽稳定，扫读不串行）；
 * 3. 「去核销取餐」这个站内链接的按钮化外观（操作列三个入口同一基线）。
 * 颜色、圆角、阴影、时长一律引用 --ops-* 令牌，页面内不出现新的十六进制色值。
 */
.order-toolbar {
  flex-wrap: wrap;
  row-gap: 10px;
}

/* 筛选组独立成行：档口名很长时只在这一组内部换行，右侧计数仍贴在行尾。 */
.order-toolbar__filters {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
}

.order-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12px;
  white-space: nowrap;
}

/* 标签列不参与收缩：窄容器下曾把「档口」压成两行。 */
.order-filter > span {
  flex: 0 0 auto;
}

/*
 * 组件库下拉不再按内容自适应，改为固定宽度：档口列容纳「名称 +（已停用）」，
 * 状态列容纳最长的一项文案；窄屏媒体查询里再放开到 100%。
 */
.order-filter .order-filter__select--window {
  width: 240px;
}

.order-filter .order-filter__select--status {
  width: 260px;
}

.order-filter .order-filter__select :deep(.el-select__wrapper) {
  min-height: 36px;
  font-size: 12.5px;
}

/*
 * 订单号用等宽字体：同列数字宽度一致，滚动比对时不至于左右跳动。
 * 字号比正文小半档，避免比金额更抢眼。
 */
.order-no {
  font-family: var(--font-mono);
  font-size: 12.5px;
  letter-spacing: 0.01em;
}

.order-amount {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

/*
 * 出餐菜品：一行明细占一段，份数用等宽数字突出；规格文字退到次要色，
 * 让店主先扫菜名与份数，再看规格。单元格限宽，长列表靠换行而不是撑宽表格。
 */
.order-items {
  max-width: 240px;
}

.order-items__line {
  display: block;
  color: var(--ops-ink);
  font-size: 12px;
  line-height: 1.5;
}

.order-items__spec {
  color: var(--ops-muted);
}

.order-items__qty {
  color: var(--ops-ink-secondary);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

/* 备注截断到两行：长文本不再把整行撑高，完整内容仍在订单详情里。
 * 截断写在单元格内的 span 上而不是 td 上——td 一旦改掉 display: table-cell，
 * 列宽与分隔线会脱离表格布局，改用内层块级截断最稳。
 */
.order-remark {
  max-width: 220px;
}

.order-remark__text {
  display: -webkit-box;
  overflow: hidden;
  color: var(--ops-muted);
  font-size: 12px;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* 七列在窄屏依次压缩会挤成竖排，给一个下限让横向滚动接管。 */
.order-table {
  min-width: 1000px;
}

/*
 * 「去核销取餐」是站内跳转，语义必须保持链接；外观做成与安静按钮同高同圆角，
 * 让操作列的主按钮、次按钮、链接落在同一条基线上，不会一高一低。
 */
.order-pickup-link {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  padding: 0 10px;
  border-radius: var(--ops-radius-control);
  color: var(--ops-primary);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.order-pickup-link:hover {
  background: var(--ops-primary-soft);
}

.order-pickup-link:active {
  transform: scale(0.97);
}

.order-terminal {
  color: var(--ops-muted);
  font-size: 12px;
}

/* 分页按钮与表格之间补一条区段线，和退款、工单队列的尾部保持一致。 */
.order-more {
  display: flex;
  justify-content: center;
  padding: 14px 16px;
  border-top: 1px solid var(--ops-border-soft);
}

@media (max-width: 760px) {
  .order-toolbar__filters {
    width: 100%;
  }

  /* 窄屏每行一个筛选项：标签在左、下拉占满剩余宽度，避免只露出半个档口名。 */
  .order-filter {
    flex: 1 1 100%;
  }

  .order-filter .order-filter__select {
    width: 100%;
    min-width: 0;
    max-width: none;
  }
}

/* 减少动态：只保留颜色与背景变化，取消按下回缩。 */
@media (prefers-reduced-motion: reduce) {
  .order-pickup-link {
    transition-property: color, background-color;
  }

  .order-pickup-link:active {
    transform: none;
  }
}
</style>
