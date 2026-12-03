<template>
  <main class="ops-page ops-home" :aria-busy="loading" aria-labelledby="page-title">
    <!--
      问候区：只回答「谁在用、今天是什么日子、什么角色」。
      右侧火焰是纯装饰，不承载指标；真正的业务数字放在下面的指标卡里。
    -->
    <section class="home-hero ops-panel--rise" style="--i: 0">
      <div class="home-hero__copy">
        <h1 id="page-title" class="home-hero__title">{{ greeting }}，{{ displayName }}</h1>
        <span class="home-hero__meta">{{ dateText }} · {{ roleName }}</span>
      </div>
      <span class="home-hero__flame" aria-hidden="true">
        <svg viewBox="0 0 32 32">
          <path
            d="M16.4 4.5c.6 4.2-2.5 5.8-2.5 8.4 0 1.4.9 2.3 2 2.3 1.7 0 2.7-1.7 2.3-3.6 2.6 1.7 4.3 4.3 4.3 7.2 0 4.3-3.5 7.7-8 7.7s-8-3.4-8-7.7c0-4.6 3.9-8.1 9.9-14.3Z"
          />
          <path
            class="home-hero__flame-core"
            d="M16 18.2c.4 2.1-1.1 3-1.1 4.4 0 1.2 1 2 2.1 2 1.5 0 2.5-1.2 2.5-2.8 0-1.4-.9-2.6-3.5-3.6Z"
          />
        </svg>
      </span>
    </section>

    <p v-if="loadError" class="home-load-note" role="alert">
      {{ loadError }}
      <button type="button" @click="loadDashboard">重试</button>
    </p>

    <section class="home-metrics" aria-label="今日指标">
      <article
        v-for="(metric, index) in metrics"
        :key="metric.label"
        class="home-metric ops-panel--rise"
        :class="`home-metric--${metric.tone}`"
        :style="{ '--i': index + 1 }"
      >
        <div class="home-metric__head">
          <span class="home-metric__label">{{ metric.label }}</span>
          <span class="home-metric__icon" aria-hidden="true">
            <svg viewBox="0 0 20 20">
              <path v-for="path in metric.icon" :key="path" :d="path" />
            </svg>
          </span>
        </div>
        <strong class="home-metric__value">
          <em v-if="metric.unit" class="home-metric__unit">{{ metric.unit }}</em
          >{{ metric.value }}
        </strong>
        <div class="home-metric__foot">
          <span
            v-if="metric.delta"
            class="home-metric__delta"
            :class="`home-metric__delta--${metric.delta.dir}`"
          >
            {{ metric.delta.text }}
          </span>
          <span v-else class="home-metric__hint">{{ metric.hint || '—' }}</span>
          <SparklineChart v-if="metric.spark.length > 1" :values="metric.spark" />
        </div>
      </article>
    </section>

    <div class="home-dash">
      <section class="ops-panel home-panel home-panel--trend ops-panel--rise" style="--i: 5">
        <header class="home-panel__head">
          <div>
            <h2>{{ trendTitle }}</h2>
            <span>{{ trendCaption }}</span>
          </div>
          <span v-if="trendPeak" class="home-panel__cap">{{ trendPeak }}</span>
        </header>
        <TrendAreaChart
          :points="trendPoints"
          :label="trendTitle"
          :format-value="formatTrendValue"
        />
      </section>

      <section class="ops-panel home-panel home-panel--dist ops-panel--rise" style="--i: 6">
        <header class="home-panel__head">
          <div>
            <h2>{{ distributionTitle }}</h2>
            <span>{{ distributionCaption }}</span>
          </div>
        </header>
        <DonutChart
          :segments="distributionSegments"
          :center-value="distributionCenterValue"
          :center-label="distributionCenterLabel"
          :label="distributionTitle"
          :value-formatter="formatDistributionValue"
        />
      </section>
    </div>

    <div class="home-bottom">
      <section
        class="ops-panel home-panel ops-panel--rise"
        style="--i: 7"
        aria-labelledby="utilities-title"
      >
        <header class="home-panel__head">
          <div>
            <h2 id="utilities-title">常用功能</h2>
            <span>{{ entries.length }} 个入口</span>
          </div>
        </header>
        <div v-if="entries.length" class="home-utilities">
          <RouterLink
            v-for="(entry, index) in entries.slice(0, 9)"
            :key="entry.name"
            class="home-utility"
            :class="`home-utility--tone-${(index % 5) + 1}`"
            :to="{ name: entry.name }"
          >
            <span class="home-utility__icon" aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path v-for="path in entry.icon" :key="path" :d="path" />
              </svg>
            </span>
            <span>{{ entry.label }}</span>
          </RouterLink>
        </div>
        <p v-else class="home-panel__empty">当前角色没有可用模块</p>
      </section>

      <section
        class="ops-panel home-panel ops-panel--rise"
        style="--i: 8"
        aria-labelledby="account-title"
      >
        <header class="home-panel__head">
          <div>
            <h2 id="account-title">当前账号</h2>
            <span>{{ roleName }}</span>
          </div>
        </header>
        <div class="home-account">
          <span class="ops-avatar ops-avatar--honey home-account__avatar" aria-hidden="true">
            {{ avatarInitial }}
          </span>
          <div class="home-account__identity">
            <strong>{{ auth.profile?.username || '管理员' }}</strong>
            <small>{{ auth.profile?.email || '未绑定邮箱' }}</small>
          </div>
        </div>
        <dl class="home-kv">
          <dt>登录账号</dt>
          <dd class="home-kv__mono">{{ auth.profile?.userNo || '—' }}</dd>
          <dt>角色</dt>
          <dd>{{ roleName }}</dd>
          <dt>可见模块</dt>
          <dd>{{ entries.length }} 个</dd>
          <dt>登录状态</dt>
          <dd>
            <span class="home-kv__online"><i aria-hidden="true"></i>在线</span>
          </dd>
        </dl>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { navigationGroupsForRole, primaryTasksForRole } from '../../admin/permissions.ts'
