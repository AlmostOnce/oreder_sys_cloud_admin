<template>
  <main class="ops-page stats-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">流水统计</h1>
      </div>
      <div class="stats-head-actions">
        <span class="stats-stamp"><i aria-hidden="true"></i>{{ loadedAtText }}</span>
        <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="refresh"
          >刷新</BaseButton
        >
      </div>
    </section>

    <section class="ops-panel stats-controls" aria-label="统计条件">
      <div class="stats-tabs" role="group" aria-label="统计周期">
        <button
          v-for="item in TABS"
          :key="item.key"
          type="button"
          class="stats-tab"
          :aria-pressed="tab === item.key"
          :title="item.title"
          @click="switchTab(item.key)"
        >
          {{ item.label }}
        </button>
      </div>

      <div class="stats-filters">
        <div class="stats-stepper">
          <button type="button" class="stats-nav" aria-label="上一期" @click="step(-1)">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 5l-5 5 5 5" /></svg>
          </button>

          <!--
            日期与月份改用组件库选择器：面板带玻璃浮层与暖金选中态，且不再依赖
            浏览器原生 date/month 输入的本地化格式。value-format 固定输出
            YYYY-MM-DD / YYYY-MM，与 parseDateInput、monthInput 的既有口径一致，
            看板取数逻辑不需要改动；clearable 关闭，避免清空后 anchor 失去基准。
          -->
          <el-date-picker
            v-if="tab === 'day' || tab === 'week'"
            class="stats-date"
            type="date"
            :model-value="dateInput(anchor)"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            :disabled-date="isAfterToday"
            :clearable="false"
            :aria-label="tab === 'day' ? '选择日期' : '选择周内任意一天'"
            @change="onDateChange"
          />
          <el-date-picker
            v-else-if="tab === 'month'"
            class="stats-date"
            type="month"
            :model-value="monthInput(anchor)"
            value-format="YYYY-MM"
            format="YYYY-MM"
            :clearable="false"
            placeholder="选择月份"
            aria-label="选择月份"
            @change="onMonthChange"
          />
          <template v-else-if="tab === 'quarter'">
            <el-select
              class="stats-select"
              :model-value="anchor.getFullYear()"
              aria-label="选择年份"
              @change="onYearChange"
            >
              <el-option
                v-for="year in yearOptions"
                :key="year"
                :value="year"
                :label="`${year} 年`"
              />
            </el-select>
            <el-select
              class="stats-select"
              :model-value="quarterOf(anchor)"
              aria-label="选择季度"
              @change="onQuarterChange"
            >
              <el-option
                v-for="quarter in QUARTERS"
                :key="quarter"
                :value="quarter"
                :label="`第 ${quarter} 季度`"
              />
            </el-select>
          </template>
          <el-select
            v-else
            class="stats-select"
            :model-value="anchor.getFullYear()"
            aria-label="选择年份"
            @change="onYearChange"
          >
            <el-option
              v-for="year in yearOptions"
              :key="year"
              :value="year"
              :label="`${year} 年`"
            />
          </el-select>

          <button
            type="button"
            class="stats-nav"
            aria-label="下一期"
            :disabled="atLatest"
            @click="step(1)"
          >
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 5l5 5-5 5" /></svg>
          </button>
          <button v-if="!atLatest" type="button" class="stats-jump" @click="jumpToLatest">
            回到本期
          </button>
        </div>

        <p class="stats-period-text">
          {{ period.label }}<span>{{ period.caption }}</span>
        </p>

        <label class="stats-scope">
          <span class="stats-scope__label">食堂</span>
          <!--
            食堂范围同样换成组件库下拉；0 是「全部食堂」哨兵值，
            保持与 scopeParam() 的约定一致（0 时不附加 restaurantId 参数）。
          -->
          <el-select
            class="stats-scope__select"
            :model-value="scopeRestaurantId"
            aria-label="选择食堂"
            @change="onScopeChange"
          >
            <el-option :value="0" label="全部食堂" />
            <el-option
              v-for="item in restaurants"
              :key="item.restaurantId"
              :value="item.restaurantId"
              :label="item.restaurantName"
            />
          </el-select>
        </label>
      </div>
    </section>

    <p v-if="catalogError" class="ops-inline-note" role="alert">{{ catalogError }}</p>
    <p v-if="loadError" class="ops-inline-note" role="alert">{{ loadError }}</p>

    <!--
      本期指标复用工作台的公共统计卡：标签 + 数值 + 两条对比。
      四张卡都不放图标——这些指标没有现成的图标语义，硬凑一枚会让人误解口径；
      环比 / 同比是数据本身，作为第三行保留，不做成装饰标签。
    -->
    <section
      class="ops-stat-grid stats-summary"
      :class="{ 'is-loading': loading }"
      aria-label="本期指标"
    >
      <article
        v-for="(cell, index) in kpiCells"
        :key="cell.key"
        class="ops-stat-card ops-panel--rise"
        :style="{ '--i': index }"
      >
        <div class="ops-stat-card__head">
          <span class="ops-stat-card__label">{{ cell.label }}</span>
        </div>
        <strong class="ops-stat-card__value">
          <em v-if="cell.unit" class="stats-unit">{{ cell.unit }}</em
          >{{ cell.value }}
        </strong>
        <div class="stats-delta-row">
          <span
            v-if="cell.previous"
            class="stats-delta"
            :class="`stats-delta--${cell.previous.dir}`"
            :title="cell.previous.title"
          >
            {{ cell.previous.label }}<b>{{ cell.previous.text }}</b>
          </span>
          <span
            v-if="cell.lastYear"
            class="stats-delta"
            :class="`stats-delta--${cell.lastYear.dir}`"
            :title="cell.lastYear.title"
          >
            {{ cell.lastYear.label }}<b>{{ cell.lastYear.text }}</b>
          </span>
        </div>
      </article>
    </section>

    <!-- 卡片区标题复用公共分节标题，右侧只在已下钻时给一个回退入口。 -->
    <div class="ops-section-heading">
      <h2>
        {{ cardTitle }}
        <span>{{ cardCaption }}</span>
      </h2>
      <button v-if="scopeRestaurantId !== 0" type="button" class="stats-jump" @click="backToAll">
        查看全部食堂
      </button>
    </div>

    <TableState
      v-if="!loadError"
      :loading="loading"
      error=""
      :empty="cards.length === 0"
      empty-title="该周期内没有可统计的食堂"
      empty-description="当前账号的数据范围里还没有食堂或档口；换一个周期或点「刷新」再试。"
      @retry="load"
    >
      <section class="stats-cards" :aria-label="cardTitle">
        <button
          v-for="card in cards"
          :key="card.key"
          type="button"
          class="stats-card"
          :disabled="!card.navigable"
          @click="openCard(card)"
        >
          <span class="stats-card__head">
            <span>
              <span class="stats-card__name">{{ card.name }}</span>
              <span class="stats-card__meta">{{ card.meta }}</span>
            </span>
            <span v-if="card.navigable" class="stats-card__open" aria-hidden="true">
              <svg viewBox="0 0 20 20"><path d="M5 15L15 5M8 5h7v7" /></svg>
            </span>
          </span>

          <span class="stats-card__amount">
            <b><em>¥</em>{{ compactAmount(card.amount) }}</b>
            <span
              v-if="card.delta"
              class="stats-delta"
              :class="`stats-delta--${card.delta.dir}`"
              :title="card.delta.title"
            >
              {{ card.delta.label }}<b>{{ card.delta.text }}</b>
            </span>
          </span>

          <span class="stats-card__track">
            <span :style="{ width: `${Math.min(card.share, 100).toFixed(1)}%` }"></span>
          </span>

          <span class="stats-card__foot">
            <span
              >占{{ card.shareLabel }} <b>{{ card.share.toFixed(1) }}%</b></span
            >
            <span>{{ groupedNumber(card.orders) }} 单 · 客单 ¥{{ money(card.average) }}</span>
          </span>
        </button>
      </section>
    </TableState>

    <section class="stats-lower">
      <article class="ops-panel stats-panel" aria-label="流水走势">
        <header class="stats-panel__head">
          <h2>{{ trendTitle }}</h2>
          <div class="stats-legend">
            <span class="stats-legend__item"><i class="stats-legend__line"></i>本期</span>
            <span class="stats-legend__item"
              ><i class="stats-legend__line stats-legend__line--last"></i>去年同期</span
            >
            <span v-if="peakText" class="stats-panel__cap">{{ peakText }}</span>
          </div>
        </header>

        <div v-if="hasTrend" class="stats-chart">
          <div class="stats-chart__plot">
            <svg
              class="stats-chart__svg"
              viewBox="0 0 1000 240"
              preserveAspectRatio="none"
              role="img"
              :aria-label="trendTitle"
            >
              <defs>
                <!--
                  面积填充取蜂蜜金：图表属于「数据」，用亮金一档；
                  曲线本身用蜂蜜金加深版，保证在暖白底上仍有足够对比。
                  SVG 的渐变色标无法写 var()，改为 style 内联声明。
                -->
                <linearGradient id="stats-area-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style="stop-color: var(--ops-honey); stop-opacity: 0.28" />
                  <stop offset="100%" style="stop-color: var(--ops-honey); stop-opacity: 0" />
                </linearGradient>
              </defs>
              <line
                v-for="grid in chartGrid"
                :key="`grid-${grid.value}`"
                class="stats-chart__grid"
                x1="8"
                x2="992"
                :y1="grid.y"
                :y2="grid.y"
                vector-effect="non-scaling-stroke"
              />
              <path :d="chartArea" fill="url(#stats-area-fill)" />
              <path
                :d="lastYearLine"
                class="stats-chart__line stats-chart__line--last"
                fill="none"
                vector-effect="non-scaling-stroke"
              />
              <path
                :d="chartLine"
                class="stats-chart__line"
                fill="none"
                vector-effect="non-scaling-stroke"
              />
              <circle
                v-if="lastPoint"
                class="stats-chart__dot"
                :cx="lastPoint.x"
                :cy="lastPoint.y"
                r="4"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <span
              v-for="grid in chartGrid"
              :key="`label-${grid.value}`"
              class="stats-chart__glabel"
              :style="{ top: `${grid.percent}%` }"
            >
              {{ grid.label }}
            </span>
          </div>
          <div class="stats-chart__axis">
            <span v-for="(tick, index) in axisTicks" :key="`${tick}-${index}`">{{ tick }}</span>
          </div>
        </div>
        <p v-else class="stats-panel__empty">{{ trendEmptyText }}</p>
      </article>

      <article class="ops-panel stats-panel" aria-label="流水构成">
        <header class="stats-panel__head">
          <h2>流水构成</h2>
          <span class="stats-panel__cap">{{ composition.caption }}</span>
        </header>

        <div v-if="composition.items.length > 0" class="stats-mix">
          <div class="stats-mix__bar">
            <span
              v-for="item in composition.items"
              :key="item.key"
              :style="{ width: `${item.percent.toFixed(2)}%`, background: item.color }"
              :title="`${item.name} ${item.percent.toFixed(1)}%`"
            ></span>
          </div>
          <ul class="stats-mix__list">
            <li v-for="item in composition.items" :key="item.key">
              <i :style="{ background: item.color }"></i>
              <span class="stats-mix__name">{{ item.name }}</span>
              <span class="stats-mix__amount">¥{{ compactAmount(item.amount) }}</span>
              <b>{{ item.percent.toFixed(1) }}%</b>
            </li>
          </ul>
        </div>
        <p v-else class="stats-panel__empty">该周期内没有可拆分的流水。</p>
      </article>
    </section>

    <article class="ops-panel stats-panel stats-rank-panel" aria-label="档口流水排行">
      <header class="stats-panel__head">
        <h2>档口流水排行</h2>
        <span class="stats-panel__cap">{{ rankingCaption }}</span>
      </header>

      <div v-if="ranking.length > 0" class="stats-rank">
        <div v-for="row in ranking" :key="row.key" class="stats-rank__row">
          <span class="stats-rank__index">{{ row.index }}</span>
          <span class="stats-rank__name">
            <span class="stats-rank__label">{{ row.name }}</span>
            <small v-if="row.scope">{{ row.scope }}</small>
          </span>
          <span
            v-if="row.delta"
            class="stats-delta"
            :class="`stats-delta--${row.delta.dir}`"
            :title="row.delta.title"
          >
            {{ row.delta.text }}
          </span>
          <span v-else class="stats-rank__delta">—</span>
          <span class="stats-rank__amount">¥{{ amountText(row.amount) }}</span>
        </div>
      </div>
      <p v-else class="stats-panel__empty">该周期内没有成交的档口。</p>
    </article>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { listWindows, type WindowAdmin } from '../../api/catalog.ts'
