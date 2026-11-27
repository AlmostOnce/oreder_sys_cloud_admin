<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">履约与出餐</p>
        <h1 id="page-title">订单工作台</h1>
        <p class="ops-page-lead">
          按档口查看已支付订单，推进制作与出餐。取餐完成必须回到取餐核销页，用学生出示的取餐码确认，工作台不能代替核销。
        </p>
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
      <div class="ops-list-toolbar order-toolbar">
        <label class="order-filter">
          <span>档口</span>
          <select
            v-model.number="selectedWindowId"
            class="ops-input"
            :disabled="windowsLoading"
            @change="reload"
          >
            <option :value="0">请选择档口</option>
            <option v-for="window in windows" :key="window.windowId" :value="window.windowId">
              {{ window.windowName }}{{ window.status === 1 ? '' : '（已停用）' }}
            </option>
          </select>
        </label>
        <label class="order-filter">
          <span>状态</span>
          <select v-model="statusFilter" class="ops-input" @change="reload">
            <option v-for="option in statusOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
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
                  <span class="ops-table__primary">{{ order.orderNo }}</span>
                  <span class="ops-table__secondary">{{
                    order.windowName || `档口 #${order.windowId}`
                  }}</span>
                </th>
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
                <td class="order-remark">{{ order.remark || '—' }}</td>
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
        <p>订单队列按档口隔离，选择上方档口后才会读取数据。</p>
      </div>
    </section>

    <p class="order-footnote">
      状态只能按“已支付 → 制作中 → 待取货 →
      已完成”推进；已完成必须通过取餐核销完成，取消与退款由学生侧或退款审批处理。
    </p>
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
 * 边界：取餐完成必须走取餐核销接口，本页不提供“标记已完成”；档口数据范围由服务端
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
  statusFilter.value === 'all'
    ? '学生支付后订单会出现在这里。'
    : '可以切换状态查看其他订单；队列只展示当前档口的数据。',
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
      notFound: '档口不存在或不在当前账号的数据范围内。',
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
 * 订单工作台：档口与状态筛选放在同一工具栏，订单号与备注保持左对齐，
 * 履约按钮固定在操作列，已完结订单展示静态说明而不是禁用按钮。
 */
.order-toolbar {
  flex-wrap: wrap;
}

.order-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12px;
}

.order-filter .ops-input {
  min-width: 150px;
}

.order-amount {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.order-remark {
  max-width: 220px;
  color: var(--ops-muted);
  font-size: 12px;
}

.order-pickup-link {
  color: var(--ops-primary);
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;
}

.order-pickup-link:hover {
  text-decoration: underline;
}

.order-terminal {
  color: var(--ops-muted);
  font-size: 12px;
}

.order-more {
  display: flex;
  justify-content: center;
  padding: 16px 0 4px;
}

.order-footnote {
  max-width: 760px;
  margin: 14px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.7;
}
</style>