import { fetchSalesReport, type SalesReport } from '../../api/order-admin.ts'
import {
  fetchAccountDirectorySummary,
  type AccountDirectorySummary,
} from '../../api/account-summary.ts'
import { describeApiError } from '../../api/http.ts'
import { roleLabel } from '../../auth/policy.ts'
import { useAuthStore } from '../../stores/auth.ts'
import SparklineChart from '../../components/charts/SparklineChart.vue'
import TrendAreaChart from '../../components/charts/TrendAreaChart.vue'
import DonutChart from '../../components/charts/DonutChart.vue'

/**
 * 工作台：按角色组合真实数据，不展示后端尚未提供的指标。
 *
 * 系统管理员：账号目录全量汇总（总数/启用/封禁/管理角色）、近 7 日新增、角色分布。
 * 业务角色：今日经营报表（订单/销售额/客单价/份数）、近 7 日订单趋势、档口销售分布。
 * 两条分支都只用服务端已返回的数据；请求失败时保留卡片骨架并给出重试入口，
 * 不用 0 或演示数据冒充真实结果。
 */
const auth = useAuthStore()
const roleName = computed(() => roleLabel(auth.profile?.roleCode ?? ''))
const groups = computed(() => navigationGroupsForRole(auth.profile?.roleCode))
const primaryTasks = computed(() => primaryTasksForRole(auth.profile?.roleCode))
const isSystemAdmin = computed(() => auth.profile?.roleCode === 'SYSTEM_ADMIN')

/** 当前账号的展示名；资料尚未加载时用「管理员」兜底。 */
const displayName = computed(() => auth.profile?.username || '管理员')
/** 头像占位字符。 */
const avatarInitial = computed(() => auth.profile?.username.trim().charAt(0).toUpperCase() || '管')

/** 工作台问候只按本地时间分段，不影响任何业务判断。 */
const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '早上好'
  if (hour < 18) return '下午好'
  return '晚上好'
})

/** 日期固定为「M 月 D 日 星期X」，避免浏览器区域设置混用格式。 */
const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const dateText = computed(() => {
  const now = new Date()
  return `${now.getMonth() + 1} 月 ${now.getDate()} 日 ${WEEKDAYS[now.getDay()]}`
})