import { describeApiError } from '../../api/http.ts'
import {
  fetchSalesReport,
  type SalesReport,
  type SalesTrendBucket,
  type SalesTrendPoint,
} from '../../api/order-admin.ts'
import { listRestaurants, type RestaurantAdmin } from '../../api/restaurants.ts'
import BaseButton from '../../components/BaseButton.vue'
import TableState from '../../components/TableState.vue'

/**
 * 经营统计页（餐厅经理、总经理）。
 *
 * 交互模型：先选周期口径（日 / 周 / 月 / 季度 / 年）与具体期间，再选食堂。
 * 选「全部食堂」时卡片是各食堂流水；选定某个食堂后卡片变成该食堂下的档口流水，
 * 同时走势、构成、排行全部收敛到该食堂。
 *
 * 取数策略：
 * 1. 统计接口按档口返回明细且每行带食堂归属，所以「全部食堂」只需一次请求，
 *    前端按 restaurantId 归组即可；选中食堂时改传 restaurantId，让服务端收窄范围。
 * 2. 区间跨度上限由服务端按趋势粒度分级（日 92 天 / 周 366 天 / 月 1096 天），
 *    季度与年度视图都是一个请求，不需要前端拆段。
 * 3. 环比 / 同比各自是独立区间，按「同等进度」平移：当期未结束时先截到今日，
 *    避免拿半个月的本期去比一整个上月。
 *
 * 边界：金额一律取服务端聚合值，前端只做比率换算，不做重算；
 * 食堂与档口目录只用于补全名称，读取失败时回落到编号，不影响流水数据。
 */

/** 一天的毫秒数。 */
const DAY_MS = 86_400_000

/** 周期口径。 */
type TabKey = 'day' | 'week' | 'month' | 'quarter' | 'year'

/** 顶部周期标签。 */
const TABS: ReadonlyArray<{ key: TabKey; label: string; title: string }> = [
  { key: 'day', label: '日', title: '按单日统计' },
  { key: 'week', label: '周', title: '按自然周统计（周一至周日）' },
  { key: 'month', label: '月', title: '按自然月统计' },
  { key: 'quarter', label: '季度', title: '按自然季度统计' },
  { key: 'year', label: '年', title: '按自然年统计' },
]

/** 季度选项。 */
const QUARTERS = [1, 2, 3, 4] as const

/** 一个时间区间；from 含、to 不含，与接口一致。 */
interface Period {
  from: Date
  to: Date
  bucket: SalesTrendBucket
}

/** 当前期间的区间，额外带上展示文案。 */
interface PeriodView extends Period {
  label: string
  caption: string
}

/** 环比 / 同比的展示信息。 */
interface DeltaInfo {
  label: '环比' | '同比'
  text: string
  dir: 'up' | 'down' | 'flat'
  title: string
}

/** 概览带上的一格。 */
interface KpiCell {
  key: string
  label: string
  caption: string
  unit: string
  value: string
  previous: DeltaInfo | null
  lastYear: DeltaInfo | null
  note: string
}

/** 一个时间段的聚合值。 */
interface Cell {
  grossAmount: number
  orderCount: number
  paidQuantity: number
}

/** 卡片：全部食堂时代表一个食堂，选定食堂后代表一个档口。 */
interface StatsCard {
  key: string
  name: string
  meta: string
  amount: number
  orders: number
  average: number
  share: number
  shareLabel: string
  navigable: boolean
  restaurantId: number
  windowId: number
  delta: DeltaInfo | null
}

/** 构成条中的一项。 */
interface MixItem {
  key: string
  name: string
  amount: number
  percent: number
  color: string
}

/** 排行行。 */
interface RankRow {
  key: string
  index: string
  name: string
  scope: string
  amount: number
  delta: DeltaInfo | null
}

/** 等距时间序列：keys 与 values 一一对应，缺失时间点补 0。 */
interface TrendSeries {
  keys: string[]
  values: number[]
}

/*
 * 构成条配色：蜂蜜金到深赭的五档色阶，越靠前的项颜色越深，读起来与排行顺序一致。
 * 这里存的是 CSS 变量字符串而不是十六进制——色板归 tokens.css 所有，
 * 页面只引用语义（装饰/数据用蜂蜜金，正文与按钮用深赭），换令牌时构成条自动跟随。
 */
