<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">经营报表</h1>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="loadReport">
        刷新报表
      </BaseButton>
    </section>

    <!--
      查询条件做成一张玻璃卡：左对齐字段，右侧按钮只承担「按当前区间重查」。
      面板本身带磨砂底与浮起阴影（.ops-panel），这里不另加底色。
    -->
    <section
      class="ops-panel report-filters ops-panel--rise"
      style="--i: 0"
      aria-label="报表时间筛选"
    >
      <form class="report-filter-form" @submit.prevent="applyRange">
        <label v-if="canFilterWindow" class="report-field">
          <span>档口</span>
          <el-select
            v-model="selectedWindowId"
            class="report-field__window"
            :disabled="windowsLoading"
            @change="loadReport"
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
        <label class="report-field">
          <span>开始日期</span>
          <!-- 日期面板输出 YYYY-MM-DD，与 dateInput 口径一致；起止互斥交给 disabled-date。 -->
          <el-date-picker
            v-model="fromDate"
            class="report-field__date"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            :clearable="false"
            :disabled-date="laterThanEnd"
            aria-label="开始日期"
          />
        </label>
        <label class="report-field">
          <span>结束日期（含当天）</span>
          <el-date-picker
            v-model="toDate"
            class="report-field__date"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            :clearable="false"
            :disabled-date="earlierThanStart"
            aria-label="结束日期"
          />
        </label>
        <BaseButton type="submit" :disabled="loading">查询</BaseButton>
        <span class="report-range-hint">最长 92 天</span>
      </form>
      <p v-if="windowsError" class="ops-field__error" role="alert">{{ windowsError }}</p>
      <p v-if="rangeError" class="ops-field__error" role="alert">{{ rangeError }}</p>
    </section>

    <p v-if="loadError" class="ops-inline-note" role="alert">{{ loadError }}</p>

    <!--
      汇总四卡复用工作台的公共统计卡（.ops-stat-grid + .ops-stat-card）：
      只有标签与数值，没有图标——这四项没有专属图标语义，硬配一枚反而误导口径。
      刷新期间展示上一批数字，不置空，避免整块闪烁。
    -->
    <section class="ops-stat-grid report-summary" aria-label="汇总指标">
      <article class="ops-stat-card ops-panel--rise" style="--i: 1">
        <div class="ops-stat-card__head">
          <span class="ops-stat-card__label">销售额</span>
        </div>
        <strong class="ops-stat-card__value">
          <em class="report-unit">¥</em>{{ money(report?.grossAmount) }}
        </strong>
      </article>
      <article class="ops-stat-card ops-panel--rise" style="--i: 2">
        <div class="ops-stat-card__head">
          <span class="ops-stat-card__label">已支付订单</span>
        </div>
        <strong class="ops-stat-card__value">{{ report?.orderCount ?? 0 }}</strong>
      </article>
      <article class="ops-stat-card ops-panel--rise" style="--i: 3">
        <div class="ops-stat-card__head">
          <span class="ops-stat-card__label">客单价</span>
        </div>
        <strong class="ops-stat-card__value">
          <em class="report-unit">¥</em>{{ money(report?.averageOrderAmount) }}
        </strong>
      </article>
      <article class="ops-stat-card ops-panel--rise" style="--i: 4">
        <div class="ops-stat-card__head">
          <span class="ops-stat-card__label">菜品份数</span>
        </div>
        <strong class="ops-stat-card__value">{{ report?.paidQuantity ?? 0 }}</strong>
      </article>
    </section>

    <section
      class="ops-panel ops-list-panel ops-panel--rise"
      style="--i: 5"
      aria-label="分档口明细"
    >
      <div class="ops-list-toolbar">
        <span class="report-caption">
          {{ rangeCaption }}
        </span>
        <span class="ops-list-count">{{ report?.windows.length ?? 0 }} 个档口有成交</span>
      </div>

      <TableState
        :loading="loading"
        :error="''"
        :empty="(report?.windows.length ?? 0) === 0"
        empty-title="区间内没有成交"
        empty-description="可以扩大日期范围再查。"
        @retry="loadReport"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="分档口经营明细，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">档口</th>
                <th scope="col">订单数</th>
                <th scope="col">销售额</th>
                <th scope="col">菜品份数</th>
                <th scope="col">单均份数</th>
                <th scope="col">平均单价</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in report?.windows ?? []" :key="row.windowId">
                <th scope="row">
                  <span class="ops-table__primary">{{
                    row.windowName || `档口 #${row.windowId}`
                  }}</span>
                  <span class="ops-table__secondary">档口编号 {{ row.windowId }}</span>
                </th>
                <td>{{ row.orderCount }}</td>
                <td class="report-amount">¥ {{ money(row.grossAmount) }}</td>
                <td>{{ row.paidQuantity }}</td>
                <td>{{ ratio(row.paidQuantity, row.orderCount) }}</td>
                <td>¥ {{ money(divide(row.grossAmount, row.orderCount)) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchSalesReport, type SalesReport } from '../../api/order-admin.ts'
import { listWindows } from '../../api/catalog.ts'
import { listBrowseWindows } from '../../api/reviews.ts'
import { describeApiError } from '../../api/http.ts'
import { useAuthStore } from '../../stores/auth.ts'
import BaseButton from '../../components/BaseButton.vue'
import TableState from '../../components/TableState.vue'

/**
 * 经营报表页（档口负责人、餐厅经理、总经理）。
 *
 * 职责：选择档口与日期区间，展示服务端按当前管理范围聚合的销售额、订单数、客单价与份数。
 * 边界：档口选项来自服务端可见范围，查询仍由服务端复核；页面不根据明细重算总额。
 * 单均份数与平均单价仅对服务端已返回的聚合值做除法展示，保留两位小数。
 */
const auth = useAuthStore()
const isGeneralManager = computed(() => auth.profile?.roleCode === 'GENERAL_MANAGER')
/** 档口筛选选项；总经理用顾客侧启用档口列表，其余角色用管理端列表。 */
const windows = ref<{ windowId: number; windowName: string; status: number }[]>([])
const windowsLoading = ref(false)
const windowsError = ref('')
/** 0 表示不按单档口筛选（总经理为全部档口）。 */
const selectedWindowId = ref(0)
/** 没有可选档口时不显示下拉，避免店主看到空选择器。 */
const canFilterWindow = computed(() => isGeneralManager.value || windows.value.length > 0)

const today = new Date()
const fromDate = ref(dateInput(addDays(today, -6)))
const toDate = ref(dateInput(today))
const rangeError = ref('')
const report = ref<SalesReport | null>(null)
const loading = ref(false)
const loadError = ref('')

/**
 * 开始日期上限：不得晚于结束日期；结束日期未填时不做限制。
 * 面板按天渲染，逐个调用该判定。
 */
function laterThanEnd(date: Date): boolean {
  return !!toDate.value && dateInput(date) > toDate.value
}

/** 结束日期下限：不得早于开始日期。 */
function earlierThanStart(date: Date): boolean {
  return !!fromDate.value && dateInput(date) < fromDate.value
}

/** 当前区间说明，展示实际生效的完整时间边界。 */
const rangeCaption = computed(() => {
  if (!report.value) return '尚未读取报表'
  return `${formatDateTime(report.value.from)} 至 ${formatDateTime(report.value.to)}（不含结束）`
})

onMounted(() => {
  void bootstrap()
})

/** 先取档口再查报表，让默认视图带上店主可管理的第一个档口。 */
async function bootstrap(): Promise<void> {
  await loadWindows()
  await loadReport()
}

/** 读取可选档口；失败时保留「按全部授权范围汇总」的查询能力。 */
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
    } else {
      windows.value = (await listWindows()).map((window) => ({
        windowId: window.windowId,
        windowName: window.windowName,
        status: window.status,
      }))
      const firstWindow = windows.value[0]
      if (firstWindow && selectedWindowId.value === 0) {
        selectedWindowId.value = firstWindow.windowId
      }
    }
  } catch (error) {
    windows.value = []
    windowsError.value = describeApiError(error, '档口列表加载失败，报表按全部授权范围统计。', {
      forbidden: '当前账号没有读取档口列表的权限，报表按全部授权范围统计。',
    })
  } finally {
    windowsLoading.value = false
  }
}