/* ---------- 远程数据 ---------- */

const salesToday = ref<SalesReport | null>(null)
const salesWeek = ref<SalesReport | null>(null)
const accountSummary = ref<AccountDirectorySummary | null>(null)
const loading = ref(false)
const loadError = ref('')

onMounted(() => {
  void loadDashboard()
})

/** 按当前角色加载对应数据；重新加载时先清空旧结果，避免两套口径混用。 */
async function loadDashboard(): Promise<void> {
  loading.value = true
  loadError.value = ''
  salesToday.value = null
  salesWeek.value = null
  accountSummary.value = null

  try {
    if (isSystemAdmin.value) {
      accountSummary.value = await fetchAccountDirectorySummary()
      return
    }
    const { weekFrom, todayFrom, tomorrow } = rangeInputs()
    const [today, week] = await Promise.all([
      fetchSalesReport({ from: todayFrom, to: tomorrow, compare: 'PREVIOUS' }),
      fetchSalesReport({ from: weekFrom, to: tomorrow, bucket: 'DAY' }),
    ])
    salesToday.value = today
    salesWeek.value = week
  } catch (error) {
    loadError.value = describeApiError(error, '看板数据加载失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}

/** 近 7 日区间：起点为 6 天前零点，终点为明天零点（不含）。 */
function rangeInputs(): { weekFrom: string; todayFrom: string; tomorrow: string } {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const weekStart = new Date(today)
  weekStart.setDate(today.getDate() - 6)
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  return {
    weekFrom: dateTime(weekStart),
    todayFrom: dateTime(today),
    tomorrow: dateTime(tomorrow),
  }
}

/** 输出后端 LocalDateTime 可解析的 yyyy-MM-ddTHH:mm:ss。 */
function dateTime(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T00:00:00`
}

/* ---------- 指标卡 ---------- */

interface Metric {
  label: string
  value: string
  unit?: string
  hint?: string
  delta?: { text: string; dir: 'up' | 'down' | 'flat' }
  spark: number[]
  icon: string[]
  tone: 'honey' | 'green' | 'blue' | 'rose'
}

const ICONS = {
  orders: ['M3.5 5.5h13v9h-13Z', 'M6.5 10h7'],
  money: [
    'M10 3.5v13',
    'M13 6.5c-.6-1-1.7-1.5-3-1.5-1.8 0-3 .9-3 2.2 0 1.4 1.4 1.8 3 2.1 1.7.3 3 .8 3 2.2 0 1.3-1.3 2.2-3 2.2-1.4 0-2.5-.5-3.1-1.5',
  ],
  avg: ['M4 16.5h12', 'M6.5 16.5v-4M10 16.5V8M13.5 16.5v-6.5'],
  portion: ['M4 8.5h12l-1.5 8h-9Z', 'M7 8.5c0-2 1.3-3.5 3-3.5s3 1.5 3 3.5'],
  users: ['M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M4.5 17c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5'],
  enabled: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm6.8 10 2.2 2.2 4.2-4.4'],
  banned: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm5.5 5.5 9 9'],
  shield: [
    'M10 3.5 15.5 5.5v4c0 3.4-2.3 5.9-5.5 7-3.2-1.1-5.5-3.6-5.5-7v-4L10 3.5Z',
    'M8 9.8l1.4 1.4 2.8-2.8',
  ],
}

const metrics = computed<Metric[]>(() => {
  if (isSystemAdmin.value) return adminMetrics()
  return salesMetrics()
})

/** 业务角色指标：今日经营报表与近 7 日趋势。 */
function salesMetrics(): Metric[] {
  const today = salesToday.value
  const week = salesWeek.value
  const previous = today?.comparisons.find((item) => item.label === 'PREVIOUS')
  const trend = week?.trend ?? []
  return [
    {
      label: '今日订单',
      value: today ? groupedNumber(today.orderCount) : '—',
      delta: deltaOf(today?.orderCount, previous?.orderCount),
      spark: trend.map((point) => point.orderCount),
      icon: ICONS.orders,
      tone: 'honey',
    },
    {
      label: '今日销售额',
      value: today ? `¥${money(today.grossAmount)}` : '—',
      delta: deltaOf(today?.grossAmount, previous?.grossAmount),
      spark: trend.map((point) => Number(point.grossAmount)),
      icon: ICONS.money,
      tone: 'green',
    },
    {
      label: '客单价',
      value: today ? `¥${money(today.averageOrderAmount)}` : '—',
      delta: deltaOf(today?.averageOrderAmount, previous?.averageOrderAmount),
      spark: trend.map((point) =>
        point.orderCount > 0 ? Number(point.grossAmount) / point.orderCount : 0,
      ),
      icon: ICONS.avg,
      tone: 'blue',
    },
    {
      label: '今日售出份数',
      value: today ? groupedNumber(today.paidQuantity) : '—',
      delta: deltaOf(today?.paidQuantity, previous?.paidQuantity),
      spark: [],
      icon: ICONS.portion,
      tone: 'rose',
    },
  ]
}

/** 系统管理员指标：账号目录全量汇总。 */
function adminMetrics(): Metric[] {
  const summary = accountSummary.value
  const total = summary?.total ?? 0
  const weekNew = summary?.dailyNew.reduce((sum, day) => sum + day.count, 0) ?? 0
  return [
    {
      label: '账号总数',
      value: summary ? groupedNumber(summary.total) : '—',
      hint: summary ? `本周 +${weekNew}` : '',
      spark: summary?.dailyTotal ?? [],
      icon: ICONS.users,
      tone: 'honey',
    },
    {
      label: '启用账号',
      value: summary ? groupedNumber(summary.active) : '—',
      hint: summary ? `占比 ${percent(summary.active, total)}` : '',
      spark: [],
      icon: ICONS.enabled,
      tone: 'green',
    },
    {
      label: '封禁中',
      value: summary ? groupedNumber(summary.banned) : '—',
      hint: summary ? `占比 ${percent(summary.banned, total)}` : '',
      spark: [],
      icon: ICONS.banned,
      tone: 'rose',
    },
    {
      label: '管理角色',
      value: summary ? groupedNumber(summary.management) : '—',
      hint: summary ? `占比 ${percent(summary.management, total)}` : '',
      spark: [],
      icon: ICONS.shield,
      tone: 'blue',
    },
  ]
}

/* ---------- 趋势图 ---------- */

const trendPoints = computed(() => {
  if (isSystemAdmin.value) {
    return (accountSummary.value?.dailyNew ?? []).map((day) => ({
      label: shortDate(day.date),
      value: day.count,
    }))
  }
  return (salesWeek.value?.trend ?? []).map((point) => ({
    label: shortDate(point.period),
    value: point.orderCount,
  }))
})

const trendTitle = computed(() => (isSystemAdmin.value ? '近 7 日新增账号' : '近 7 日订单趋势'))

const trendCaption = computed(() => {
  if (isSystemAdmin.value) {
    const days = accountSummary.value?.dailyNew ?? []
    const total = days.reduce((sum, day) => sum + day.count, 0)
    return `新增 ${groupedNumber(total)} 个账号`
  }
  const report = salesWeek.value
  if (!report) return '尚未加载'
  return `${formatDateTime(report.from)} 至 ${formatDateTime(report.to)}`
})

const trendPeak = computed(() => {
  if (trendPoints.value.length === 0) return ''
  const max = trendPoints.value.reduce((best, point) => (point.value > best.value ? point : best))
  return `峰值 ${formatTrendValue(max.value)}`
})

/** 趋势图数值格式：账号显示为「个」，订单显示为「单」。 */
function formatTrendValue(value: number): string {
  return isSystemAdmin.value ? `${groupedNumber(value)} 个` : `${groupedNumber(value)} 单`
}

/* ---------- 分布环图 ---------- */

const distributionSegments = computed(() => {
  if (isSystemAdmin.value) {
    return (accountSummary.value?.byRole ?? []).map((entry, index) => ({
      label: roleLabel(entry.roleCode),
      value: entry.count,
      color: `var(--ops-chart-${(index % 5) + 1})`,
    }))
  }
  const windows = [...(salesWeek.value?.windows ?? [])].sort(
    (left, right) => Number(right.grossAmount) - Number(left.grossAmount),
  )
  const top = windows.slice(0, 4)
  const rest = windows.slice(4)
  const restTotal = rest.reduce((sum, row) => sum + Number(row.grossAmount), 0)
  const segments = top.map((row, index) => ({
    label: row.windowName || `档口 #${row.windowId}`,
    value: Number(row.grossAmount),
    color: `var(--ops-chart-${(index % 5) + 1})`,
  }))
  if (rest.length > 0) {
    segments.push({ label: '其他档口', value: restTotal, color: 'var(--ops-chart-5)' })
  }
  return segments
})