const MIX_COLORS = [
  'var(--ops-honey-strong)',
  'var(--ops-honey)',
  'var(--ops-accent-strong)',
  'var(--ops-accent)',
  'var(--ops-honey-line)',
]
/** 「其他」用中性分隔色，表示它不是一个具体食堂或档口。 */
const MIX_REST_COLOR = 'var(--ops-border-strong)'

/** 今天的零点，作为「本期」与截断基准；刷新时更新。 */
const today = ref(startOfDay(new Date()))

/** 当前周期的锚点日期：日视图是该日，周视图所在周，月视图所在月。 */
const anchor = ref<Date>(today.value)
const tab = ref<TabKey>('day')
const scopeRestaurantId = ref(0)

const restaurants = ref<RestaurantAdmin[]>([])
const windows = ref<WindowAdmin[]>([])

/** 本期报表；环比 / 同比基期由服务端随同一个响应返回，页面不再单独发请求。 */
const currentData = ref<SalesReport | null>(null)

/** 从服务端返回的对比基期还原成报表结构，供卡片、构成、排行统一取用。 */
const previousData = computed<SalesReport | null>(() => comparisonReport('PREVIOUS'))
const lastYearData = computed<SalesReport | null>(() => comparisonReport('YEAR'))

const loading = ref(false)
const loadError = ref('')
const catalogError = ref('')
const loadedAt = ref<Date | null>(null)

/** 请求序号：只接受最后一次发起的响应，避免快速切换周期时旧数据覆盖新数据。 */
let requestToken = 0

/** 目录索引。 */
const restaurantById = computed(
  () => new Map(restaurants.value.map((item) => [item.restaurantId, item])),
)
const windowById = computed(() => new Map(windows.value.map((item) => [item.windowId, item])))
const windowCountByRestaurant = computed(() => {
  const counts = new Map<number, number>()
  for (const item of windows.value) {
    counts.set(item.restaurantId, (counts.get(item.restaurantId) ?? 0) + 1)
  }
  return counts
})

/** 年份下拉：今年往前 6 年。 */
const yearOptions = computed(() => {
  const current = today.value.getFullYear()
  return Array.from({ length: 7 }, (_, index) => current - index)
})

onMounted(async () => {
  await loadCatalog()
  await load()
})

/** 读取食堂与档口目录；两者互不阻塞，失败只影响名称与档口数量展示。 */
async function loadCatalog(): Promise<void> {
  catalogError.value = ''
  const [restaurantResult, windowResult] = await Promise.allSettled([
    listRestaurants(),
    listWindows(),
  ])

  if (restaurantResult.status === 'fulfilled') {
    restaurants.value = restaurantResult.value
  } else {
    catalogError.value = describeApiError(
      restaurantResult.reason,
      '食堂目录加载失败，食堂名称可能显示为编号；流水数据不受影响。',
      { forbidden: '当前账号没有读取食堂目录的权限。' },
    )
  }

  // 档口目录只对档口负责人与餐厅经理开放；总经理无权限时静默降级为「不知道档口数量」。
  windows.value = windowResult.status === 'fulfilled' ? windowResult.value : []
}

/** 点「刷新」：把「今日」推进到当前，再重新取数。 */
function refresh(): void {
  today.value = startOfDay(new Date())
  void load()
}

/** 切周期：锚点日期保留，所以「日 → 月」自然落到这一天所在的月。 */
function switchTab(key: TabKey): void {
  if (tab.value === key) return
  tab.value = key
  void load()
}

/** 上一期 / 下一期。 */
function step(direction: number): void {
  if (direction > 0 && atLatest.value) return
  const current = anchor.value
  switch (tab.value) {
    case 'day':
      anchor.value = addDays(current, direction)
      break
    case 'week':
      anchor.value = addDays(current, direction * 7)
      break
    case 'month':
      anchor.value = new Date(current.getFullYear(), current.getMonth() + direction, 1)
      break
    case 'quarter':
      anchor.value = new Date(current.getFullYear(), current.getMonth() + direction * 3, 1)
      break
    default:
      anchor.value = new Date(current.getFullYear() + direction, 0, 1)
  }
  void load()
}

/** 回到当前周期。 */
function jumpToLatest(): void {
  today.value = startOfDay(new Date())
  anchor.value = today.value
  void load()
}

/**
 * 日期面板选中回调：value 已由 value-format 转成 YYYY-MM-DD 字符串。
 * 清空（clearable 已关闭）或格式异常时直接忽略，anchor 保持原值，
 * 避免看板在无基准日期的情况下重新取数。
 */
function onDateChange(value: string | null): void {
  if (typeof value !== 'string') return
  const date = parseDateInput(value)
  if (!date) return
  anchor.value = date
  void load()
}

/** 月份面板回调：value 为 YYYY-MM，解析后把 anchor 落到该月 1 号。 */
function onMonthChange(value: string | null): void {
  if (typeof value !== 'string') return
  if (!/^\d{4}-\d{2}$/.test(value)) return
  const [yearText = '0', monthText = '1'] = value.split('-')
  anchor.value = new Date(Number(yearText), Number(monthText) - 1, 1)
  void load()
}

/** 改年份时保留当前季度（季度视图）或直接落到年初（年视图）。 */
function onYearChange(value: number): void {
  const year = Number(value)
  if (!Number.isFinite(year)) return
  if (tab.value === 'quarter') {
    anchor.value = new Date(year, (quarterOf(anchor.value) - 1) * 3, 1)
  } else {
    anchor.value = new Date(year, 0, 1)
  }
  void load()
}

function onQuarterChange(value: number): void {
  const quarter = Number(value)
  if (!Number.isFinite(quarter)) return
  anchor.value = new Date(anchor.value.getFullYear(), (quarter - 1) * 3, 1)
  void load()
}

function onScopeChange(value: number): void {
  const next = Number(value)
  scopeRestaurantId.value = Number.isFinite(next) ? next : 0
  void load()
}

/** 日期面板只允许选到今天：对应原先 date 输入框 max 属性的限制。 */
function isAfterToday(date: Date): boolean {
  return startOfDay(date).getTime() > today.value.getTime()
}

/** 只有选中食堂时才传 restaurantId；0 表示全部食堂，必须省略该参数。 */
function scopeParam(): number | undefined {
  return scopeRestaurantId.value === 0 ? undefined : scopeRestaurantId.value
}

/** 全部食堂 → 回到未下钻状态。 */
function backToAll(): void {
  scopeRestaurantId.value = 0
  void load()
}

/** 点食堂卡片下钻；已下钻时卡片不可点。 */
function openCard(card: StatsCard): void {
  if (!card.navigable) return
  if (scopeRestaurantId.value !== 0) return
  scopeRestaurantId.value = card.restaurantId
  void load()
}

/* ---------------- 周期计算 ---------------- */

/** 当前期间。 */
const period = computed<PeriodView>(() => buildPeriod(tab.value, anchor.value))

/*
 * 环比 / 同比的基期区间不再由前端计算：请求时带 compare，服务端按「等长上一周期」
 * 与「去年同期」平移主区间，并把基期的汇总、档口明细、趋势一并返回。
 * 这样对比口径与本期完全一致，也不会出现前端各算一套日期导致错位。
 */

/** 当前是否已是最新一期（用于禁用「下一期」）。 */
const atLatest = computed(() => {
  const latest = buildPeriod(tab.value, today.value)
  return period.value.from.getTime() >= latest.from.getTime()
})

/** 构造某个锚点下的周期。 */
function buildPeriod(key: TabKey, date: Date): PeriodView {
  const year = date.getFullYear()
  const month = date.getMonth()

  if (key === 'day') {
    const from = startOfDay(date)
    const to = addDays(from, 1)
    return {
      from,
      to,
      bucket: 'HOUR',
      label: `${dateInput(from)} ${weekdayLabel(from)}`,
      caption: '当日',
    }
  }

  if (key === 'week') {
    const from = startOfWeek(date)
    const to = addDays(from, 7)
    return {
      from,
      to,
      bucket: 'DAY',
      label: `${from.getFullYear()} 年第 ${isoWeek(from)} 周`,
      caption: `${shortDate(from)} 至 ${shortDate(addDays(to, -1))} · 7 天`,
    }
  }

  if (key === 'month') {
    const from = new Date(year, month, 1)
    const to = new Date(year, month + 1, 1)
    const days = Math.round((to.getTime() - from.getTime()) / DAY_MS)
    return {
      from,
      to,
      bucket: 'DAY',
      label: `${year} 年 ${month + 1} 月`,
      caption: `${shortDate(from)} 至 ${shortDate(addDays(to, -1))} · ${days} 天`,
    }
  }

  if (key === 'quarter') {
    const quarter = Math.floor(month / 3)
    const from = new Date(year, quarter * 3, 1)
    const to = new Date(year, quarter * 3 + 3, 1)
    const days = Math.round((to.getTime() - from.getTime()) / DAY_MS)
    return {
      from,
      to,
      bucket: 'WEEK',
      label: `${year} 年第 ${quarter + 1} 季度`,
      caption: `${shortDate(from)} 至 ${shortDate(addDays(to, -1))} · ${days} 天`,
    }
  }

  const from = new Date(year, 0, 1)
  const to = new Date(year + 1, 0, 1)
  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS)
  return {
    from,
    to,
    bucket: 'MONTH',
    label: `${year} 年`,
    caption: `01-01 至 12-31 · ${days} 天`,
  }
}