/** 校验日期后重新查询；非法区间不发请求。 */
function applyRange(): void {
  if (!validateRange()) return
  void loadReport()
}

/** 日期必填、先后有序、跨度不超过 92 天。 */
function validateRange(): boolean {
  rangeError.value = ''
  if (!fromDate.value || !toDate.value) {
    rangeError.value = '请选择开始与结束日期。'
    return false
  }
  const from = new Date(fromDate.value + 'T00:00:00')
  const to = new Date(toDate.value + 'T00:00:00')
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    rangeError.value = '日期格式不正确。'
    return false
  }
  if (to < from) {
    rangeError.value = '结束日期不能早于开始日期。'
    return false
  }
  const spanDays = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1
  if (spanDays > 92) {
    rangeError.value = '单次查询不能超过 92 天，请缩短时间范围。'
    return false
  }
  return true
}

/** 读取报表；to 使用结束日期次日零点，保证结束当天完整包含。 */
async function loadReport(): Promise<void> {
  if (!validateRange()) return
  loading.value = true
  loadError.value = ''
  try {
    report.value = await fetchSalesReport({
      from: `${fromDate.value}T00:00:00`,
      to: `${dateInput(addDays(new Date(toDate.value + 'T00:00:00'), 1))}T00:00:00`,
      windowId: selectedWindowId.value > 0 ? selectedWindowId.value : undefined,
    })
  } catch (error) {
    loadError.value = describeApiError(error, '经营报表加载失败，请稍后重试。', {
      forbidden: '当前账号没有查看经营报表的权限。',
    })
  } finally {
    loading.value = false
  }
}