const distributionTitle = computed(() => (isSystemAdmin.value ? '角色分布' : '档口销售分布'))

const distributionCaption = computed(() =>
  isSystemAdmin.value ? '按账号角色统计' : '近 7 日销售额',
)

const distributionCenterValue = computed(() => {
  if (isSystemAdmin.value)
    return accountSummary.value ? groupedNumber(accountSummary.value.total) : '—'
  const total = distributionSegments.value.reduce((sum, segment) => sum + segment.value, 0)
  return `¥${compactMoney(total)}`
})

const distributionCenterLabel = computed(() => (isSystemAdmin.value ? '账号' : '销售额'))

/** 环图图例数值：账号用「个」，销售额用「元」。 */
function formatDistributionValue(value: number): string {
  return isSystemAdmin.value ? groupedNumber(value) : `¥${money(value)}`
}

/* ---------- 常用功能 ---------- */

const MODULE_META: Record<string, { icon: string[] }> = {
  restaurants: { icon: ['M3 8.5 10 3l7 5.5V17H3Z', 'M8 17v-5h4v5'] },
  windows: { icon: ['M3 5.5h14v9H3Z', 'M7.5 5.5v9M12.5 5.5v9'] },
  orders: { icon: ['M3.5 5.5h13v9h-13Z', 'M6.5 10h7'] },
  pickup: { icon: ['M4 10.5 8 14.5 16 6'] },
  refunds: { icon: ['M4 4h12v12H4Z', 'M7.5 8h5M7.5 12h3'] },
  reviews: { icon: ['M10 3.2 12 8l5 .4-3.8 3.3 1.2 4.9L10 13.9 5.6 16.6l1.2-4.9L3 8.4 8 8Z'] },
  tickets: { icon: ['M3.5 5.5h13v9h-13Z', 'M3.5 5.5 10 10l6.5-4.5'] },
  coupons: { icon: ['M3 8h11l3-3v10l-3-3H3Z'] },
  announcements: { icon: ['M4 8v4h3l4 3V5L7 8H4Z', 'M14 7.5a3 3 0 0 1 0 5'] },
  accounts: {
    icon: ['M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M4.5 17c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5'],
  },
  audit: { icon: ['M4 3.5h12v13H4Z', 'M7 8h6M7 11h6M7 14h3'] },
  scopes: {
    icon: [
      'M10 3.5 15.5 5.5v4c0 3.4-2.3 5.9-5.5 7-3.2-1.1-5.5-3.6-5.5-7v-4L10 3.5Z',
      'M8 9.8l1.4 1.4 2.8-2.8',
    ],
  },
  stats: { icon: ['M3.5 16.5h13', 'M6 16.5V9M10 16.5V4.5M14 16.5v-5'] },
  reports: { icon: ['M4 3.5h12v13H4Z', 'M7 8h6M7 11h6M7 14h3'] },
}