/** 已过天数：未结束的周期按今天算，日均流水才不会因为未来天数被摊薄。 */
function elapsedDays(value: Period): number {
  const dayEnd = addDays(today.value, 1)
  const end = value.to.getTime() > dayEnd.getTime() ? dayEnd : value.to
  const span = Math.round((end.getTime() - value.from.getTime()) / DAY_MS)
  return Math.max(span, 1)
}

/** 均值除数：日视图按 24 个整点，其余按基期自己的已过天数。 */
function divisorOf(report: SalesReport): number {
  return tab.value === 'day' ? 24 : elapsedDays(periodOf(report))
}

/* ---------------- 取数 ---------------- */

/**
 * 按当前条件取数：一个请求取回本期与对比基期。
 *
 * 年视图的「上一期」就是去年，与同比重合，所以只请求 YEAR，避免返回两份相同数据。
 */
async function load(): Promise<void> {
  const token = ++requestToken
  loading.value = true
  loadError.value = ''

  try {
    const report = await fetchSalesReport({
      from: isoDateTime(period.value.from),
      to: isoDateTime(period.value.to),
      bucket: period.value.bucket,
      compare: tab.value === 'year' ? 'YEAR' : 'BOTH',
      restaurantId: scopeParam(),
    })

    if (token !== requestToken) return
    currentData.value = report
    loadedAt.value = new Date()
  } catch (error) {
    if (token !== requestToken) return
    loadError.value = describeApiError(error, '经营统计加载失败，请稍后重试。', {
      forbidden: '当前账号没有查看经营统计的权限。',
      notFound: '所选食堂不在当前账号的数据范围内。',
    })
  } finally {
    if (token === requestToken) loading.value = false
  }
}

/** 数据刷新时刻。 */
const loadedAtText = computed(() => {
  if (!loadedAt.value) return '尚未读取数据'
  return `数据截至 ${shortDateTime(loadedAt.value)}`
})

/* ---------------- 概览带 ---------------- */

/** 从服务端返回的对比基期还原成报表结构，供卡片、构成、排行统一取用。 */
function comparisonReport(label: 'PREVIOUS' | 'YEAR'): SalesReport | null {
  const match = currentData.value?.comparisons?.find((item) => item.label === label)
  if (!match) return null
  return {
    from: match.from,
    to: match.to,
    windowId: currentData.value?.windowId ?? null,
    orderCount: match.orderCount,
    grossAmount: match.grossAmount,
    averageOrderAmount: match.averageOrderAmount,
    paidQuantity: match.paidQuantity,
    windows: match.windows,
    trend: match.trend,
    comparisons: [],
  }
}

/** 把报表的起止时间还原成区间，用于天数计算与趋势补点。 */
function periodOf(report: SalesReport): Period {
  return {
    from: parseDateTime(report.from),
    to: parseDateTime(report.to),
    bucket: period.value.bucket,
  }
}

/** 基期文案：直接取服务端返回的基期区间，不再由前端推算。 */
const previousCaption = computed(() => captionOf(previousData.value))
const lastYearCaption = computed(() => captionOf(lastYearData.value))

function captionOf(report: SalesReport | null): string {
  if (!report) return ''
  const range = periodOf(report)
  return `${shortDate(range.from)} 至 ${shortDate(addDays(range.to, -1))}`
}

/** 概览带：流水、订单数、客单价、日均，各自带环比与同比。 */
const kpiCells = computed<KpiCell[]>(() => {
  const data = currentData.value
  const current = period.value
  const days = elapsedDays(current)
  const gross = data ? Number(data.grossAmount) || 0 : null
  const orders = data ? data.orderCount : null
  const average = data ? Number(data.averageOrderAmount) || 0 : null
  // 日视图的「均值」按整点时段算（24 个），其余视图按已过自然日算。
  const divisor = tab.value === 'day' ? 24 : days
  const mean = gross === null ? null : gross / divisor

  const previous = previousData.value
  const lastYear = lastYearData.value

  return [
    {
      key: 'gross',
      label: '本期流水',
      caption: current.caption,
      unit: '¥',
      value: gross === null ? '—' : amountText(gross),
      previous: previous
        ? compare(gross, Number(previous.grossAmount) || 0, '环比', previousCaption.value)
        : null,
      lastYear: lastYear
        ? compare(gross, Number(lastYear.grossAmount) || 0, '同比', lastYearCaption.value)
        : null,
      note: '尚未读取数据',
    },
    {
      key: 'orders',
      label: '订单数',
      caption: '已支付订单',
      unit: '',
      value: orders === null ? '—' : groupedNumber(orders),
      previous: previous
        ? compare(orders, previous.orderCount, '环比', previousCaption.value)
        : null,
      lastYear: lastYear
        ? compare(orders, lastYear.orderCount, '同比', lastYearCaption.value)
        : null,
      note: '含制作中与已完成',
    },
    {
      key: 'average',
      label: '客单价',
      caption: '流水 ÷ 订单数',
      unit: '¥',
      value: average === null ? '—' : money(average),
      previous: previous
        ? compare(average, Number(previous.averageOrderAmount) || 0, '环比', previousCaption.value)
        : null,
      lastYear: lastYear
        ? compare(average, Number(lastYear.averageOrderAmount) || 0, '同比', lastYearCaption.value)
        : null,
      note: '由服务端聚合',
    },
    {
      key: 'mean',
      label: tab.value === 'day' ? '时段均值' : '日均流水',
      caption: tab.value === 'day' ? '24 个整点' : `${days} 天日均`,
      unit: '¥',
      value: mean === null ? '—' : amountText(mean),
      previous: previous
        ? compare(
            mean,
            (Number(previous.grossAmount) || 0) / divisorOf(previous),
            '环比',
            previousCaption.value,
          )
        : null,
      lastYear: lastYear
        ? compare(
            mean,
            (Number(lastYear.grossAmount) || 0) / divisorOf(lastYear),
            '同比',
            lastYearCaption.value,
          )
        : null,
      note: tab.value === 'day' ? '当日流水 ÷ 24 小时' : '按已过自然日平均',
    },
  ]
})

/** 计算一个环比 / 同比；基期为零或没有基期数据时返回 null。 */
function compare(
  current: number | null,
  base: number | null,
  label: '环比' | '同比',
  caption: string,
): DeltaInfo | null {
  if (current === null || base === null) return null
  if (base === 0) {
    if (current === 0) return null
    return { label, text: '新增', dir: 'up', title: `${label}：${caption} 无流水` }
  }
  const percent = ((current - base) / base) * 100
  if (Math.abs(percent) < 0.05) {
    return { label, text: '持平', dir: 'flat', title: `${label}：${caption} ¥${amountText(base)}` }
  }
  return {
    label,
    text: `${percent > 0 ? '+' : ''}${percent.toFixed(1)}%`,
    dir: percent > 0 ? 'up' : 'down',
    title: `${label}：${caption} ¥${amountText(base)}`,
  }
}

/* ---------------- 卡片 ---------------- */

/** 全部食堂视图：把服务端已带食堂归属的档口行按食堂汇总。 */
function groupByRestaurant(report: SalesReport | null): Map<number, Cell> {
  const grouped = new Map<number, Cell>()
  for (const row of report?.windows ?? []) {
    const id = row.restaurantId ?? 0
    const cell = grouped.get(id) ?? { grossAmount: 0, orderCount: 0, paidQuantity: 0 }
    cell.grossAmount = round2(cell.grossAmount + (Number(row.grossAmount) || 0))
    cell.orderCount += row.orderCount
    cell.paidQuantity += row.paidQuantity
    grouped.set(id, cell)
  }
  return grouped
}

/** 单食堂视图：按档口汇总（同档口一个响应里只有一行，这里只做键归一）。 */
function groupByWindow(report: SalesReport | null): Map<number, Cell> {
  const grouped = new Map<number, Cell>()
  for (const row of report?.windows ?? []) {
    grouped.set(row.windowId, {
      grossAmount: Number(row.grossAmount) || 0,
      orderCount: row.orderCount,
      paidQuantity: row.paidQuantity,
    })
  }
  return grouped
}