/** 日期加天数，使用本地时间避免时区偏移。 */
function addDays(date: Date, days: number): Date {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

/** 输出 yyyy-MM-dd，作为日期输入与接口参数。 */
function dateInput(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 金额展示，保留两位小数；数值来自后端聚合。 */
function money(value: number | null | undefined): string {
  if (value === null || value === undefined) return '0.00'
  return Number(value).toFixed(2)
}

/** 安全除法；分母为零时返回 0。 */
function divide(value: number, divisor: number): number {
  if (!divisor) return 0
  return Number(value) / divisor
}

/** 份数比值展示，保留两位小数。 */
function ratio(value: number, divisor: number): string {
  return divide(value, divisor).toFixed(2)
}

/** 展示到分钟。 */
function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style scoped>
/*
 * 报表页：时间筛选与汇总卡分离，汇总卡强调数字、弱化口径说明；
 * 明细表只展示服务端返回值，除零与格式化在前端兜底。
 *
 * 视觉上整页只引用令牌：筛选卡与明细面板走公共 .ops-panel 的磨砂白，
 * 汇总卡走公共 .ops-stat-card，页面自带样式只处理间距与「¥」单位字号，
 * 不定义新的颜色、圆角与阴影。
 */
.report-filters {
  margin-bottom: 16px;
  padding: 14px 16px 16px;
}

.report-filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}

/* 字段标签只是字段名，和值分两行排；标签用弱色，值才是可操作区。 */
.report-field {
  display: grid;
  gap: 6px;
  color: var(--ops-muted);
  font-size: 12px;
}

/* 日期触发器定宽：组件库默认撑满，放在横向筛选条里会把查询按钮挤远。 */
.report-field .report-field__date {
  width: 158px;
}

/* 档口下拉定宽，容纳「名称 +（已停用）」；窄屏由表单自身换行接管。 */
.report-field .report-field__window {
  width: 200px;
}

.report-field .report-field__window :deep(.el-select__wrapper) {
  min-height: 32px;
}

.report-range-hint {
  align-self: center;
  color: var(--ops-muted);
  font-size: 12px;
}

/* 汇总卡之间留 14px，与工作台的四卡间距一致；下方与明细面板分开 16px。 */
.report-summary {
  margin-bottom: 16px;
}

/* 「¥」比数值小一档且取弱色，四张卡的数字才不会被货币符号撑歪。 */
.report-unit {
  margin-right: 3px;
  color: var(--ops-muted);
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
}

/* 销售额列是主指标，用等宽数字加粗；其余列保持表格默认字重。 */
.report-amount {
  color: var(--ops-ink);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.report-caption {
  color: var(--ops-muted);
  font-size: 12px;
}
</style>