const FALLBACK_ICON = ['M4 4h12v12H4Z', 'M8 8h4v4H8Z']

interface HomeEntry {
  name: string
  label: string
  icon: string[]
}

/** 高频入口在前，其余按角色布局顺序补齐；同名只保留第一次出现的位置。 */
const entries = computed<HomeEntry[]>(() => {
  const ordered = [...primaryTasks.value, ...groups.value.flatMap((group) => group.items)]
  const seen = new Set<string>()
  const result: HomeEntry[] = []
  for (const item of ordered) {
    if (seen.has(item.name)) continue
    seen.add(item.name)
    result.push({
      name: item.name,
      label: item.label,
      icon: MODULE_META[item.name]?.icon ?? FALLBACK_ICON,
    })
  }
  return result
})

/* ---------- 格式化 ---------- */

/** 两张数字卡之间的变化率；基期缺失或为 0 时不编造百分比。 */
function deltaOf(current: number | undefined, previous: number | undefined): Metric['delta'] {
  if (current === undefined || previous === undefined || previous === 0) return undefined
  const change = ((current - previous) / previous) * 100
  if (Math.abs(change) < 0.05) return { text: '与上期持平', dir: 'flat' }
  return {
    text: `${change > 0 ? '↑' : '↓'} ${Math.abs(change).toFixed(1)}%`,
    dir: change > 0 ? 'up' : 'down',
  }
}