/** 全部食堂的卡片：目录 ∪ 数据里出现过的食堂，零流水食堂也保留。 */
const canteenCards = computed<StatsCard[]>(() => {
  const current = groupByRestaurant(currentData.value)
  const previous = groupByRestaurant(previousData.value)
  const ids = new Set<number>([
    ...restaurants.value.map((item) => item.restaurantId),
    ...current.keys(),
    ...previous.keys(),
  ])
  const total = currentData.value ? Number(currentData.value.grossAmount) || 0 : 0
  const hasPrevious = previousData.value !== null

  return sortCards(
    [...ids].map((id) => {
      const cell = current.get(id) ?? null
      const amount = cell?.grossAmount ?? 0
      const orders = cell?.orderCount ?? 0
      return {
        key: `restaurant-${id}`,
        name: restaurantName(id),
        meta: restaurantMeta(id),
        amount,
        orders,
        average: orders > 0 ? amount / orders : 0,
        share: total > 0 ? (amount / total) * 100 : 0,
        shareLabel: '全平台',
        navigable: id > 0,
        restaurantId: id,
        windowId: 0,
        delta: hasPrevious
          ? compare(amount, previous.get(id)?.grossAmount ?? 0, '环比', previousCaption.value)
          : null,
      }
    }),
  )
})

/** 单食堂的卡片：该食堂下的档口。 */
const windowCards = computed<StatsCard[]>(() => {
  const current = groupByWindow(currentData.value)
  const previous = groupByWindow(previousData.value)
  const ids = new Set<number>([
    ...windows.value
      .filter((item) => item.restaurantId === scopeRestaurantId.value)
      .map((item) => item.windowId),
    ...current.keys(),
    ...previous.keys(),
  ])
  const total = currentData.value ? Number(currentData.value.grossAmount) || 0 : 0
  const hasPrevious = previousData.value !== null

  return sortCards(
    [...ids].map((id) => {
      const cell = current.get(id) ?? null
      const amount = cell?.grossAmount ?? 0
      const orders = cell?.orderCount ?? 0
      return {
        key: `window-${id}`,
        name: windowName(id),
        meta: `档口编号 ${id}`,
        amount,
        orders,
        average: orders > 0 ? amount / orders : 0,
        share: total > 0 ? (amount / total) * 100 : 0,
        shareLabel: '本食堂',
        navigable: false,
        restaurantId: scopeRestaurantId.value,
        windowId: id,
        delta: hasPrevious
          ? compare(amount, previous.get(id)?.grossAmount ?? 0, '环比', previousCaption.value)
          : null,
      }
    }),
  )
})

/** 当前卡片集合。 */
const cards = computed(() =>
  scopeRestaurantId.value === 0 ? canteenCards.value : windowCards.value,
)

/** 流水降序，同额按名称，保证刷新前后位置稳定。 */
function sortCards(list: StatsCard[]): StatsCard[] {
  return list.sort(
    (left, right) =>
      right.amount - left.amount || left.name.localeCompare(right.name, 'zh-Hans-CN'),
  )
}

/** 卡片区标题：全部食堂看食堂维度，选定食堂后看档口维度。 */
const cardTitle = computed(() =>
  scopeRestaurantId.value === 0
    ? '食堂流水'
    : `${restaurantName(scopeRestaurantId.value)} · 档口流水`,
)

/** 卡片区说明：排序依据与数量。 */
const cardCaption = computed(() => {
  const unit = scopeRestaurantId.value === 0 ? '个食堂' : '个档口'
  return `按${period.value.label}流水排序 · ${cards.value.length} ${unit}`
})

/* ---------------- 趋势 ---------------- */

/** 本期序列；服务端只返回有成交的时间点，这里按粒度补齐成等距序列。 */
const trendCurrent = computed<TrendSeries>(() =>
  denseSeries(period.value, period.value.bucket, currentData.value?.trend ?? []),
)

/** 去年同期序列：用它自己的区间补点，再按索引与本期对齐。 */
const trendLastYear = computed<TrendSeries>(() => {
  const report = lastYearData.value
  if (!report) return { keys: [], values: [] }
  const base = periodOf(report)
  return denseSeries(base, base.bucket, report.trend)
})

/** 是否有可画的数据。 */
const hasTrend = computed(
  () =>
    trendCurrent.value.values.some((value) => value > 0) ||
    trendLastYear.value.values.some((value) => value > 0),
)

/** 全部为零时的提示文案。 */
const trendEmptyText = computed(() =>
  tab.value === 'day' ? '所选这一天还没有已支付流水。' : '该周期内暂无已支付流水。',
)

/** 走势标题与口径。 */
const trendTitle = computed(() => {
  switch (tab.value) {
    case 'day':
      return '当日走势 · 按时段'
    case 'week':
      return '本周走势 · 按日'
    case 'month':
      return '本月走势 · 按日'
    case 'quarter':
      return '本季度走势 · 按周'
    default:
      return '全年走势 · 按月'
  }
})

/** 本期峰值：直接读补齐后的序列，标出最高的一段时间。 */
const peakText = computed(() => {
  const { keys, values } = trendCurrent.value
  if (values.length === 0) return ''
  let best = 0
  for (let index = 1; index < values.length; index += 1) {
    if ((values[index] ?? 0) > (values[best] ?? 0)) best = index
  }
  const peak = values[best] ?? 0
  if (peak <= 0) return ''
  return `峰值 ${formatPeriodKey(keys[best] ?? '')} · ¥${compactAmount(peak)}`
})

/** 趋势图坐标系：固定 viewBox，靠 preserveAspectRatio 自适应宽度。 */
const CHART = { width: 1000, height: 240, padTop: 16, padBottom: 16, padX: 8 }

/** 纵轴上界：抬到 3 等分的整刻度，参考线落在好看的数值上。 */
const chartMax = computed(() => {
  const peak = Math.max(...trendCurrent.value.values, ...trendLastYear.value.values, 0)
  return niceTop(peak * 1.06)
})

/** 把任意上界抬到 3 等分的整刻度。 */
function niceTop(raw: number): number {
  if (raw <= 0) return 100
  const magnitude = 10 ** Math.floor(Math.log10(raw / 3))
  const candidates = [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude)
  const step = candidates.find((value) => value * 3 >= raw) ?? magnitude * 10
  return step * 3
}

/** 横坐标：序列自身铺满绘图区，两条线各自按长度对齐。 */
function xOf(index: number, count: number): number {
  if (count <= 1) return CHART.width / 2
  return CHART.padX + (index * (CHART.width - CHART.padX * 2)) / (count - 1)
}

/** 纵坐标：0 贴底，上界顶到绘图区顶部。 */
function yOf(value: number): number {
  const plot = CHART.height - CHART.padTop - CHART.padBottom
  const ratio = chartMax.value > 0 ? Math.min(value / chartMax.value, 1) : 0
  return CHART.height - CHART.padBottom - ratio * plot
}

/** 生成折线路径。 */
function linePath(values: number[]): string {
  return values
    .map(
      (value, index) =>
        `${index === 0 ? 'M' : 'L'}${xOf(index, values.length).toFixed(1)} ${yOf(value).toFixed(1)}`,
    )
    .join(' ')
}

const chartLine = computed(() => linePath(trendCurrent.value.values))
const lastYearLine = computed(() => linePath(trendLastYear.value.values))

/** 面积填充只画本期，去年用虚线做对照，避免两条面叠在一起看不清。 */
const chartArea = computed(() => {
  const values = trendCurrent.value.values
  if (values.length === 0) return ''
  const bottom = CHART.height - CHART.padBottom
  const start = xOf(0, values.length).toFixed(1)
  const end = xOf(values.length - 1, values.length).toFixed(1)
  const line = values
    .map((value, index) => `L${xOf(index, values.length).toFixed(1)} ${yOf(value).toFixed(1)}`)
    .join(' ')
  return `M${start} ${bottom} ${line} L${end} ${bottom} Z`
})

/** 本期最后一点。 */
const lastPoint = computed(() => {
  const values = trendCurrent.value.values
  const index = values.length - 1
  const value = values[index]
  if (index < 0 || value === undefined) return null
  return { x: xOf(index, values.length), y: yOf(value) }
})

/** 两条参考线，标签放在右侧留白里。 */
const chartGrid = computed(() => {
  if (!hasTrend.value) return []
  const top = chartMax.value
  return [top / 3, (top * 2) / 3].map((value) => {
    const y = yOf(value)
    return {
      value,
      y: Number(y.toFixed(1)),
      percent: Number(((y / CHART.height) * 100).toFixed(2)),
      label: compactAmount(value),
    }
  })
})

/** 横轴刻度：最多 5 个。 */
const axisTicks = computed(() => {
  const keys = trendCurrent.value.keys
  if (keys.length === 0) return []
  if (keys.length <= 6) return keys.map(formatPeriodKey)
  return Array.from({ length: 5 }, (_, index) =>
    formatPeriodKey(keys[Math.round((index * (keys.length - 1)) / 4)] ?? ''),
  )
})

/**
 * 把服务端返回的稀疏趋势点补齐成等距序列。
 *
 * 统计 SQL 只返回有成交的时间段，缺段必须补 0，否则曲线会把「没生意的一天」直接抹掉，
 * 同比两条线也会错位。
 */
function denseSeries(
  base: Period,
  bucket: SalesTrendBucket,
  points: SalesTrendPoint[],
): TrendSeries {
  const lookup = new Map(points.map((point) => [point.period, Number(point.grossAmount) || 0]))
  const keys = periodKeys(base, bucket)
  return { keys, values: keys.map((key) => lookup.get(key) ?? 0) }
}

/** 按粒度枚举区间内的时间键。 */
function periodKeys(base: Period, bucket: SalesTrendBucket): string[] {
  const keys: string[] = []
  if (bucket === 'HOUR') {
    let cursor = base.from
    while (cursor.getTime() < base.to.getTime()) {
      keys.push(`${dateInput(cursor)} ${pad(cursor.getHours())}`)
      cursor = new Date(
        cursor.getFullYear(),
        cursor.getMonth(),
        cursor.getDate(),
        cursor.getHours() + 1,
      )
    }
    return keys
  }
  if (bucket === 'YEAR') {
    let cursor = new Date(base.from.getFullYear(), 0, 1)
    while (cursor.getTime() < base.to.getTime()) {
      keys.push(String(cursor.getFullYear()))
      cursor = new Date(cursor.getFullYear() + 1, 0, 1)
    }
    return keys
  }
  if (bucket === 'MONTH') {
    let cursor = new Date(base.from.getFullYear(), base.from.getMonth(), 1)
    while (cursor.getTime() < base.to.getTime()) {
      keys.push(`${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`)
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)
    }
    return keys
  }
  if (bucket === 'WEEK') {
    let cursor = base.from
    while (cursor.getTime() < base.to.getTime()) {
      keys.push(isoWeekKey(cursor))
      cursor = addDays(cursor, 7)
    }
    return keys
  }
  let cursor = base.from
  while (cursor.getTime() < base.to.getTime()) {
    keys.push(dateInput(cursor))
    cursor = addDays(cursor, 1)
  }
  return keys
}

/* ---------------- 构成与排行 ---------------- */

/** 流水构成：全部食堂看食堂结构，选定食堂看档口结构；超过 5 项并入「其他」。 */
const composition = computed<{ items: MixItem[]; caption: string }>(() => {
  const rows = currentData.value?.windows ?? []
  const buckets = new Map<number, { name: string; amount: number }>()

  for (const row of rows) {
    const key = scopeRestaurantId.value === 0 ? (row.restaurantId ?? 0) : row.windowId
    const name =
      scopeRestaurantId.value === 0 ? restaurantName(key) : row.windowName || windowName(key)
    const bucket = buckets.get(key) ?? { name, amount: 0 }
    bucket.amount = round2(bucket.amount + (Number(row.grossAmount) || 0))
    buckets.set(key, bucket)
  }

  const sorted = [...buckets.entries()].sort((left, right) => right[1].amount - left[1].amount)
  const total = sorted.reduce((sum, [, item]) => sum + item.amount, 0)
  if (total <= 0) return { items: [], caption: '暂无流水' }

  const head = sorted.slice(0, 5)
  const rest = sorted.slice(5)
  const items: MixItem[] = head.map(([key, item], index) => ({
    key: `slice-${key}`,
    name: item.name,
    amount: item.amount,
    percent: (item.amount / total) * 100,
    color: MIX_COLORS[index] ?? 'var(--ops-honey-line)',
  }))

  if (rest.length > 0) {
    const amount = rest.reduce((sum, [, item]) => sum + item.amount, 0)
    items.push({
      key: 'slice-rest',
      name: `其他 ${rest.length} 项`,
      amount: round2(amount),
      percent: (amount / total) * 100,
      color: MIX_REST_COLOR,
    })
  }

  const caption =
    scopeRestaurantId.value === 0
      ? `按食堂拆分 · ${sorted.length} 个食堂`
      : `按档口拆分 · ${sorted.length} 个档口`
  return { items, caption }
})

/** 排行：档口维度，全平台取前 10，单食堂列出全部，带档口级环比。 */
const ranking = computed<RankRow[]>(() => {
  const rows = [...(currentData.value?.windows ?? [])]
    .sort((left, right) => Number(right.grossAmount) - Number(left.grossAmount))
    .slice(0, 10)
  const previous = new Map(
    (previousData.value?.windows ?? []).map((row) => [row.windowId, Number(row.grossAmount) || 0]),
  )
  const hasPrevious = previousData.value !== null

  return rows.map((row, index) => {
    const amount = Number(row.grossAmount) || 0
    return {
      key: `${row.windowId}`,
      index: String(index + 1).padStart(2, '0'),
      name: row.windowName || windowName(row.windowId),
      scope:
        scopeRestaurantId.value === 0
          ? row.restaurantId
            ? restaurantName(row.restaurantId)
            : '未归属食堂'
          : '',
      amount,
      delta: hasPrevious
        ? compare(amount, previous.get(row.windowId) ?? 0, '环比', previousCaption.value)
        : null,
    }
  })
})

/** 排行说明。 */
const rankingCaption = computed(() => {
  const scope = scopeRestaurantId.value === 0 ? '全平台' : restaurantName(scopeRestaurantId.value)
  return `${period.value.label} · ${scope} · 按流水降序`
})

/* ---------------- 文案与格式化 ---------------- */

/** 食堂名称；0 表示服务端没拿到食堂归属。 */
function restaurantName(id: number): string {
  if (id <= 0) return '未归属食堂'
  return restaurantById.value.get(id)?.restaurantName ?? `食堂 #${id}`
}

/** 档口名称：优先用报表里的名称，其次目录，最后编号。 */
function windowName(id: number): string {
  return windowById.value.get(id)?.windowName ?? `档口 #${id}`
}

/** 食堂卡片副标题：编码 + 档口数量，缺一项少显示一段。 */
function restaurantMeta(id: number): string {
  if (id <= 0) return '缺少食堂归属'
  const code = restaurantById.value.get(id)?.restaurantCode
  const count = windowCountByRestaurant.value.get(id)
  const parts: string[] = []
  if (code) parts.push(code)
  else parts.push(`食堂编号 ${id}`)
  if (count !== undefined) parts.push(`${count} 个档口`)
  return parts.join(' · ')
}

/** 趋势键转横轴标签。 */
function formatPeriodKey(key: string): string {
  if (/^\d{4}-\d{2}-\d{2} \d{2}$/.test(key)) return `${key.slice(11)}:00`
  if (/^\d{4}-W\d{2}$/.test(key)) return key.slice(5)
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return key.slice(5)
  if (/^\d{4}-\d{2}$/.test(key)) return `${Number(key.slice(5))}月`
  if (/^\d{4}$/.test(key)) return `${key}年`
  return key
}

/** 金额，整数带千分位，有角分时保留两位。 */
function amountText(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const [integer = '0', decimal = '00'] = Number(value).toFixed(2).split('.')
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return decimal === '00' ? grouped : `${grouped}.${decimal}`
}

/** 精确金额，固定两位。 */
function money(value: number | null | undefined): string {
  if (value === null || value === undefined) return '0.00'
  return Number(value).toFixed(2)
}

/** 卡片内金额：上万折成「万 / 亿」，避免卡片里数字互相挤压。 */
function compactAmount(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const amount = Number(value) || 0
  if (Math.abs(amount) >= 100_000_000) return `${trimZero(amount / 100_000_000)}亿`
  if (Math.abs(amount) >= 10_000) return `${trimZero(amount / 10_000)}万`
  return amount.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
}

function trimZero(value: number): string {
  return Number(value.toFixed(1)).toString()
}

function groupedNumber(value: number): string {
  return Math.round(Number(value) || 0).toLocaleString('zh-CN')
}

/** 金额求和后收敛到分，避免浮点累加出现 .999。 */
function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function isoDateTime(date: Date): string {
  return `${dateInput(date)}T00:00:00`
}