/** 占比：总数未知或为 0 时显示 0%，避免 NaN。 */
function percent(value: number, total: number): string {
  if (total <= 0) return '0%'
  return `${Math.round((value / total) * 100)}%`
}

/** 金额保留两位小数，使用千分位。 */
function money(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount)) return '0.00'
  return amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** 大额金额压缩到万，供环图中心展示。 */
function compactMoney(value: number): string {
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)}万`
  return value.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
}

/** 整数加千分位。 */
function groupedNumber(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount)) return '0'
  return amount.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
}

/** 趋势横轴只显示月-日；period 可能是日期、日期时间或小时，统一截出月日。 */
function shortDate(value: string): string {
  const datePart = value.slice(0, 10)
  const matched = /^(\d{4})-(\d{2})-(\d{2})/.exec(datePart)
  if (!matched) return value
  return `${matched[2]}-${matched[3]}`
}

/** 完整时间展示到分钟，用于趋势区间说明。 */
function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style scoped>
/*
 * 工作台版面：问候区 → 四张指标卡 → 趋势 + 环图 → 常用功能 + 当前账号。
 * 所有间距由 16/20px 两档组成，避免每一块都自定一个数值。
 */
.ops-home {
  display: grid;
  gap: 0;
}

.home-load-note {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 14px 0 0;
  padding: 10px 14px;
  border: 1px solid var(--ops-danger-line);
  border-radius: var(--ops-radius-control);
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
  font-size: 12.5px;
}

.home-load-note button {
  flex: 0 0 auto;
  padding: 3px 10px;
  border: 1px solid currentcolor;
  border-radius: 7px;
  color: inherit;
  background: transparent;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

/* 问候区：暖金渐变 + 右侧火焰圆章，是整个工作台唯一的装饰性大色块。 */
.home-hero {
  position: relative;
  display: flex;
  min-height: 116px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  overflow: hidden;
  padding: 26px 30px;
  border: 1px solid rgb(236 217 177 / 72%);
  border-radius: var(--ops-radius-card);
  background:
    radial-gradient(360px 180px at 88% 18%, rgb(255 255 255 / 58%), transparent 72%),
    linear-gradient(118deg, #fdf5e2, #f8e9c8 56%, #f2daa8);
  box-shadow: var(--ops-shadow-panel);
}

.home-hero::before {
  position: absolute;
  top: -46px;
  right: 148px;
  width: 180px;
  height: 180px;
  border: 1px solid rgb(192 138 46 / 14%);
  border-radius: 50%;
  content: '';
  pointer-events: none;
}

.home-hero__copy {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 7px;
}

.home-hero__title {
  margin: 0;
  color: var(--ops-ink);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.home-hero__meta {
  color: var(--ops-ink-secondary);
  font-size: 12.5px;
}

.home-hero__flame {
  position: relative;
  z-index: 1;
  display: grid;
  width: 62px;
  height: 62px;
  flex: 0 0 auto;
  place-items: center;
  border: 1px solid rgb(255 255 255 / 62%);
  border-radius: 50%;
  background: rgb(255 255 255 / 46%);
  box-shadow:
    inset 0 0 0 1px rgb(236 217 177 / 46%),
    0 10px 24px -14px rgb(138 90 11 / 58%);
}

.home-hero__flame svg {
  width: 30px;
  height: 30px;
  fill: var(--ops-honey-strong);
}

.home-hero__flame-core {
  fill: var(--ops-honey-soft);
  opacity: 0.9;
}

/* 指标卡：四列等宽，卡片内的图标只做类别提示，不承担数值语义。 */
.home-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-top: 16px;
}

.home-metric {
  display: grid;
  gap: 12px;
  padding: 18px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-card);
  background: linear-gradient(165deg, rgb(255 255 255 / 96%), rgb(255 251 244 / 84%));
  box-shadow: var(--ops-shadow-panel);
  transition:
    box-shadow var(--ops-dur-base) var(--ops-ease),
    transform var(--ops-dur-base) var(--ops-ease);
}

.home-metric:hover {
  box-shadow: var(--ops-shadow-hover);
  transform: translateY(-2px);
}

.home-metric__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.home-metric__label {
  color: var(--ops-muted);
  font-size: 12px;
}

.home-metric__icon {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 12px;
}

.home-metric__icon svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.home-metric--honey .home-metric__icon {
  color: var(--ops-avatar-1-ink);
  background: var(--ops-avatar-1);
}

.home-metric--green .home-metric__icon {
  color: var(--ops-avatar-2-ink);
  background: var(--ops-avatar-2);
}

.home-metric--blue .home-metric__icon {
  color: var(--ops-avatar-3-ink);
  background: var(--ops-avatar-3);
}

.home-metric--rose .home-metric__icon {
  color: var(--ops-avatar-4-ink);
  background: var(--ops-avatar-4);
}

.home-metric__value {
  color: var(--ops-ink);
  font-size: 27px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.025em;
  line-height: 1.08;
}

.home-metric__unit {
  margin-right: 2px;
  color: var(--ops-ink-secondary);
  font-size: 16px;
  font-style: normal;
  font-weight: 500;
}

.home-metric__foot {
  display: flex;
  min-height: 30px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.home-metric__delta,
.home-metric__hint {
  font-size: 11.5px;
  white-space: nowrap;
}

.home-metric__hint {
  color: var(--ops-muted);
}

.home-metric__delta--up {
  color: var(--ops-success);
}

.home-metric__delta--down {
  color: var(--ops-danger);
}

.home-metric__delta--flat {
  color: var(--ops-muted);
}

.home-metric--honey :deep(.sparkline) {
  color: var(--ops-honey);
}

.home-metric--green :deep(.sparkline) {
  color: var(--ops-chart-2);
}

.home-metric--blue :deep(.sparkline) {
  color: var(--ops-chart-3);
}

.home-metric--rose :deep(.sparkline) {
  color: var(--ops-chart-4);
}

/* 图表区：趋势占 2 份，环图占 1 份；窄屏改为上下排列。 */
.home-dash {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  gap: 16px;
  margin-top: 16px;
}

.home-bottom {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  gap: 16px;
  margin-top: 16px;
}

.home-panel {
  min-width: 0;
  overflow: hidden;
}

.home-panel__head {
  display: flex;
  min-height: 58px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 20px;
  border-bottom: 1px solid var(--ops-border-soft);
}

.home-panel__head > div {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 9px;
}

.home-panel__head h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.home-panel__head span {
  overflow: hidden;
  color: var(--ops-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-panel__cap {
  flex: 0 0 auto;
  padding: 3px 9px;
  border-radius: var(--ops-radius-pill);
  background: var(--ops-surface-sunken);
  font-variant-numeric: tabular-nums;
}

.home-panel--trend :deep(.trend-chart) {
  padding: 18px 20px 10px;
}

.home-panel--dist :deep(.donut-chart) {
  padding: 20px 20px 18px;
}

.home-panel__empty {
  margin: 0;
  padding: 32px 20px;
  color: var(--ops-muted);
  font-size: 12.5px;
  text-align: center;
}

/* 常用功能：三列九宫格，图标底色按顺序轮换，只做视觉区分。 */
.home-utilities {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 18px 20px 20px;
}

.home-utility {
  display: flex;
  min-width: 0;
  min-height: 58px;
  align-items: center;
  gap: 11px;
  padding: 10px 12px;
  border: 1px solid var(--ops-glass-border);
  border-radius: 11px;
  color: var(--ops-ink);
  background: rgb(255 255 255 / 72%);
  font-size: 12.5px;
  text-decoration: none;
  transition:
    border-color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.home-utility:hover {
  border-color: var(--ops-honey-line);
  background: #fff;
  box-shadow: 0 12px 24px -20px rgb(90 68 35 / 40%);
  transform: translateY(-2px);
}

.home-utility:active {
  transform: translateY(0) scale(0.98);
}

.home-utility__icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 10px;
}

.home-utility__icon svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.home-utility--tone-1 .home-utility__icon {
  color: var(--ops-avatar-1-ink);
  background: var(--ops-avatar-1);
}

.home-utility--tone-2 .home-utility__icon {
  color: var(--ops-avatar-2-ink);
  background: var(--ops-avatar-2);
}

.home-utility--tone-3 .home-utility__icon {
  color: var(--ops-avatar-3-ink);
  background: var(--ops-avatar-3);
}

.home-utility--tone-4 .home-utility__icon {
  color: var(--ops-avatar-4-ink);
  background: var(--ops-avatar-4);
}

.home-utility--tone-5 .home-utility__icon {
  color: var(--ops-avatar-5-ink);
  background: var(--ops-avatar-5);
}

/* 当前账号：头像 + 身份 + 三行键值，保持与效果图一致的紧凑档案感。 */
.home-account {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 20px 14px;
}

.home-account__avatar {
  width: 42px;
  height: 42px;
  font-size: 15px;
}

.home-account__identity {
  display: grid;
  min-width: 0;
  gap: 2px;
}

.home-account__identity strong {
  overflow: hidden;
  color: var(--ops-ink);
  font-size: 13.5px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-account__identity small {
  overflow: hidden;
  color: var(--ops-muted);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.home-kv {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 11px 14px;
  margin: 0;
  padding: 4px 20px 20px;
  font-size: 12.5px;
}

.home-kv dt {
  color: var(--ops-muted);
}

.home-kv dd {
  margin: 0;
  color: var(--ops-ink-secondary);
}

.home-kv__mono {
  color: var(--ops-ink);
  font-family: var(--font-mono);
  font-size: 12px;
}

.home-kv__online {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--ops-success);
}

.home-kv__online i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentcolor;
}

@media (max-width: 1180px) {
  .home-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .home-dash,
  .home-bottom {
    grid-template-columns: minmax(0, 1fr);
  }

  .home-panel--dist :deep(.donut-chart) {
    flex-direction: row;
    align-items: center;
  }

  .home-panel--dist :deep(.donut-chart__legend) {
    width: auto;
  }
}

@media (max-width: 760px) {
  .home-hero {
    min-height: 104px;
    padding: 22px 20px;
  }

  .home-hero__title {
    font-size: 22px;
  }

  .home-hero__flame {
    width: 52px;
    height: 52px;
  }

  .home-utilities {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 16px;
  }

  .home-panel--trend :deep(.trend-chart),
  .home-panel--dist :deep(.donut-chart) {
    padding-right: 14px;
    padding-left: 14px;
  }
}

@media (max-width: 560px) {
  .home-metrics {
    grid-template-columns: 1fr;
  }

  .home-utilities {
    grid-template-columns: 1fr;
  }

  .home-panel--dist :deep(.donut-chart) {
    flex-direction: column;
    align-items: flex-start;
  }
}

/* 减少动态：卡片悬停不再位移，只保留阴影变化。 */
@media (prefers-reduced-motion: reduce) {
  .home-metric:hover,
  .home-utility:hover,
  .home-utility:active {
    transform: none;
  }
}
</style>