/** 日期加天数，使用本地时间避免时区偏移。 */
function addDays(date: Date, days: number): Date {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

/** 本地零点。 */
function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

/** 本周从周一开始。 */
function startOfWeek(date: Date): Date {
  const day = date.getDay()
  const offset = day === 0 ? 6 : day - 1
  return addDays(startOfDay(date), -offset)
}

/** 当前季度（1–4）。 */
function quarterOf(date: Date): number {
  return Math.floor(date.getMonth() / 3) + 1
}

/** ISO 周号。 */
function isoWeek(date: Date): number {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const weekday = (target.getDay() + 6) % 7
  target.setDate(target.getDate() - weekday + 3)
  const firstThursday = new Date(target.getFullYear(), 0, 4)
  const firstWeekday = (firstThursday.getDay() + 6) % 7
  firstThursday.setDate(firstThursday.getDate() - firstWeekday + 3)
  return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * DAY_MS))
}

/** ISO 周键，格式与服务端 `%x-W%v` 一致（ISO 周年 + 周号）。 */
function isoWeekKey(date: Date): string {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const weekday = (target.getDay() + 6) % 7
  target.setDate(target.getDate() - weekday + 3)
  const year = target.getFullYear()
  const firstThursday = new Date(year, 0, 4)
  const firstWeekday = (firstThursday.getDay() + 6) % 7
  firstThursday.setDate(firstThursday.getDate() - firstWeekday + 3)
  const week = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * DAY_MS))
  return `${year}-W${pad(week)}`
}

/** 星期文案。 */
function weekdayLabel(date: Date): string {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()] ?? ''
}

/** yyyy-MM-dd，作为日期输入与接口参数。 */
function dateInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** yyyy-MM，用于月份输入的 value。 */
function monthInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

/** 解析日期输入为本地零点；非法值返回 null。 */
function parseDateInput(value: string): Date | null {
  if (!value) return null
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * 解析接口返回的 ISO 日期时间。
 *
 * 服务端返回的是不带时区后缀的本地时间，直接 new Date() 在部分浏览器会按 UTC 解释，
 * 这里手工拆分，保证与页面其他日期计算同处本地时区。
 */
function parseDateTime(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!match) return startOfDay(today.value)
  const [, year = '1970', month = '01', day = '01', hour = '00', minute = '00'] = match
  return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
}

/** 月-日。 */
function shortDate(value: Date): string {
  return `${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

/** 月-日 时:分。 */
function shortDateTime(date: Date): string {
  return `${shortDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
</script>

<style scoped>
/*
 * 结构：周期控制条 → 本期指标（含环比 / 同比）→ 食堂或档口卡片
 * → 走势对照与流水构成 → 档口排行。整页以数字与图形为主，不放明细表格。
 *
 * 配色分工遵守全局令牌：深赭（--ops-primary）只出现在文字按钮与选中文字上，
 * 蜂蜜金（--ops-honey*）只出现在图表、进度条、构成条这些「数据可视化」位置，
 * 中性色一律取暖灰令牌，页面里不写死十六进制色值。
 */

/* ---- 页头 ---- */
.stats-head-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 12px;
  padding-bottom: 2px;
}

.stats-stamp {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--ops-muted);
  font-size: 11px;
  white-space: nowrap;
}

.stats-stamp i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ops-success);
}

/* ---- 周期控制条：磨砂卡内两行，上行周期胶囊，下行期间步进与食堂范围 ---- */
.stats-controls {
  overflow: hidden;
  margin-bottom: 14px;
}

.stats-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--ops-border-soft);
}

/*
 * 周期切换做成胶囊组：选中项用蜂蜜金软底 + 一道内描边浮起，
 * 和侧栏导航的选中语言一致；不再用下划线，避免与表格分节线混淆。
 */
.stats-tab {
  padding: 6px 16px;
  border: 1px solid transparent;
  border-radius: var(--ops-radius-pill);
  color: var(--ops-muted);
  background: none;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.stats-tab:hover {
  color: var(--ops-ink);
  background: rgb(255 255 255 / 72%);
}

.stats-tab:active {
  transform: scale(0.97);
}

.stats-tab[aria-pressed='true'] {
  color: var(--ops-primary);
  background: linear-gradient(135deg, var(--ops-honey-soft), var(--ops-primary-soft));
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
  font-weight: 600;
}

.stats-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding: 12px 14px 13px;
}

.stats-stepper {
  display: flex;
  align-items: center;
  gap: 6px;
}

.stats-nav {
  display: inline-flex;
  width: 30px;
  height: 34px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink-secondary);
  background: rgb(255 255 255 / 82%);
  cursor: pointer;
  transition:
    border-color var(--ops-dur-fast) var(--ops-ease),
    color var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.stats-nav:hover:not(:disabled) {
  border-color: var(--ops-border-strong);
  color: var(--ops-primary);
}

.stats-nav:active:not(:disabled) {
  transform: scale(0.97);
}

.stats-nav:disabled {
  color: var(--ops-muted);
  cursor: not-allowed;
  opacity: 0.6;
}

.stats-nav svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/*
 * 日期触发器压回控制条高度：全局皮肤按 38px 设计，这里与 34px 的翻页按钮对齐。
 * 双类名是为了压过全局 `:root .el-date-editor.el-input { width: 100% }`。
 */
.stats-stepper .stats-date.stats-date {
  width: 158px;
}

.stats-stepper .stats-date.stats-date :deep(.el-input__wrapper) {
  min-height: 34px;
  font-variant-numeric: tabular-nums;
}

/*
 * 年份 / 季度下拉：组件库默认 width:100%，放进 flex 控制条会被拉满，
 * 这里收窄到固定宽度并压到 34px，字号与相邻按钮一致。
 */
.stats-stepper .stats-select {
  width: 104px;
}

.stats-select :deep(.el-select__wrapper) {
  min-height: 34px;
  padding: 2px 10px;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
}

.stats-jump {
  padding: 0;
  border: 0;
  color: var(--ops-primary);
  background: none;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.stats-jump:hover {
  text-decoration: underline;
}

.stats-period-text {
  margin: 0;
  color: var(--ops-ink);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
}

.stats-period-text span {
  margin-left: 10px;
  color: var(--ops-muted);
  font-size: 11.5px;
  font-weight: 400;
}

.stats-scope {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.stats-scope__label {
  color: var(--ops-muted);
  font-size: 12px;
}

/* 食堂范围下拉与控制条同高；宽度固定，避免长食堂名把控制条挤换行。 */
.stats-scope .stats-scope__select {
  width: 168px;
}

.stats-scope .stats-scope__select :deep(.el-select__wrapper) {
  min-height: 34px;
  padding: 2px 10px;
  font-size: 12.5px;
}

/*
 * 指标卡：卡面、圆角、悬停浮起全部走公共 .ops-stat-card，
 * 这里只补三件公共类没有管的事——
 * 1. 刷新期间整组淡出，表示数字正在被替换；
 * 2. 「¥」单位比数值小一档，避免四张卡的数字被货币符号撑歪；
 * 3. 环比 / 同比在卡内只作带色文字，不再加胶囊底衬抢走数值的注意力。
 */
.stats-summary {
  margin-bottom: 2px;
  transition: opacity var(--ops-dur-base) var(--ops-ease);
}

.stats-summary.is-loading {
  opacity: 0.55;
}

.stats-unit {
  margin-right: 3px;
  color: var(--ops-muted);
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
}

.stats-delta-row {
  display: flex;
  min-height: 18px;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.stats-summary .stats-delta {
  padding: 0;
  background: none;
  font-size: 11.5px;
}

/*
 * 涨跌标记：卡片与排行里的胶囊。涨用暖茶青、跌用暖红、持平用暖灰，
 * 只标程度不抢数值；指标卡内会被改成纯色文字（见 .stats-summary .stats-delta）。
 */
.stats-delta {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--ops-radius-pill);
  font-size: 10.5px;
  line-height: 1.6;
  white-space: nowrap;
}

.stats-delta b {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.stats-delta--up {
  color: var(--ops-success);
  background: var(--ops-success-soft);
}

.stats-delta--down {
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
}

.stats-delta--flat {
  color: var(--ops-muted);
  background: var(--ops-info-soft);
}

/* ---- 卡片区：三列可点卡片，标题行复用公共分节标题 ---- */

/* 分节标题里的口径说明紧跟标题，留 8px 间距把「标题」与「口径」分开。 */
.ops-section-heading h2 span {
  margin-left: 8px;
}

.stats-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

/*
 * 食堂 / 档口卡片：与公共统计卡同一套玻璃质感（半透明白 + 贴地阴影），
 * 但它是可下钻的按钮，所以悬停要有「可以按」的反馈：上浮 2px、浮出悬停阴影、
 * 描边转成蜂蜜金。到位后按下再回缩，形成按下—回弹的连续感。
 */
.stats-card {
  display: flex;
  flex-direction: column;
  padding: 15px 17px 14px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-card);
  color: inherit;
  background: linear-gradient(165deg, var(--ops-glass-strong), var(--ops-glass));
  box-shadow: var(--ops-shadow-panel);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--ops-dur-base) var(--ops-ease),
    box-shadow var(--ops-dur-base) var(--ops-ease),
    transform var(--ops-dur-base) var(--ops-ease);
}

.stats-card:not(:disabled):hover {
  border-color: var(--ops-honey-line);
  box-shadow: var(--ops-shadow-hover);
  transform: translateY(-2px);
}

.stats-card:not(:disabled):active {
  transform: translateY(-1px) scale(0.995);
}

/* 下钻后卡片只承担展示，禁用态保持与正常卡片相同的观感，不与可点卡片抢注意力。 */
.stats-card:disabled {
  opacity: 1;
  cursor: default;
}

.stats-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.stats-card__name {
  display: block;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.stats-card__meta {
  display: block;
  margin-top: 4px;
  color: var(--ops-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.02em;
}

/* 下钻箭头默认弱色，悬停时转成蜂蜜金并向右上轻移——只作方向提示，不占布局。 */
.stats-card__open {
  flex: 0 0 auto;
  color: var(--ops-muted);
  transition:
    color var(--ops-dur-base) var(--ops-ease),
    transform var(--ops-dur-base) var(--ops-ease);
}

.stats-card:not(:disabled):hover .stats-card__open {
  color: var(--ops-honey-strong);
  transform: translate(1px, -1px);
}

.stats-card__open svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.stats-card__amount {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
}

.stats-card__amount b {
  color: var(--ops-ink);
  font-size: 23px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.stats-card__amount b em {
  margin-right: 2px;
  color: var(--ops-muted);
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
}

/* 占比条是数据刻度，用蜂蜜金色阶；4px 高、胶囊圆角，与状态标签同一套形状语言。 */
.stats-card__track {
  display: block;
  height: 4px;
  margin-top: 12px;
  overflow: hidden;
  border-radius: var(--ops-radius-pill);
  background: var(--ops-border-soft);
}

.stats-card__track span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--ops-honey), var(--ops-honey-strong));
}

.stats-card__foot {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
  color: var(--ops-muted);
  font-size: 11px;
}

.stats-card__foot b {
  color: var(--ops-ink-secondary);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* ---- 走势与构成 ---- */
.stats-lower {
  display: grid;
  grid-template-columns: minmax(0, 1.62fr) minmax(0, 1fr);
  gap: 12px;
  margin-top: 22px;
}

.stats-panel {
  padding: 15px 18px 16px;
}

.stats-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.stats-panel__head h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 13.5px;
  font-weight: 600;
}

.stats-panel__cap {
  color: var(--ops-muted);
  font-size: 11px;
  white-space: nowrap;
}

.stats-panel__empty {
  margin: 0;
  padding: 54px 0;
  color: var(--ops-muted);
  font-size: 12px;
  text-align: center;
}

.stats-legend {
  display: flex;
  align-items: center;
  gap: 14px;
}

.stats-legend__item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ops-muted);
  font-size: 10.5px;
  white-space: nowrap;
}

/* 图例：本期是蜂蜜金实线，去年同期是深赭虚线——两条线都属装饰，不承担正文可读性。 */
.stats-legend__line {
  width: 16px;
  height: 0;
  border-top: 2px solid var(--ops-honey-strong);
}

.stats-legend__line--last {
  border-top: 1.5px dashed var(--ops-accent);
}

.stats-chart {
  padding-top: 6px;
}

.stats-chart__plot {
  position: relative;
  height: 198px;
  padding-right: 46px;
}

.stats-chart__svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.stats-chart__grid {
  stroke: var(--ops-border);
  stroke-width: 1;
  stroke-dasharray: 3 5;
}

/*
 * 曲线：本期取蜂蜜金加深版（#c08a2e 一档），在暖白底上比深赭更亮、比浅金更清楚；
 * 去年同期用深赭虚线压在后面，两者靠明度与线型区分，不靠两种彩色。
 */
.stats-chart__line {
  stroke: var(--ops-honey-strong);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.stats-chart__line--last {
  stroke: var(--ops-accent);
  stroke-width: 1.5;
  stroke-dasharray: 4 4;
  opacity: 0.7;
}

/* 末点做成描边圆点：白色填充让圆点与曲线分段，避免在末端糊成一团。 */
.stats-chart__dot {
  fill: var(--ops-surface);
  stroke: var(--ops-honey-strong);
  stroke-width: 2;
}

.stats-chart__glabel {
  position: absolute;
  right: 0;
  color: var(--ops-muted);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
  transform: translateY(-50%);
}

.stats-chart__axis {
  display: flex;
  justify-content: space-between;
  padding: 6px 46px 0 0;
  color: var(--ops-muted);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

/* ---- 构成 ---- */
.stats-mix {
  display: grid;
  gap: 13px;
  padding-top: 6px;
}

/* 构成条：一条堆叠细带 + 下方图例，色块颜色由脚本按令牌色阶给出。 */
.stats-mix__bar {
  display: flex;
  height: 8px;
  overflow: hidden;
  border-radius: var(--ops-radius-pill);
  background: var(--ops-border-soft);
}

.stats-mix__bar span {
  display: block;
  height: 100%;
}

/* 相邻色块之间留一道白缝，段多时也读得出边界。 */
.stats-mix__bar span + span {
  box-shadow: inset 1px 0 0 var(--ops-surface);
}

.stats-mix__list {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.stats-mix__list li {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto 44px;
  align-items: center;
  gap: 9px;
  padding: 7px 0;
  border-bottom: 1px dashed var(--ops-border-soft);
  font-size: 11.5px;
}

.stats-mix__list li:last-child {
  border-bottom: 0;
}

.stats-mix__list i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.stats-mix__name {
  min-width: 0;
  overflow: hidden;
  color: var(--ops-ink-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stats-mix__amount {
  color: var(--ops-ink);
  font-variant-numeric: tabular-nums;
}

.stats-mix__list b {
  color: var(--ops-muted);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

/* ---- 排行 ---- */
.stats-rank-panel {
  margin-top: 12px;
}

.stats-rank {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 36px;
}

.stats-rank__row {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  border-bottom: 1px dashed var(--ops-border-soft);
}

.stats-rank__row:nth-last-child(-n + 2) {
  border-bottom: 0;
}

/* 排行序号是辅助刻度，取弱色等宽数字，不参与排名强调。 */
.stats-rank__index {
  color: var(--ops-muted);
  font-family: var(--font-mono);
  font-size: 10px;
}

.stats-rank__name {
  display: flex;
  min-width: 0;
  align-items: baseline;
  gap: 8px;
  color: var(--ops-ink);
  font-size: 12.5px;
}

.stats-rank__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stats-rank__name small {
  flex: 0 0 auto;
  color: var(--ops-muted);
  font-size: 10.5px;
}

.stats-rank__amount {
  color: var(--ops-ink);
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.stats-rank__delta {
  color: var(--ops-muted);
  font-size: 10.5px;
}

@media (max-width: 1240px) {
  .stats-rank {
    grid-template-columns: minmax(0, 1fr);
  }

  .stats-rank__row:nth-last-child(2) {
    border-bottom: 1px dashed var(--ops-border-soft);
  }
}

@media (max-width: 1180px) {
  .stats-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 1080px) {
  .stats-lower {
    grid-template-columns: minmax(0, 1fr);
  }

  .stats-scope {
    margin-left: 0;
  }
}

@media (max-width: 860px) {
  .stats-cards {
    grid-template-columns: minmax(0, 1fr);
  }
}

/*
 * 减少动态：卡片悬停与胶囊按下不再位移或缩放，
 * 只保留描边与阴影的颜色变化，让「能不能点」仍靠颜色读出来。
 */
@media (prefers-reduced-motion: reduce) {
  .stats-card,
  .stats-tab,
  .stats-nav {
    transition-property: border-color, color, background-color, box-shadow;
  }

  .stats-card:not(:disabled):hover,
  .stats-card:not(:disabled):active,
  .stats-tab:active,
  .stats-nav:active:not(:disabled) {
    transform: none;
  }

  .stats-summary {
    transition: none;
  }
}
</style>
