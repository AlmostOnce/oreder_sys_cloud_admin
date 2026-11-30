<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">经营概览</p>
        <h1 id="page-title">经营报表</h1>
        <p class="ops-page-lead">
          按当前账号的管理范围汇总已支付订单的销售额、订单数、客单价与菜品份数。金额与指标全部由统计服务计算，页面只做展示和时间筛选。
        </p>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="loadReport">
        刷新报表
      </BaseButton>
    </section>

    <section class="ops-panel report-filters" aria-label="报表时间筛选">
      <form class="report-filter-form" @submit.prevent="applyRange">
        <label class="report-field">
          <span>开始日期</span>
          <input v-model="fromDate" type="date" class="ops-input" :max="toDate" />
        </label>
        <label class="report-field">
          <span>结束日期（含当天）</span>
          <input v-model="toDate" type="date" class="ops-input" :min="fromDate" />
        </label>
        <BaseButton type="submit" :disabled="loading">查询</BaseButton>
        <span class="report-range-hint">单次最多查询 92 天；默认最近 7 天。</span>
      </form>
      <p v-if="rangeError" class="ops-field__error" role="alert">{{ rangeError }}</p>
    </section>

    <p v-if="loadError" class="ops-inline-note" role="alert">{{ loadError }}</p>

    <section class="report-summary" aria-label="汇总指标">
      <article class="report-card">
        <span class="report-card__label">销售额</span>
        <strong class="report-card__value">¥ {{ money(report?.grossAmount) }}</strong>
        <span class="report-card__hint">应付金额合计，退款不冲减</span>
      </article>
      <article class="report-card">
        <span class="report-card__label">已支付订单</span>
        <strong class="report-card__value">{{ report?.orderCount ?? 0 }}</strong>
        <span class="report-card__hint">按首次支付时间落入区间统计</span>
      </article>
      <article class="report-card">
        <span class="report-card__label">客单价</span>
        <strong class="report-card__value">¥ {{ money(report?.averageOrderAmount) }}</strong>
        <span class="report-card__hint">销售额 ÷ 订单数，服务端计算</span>
      </article>
      <article class="report-card">
        <span class="report-card__label">菜品份数</span>
        <strong class="report-card__value">{{ report?.paidQuantity ?? 0 }}</strong>
        <span class="report-card__hint">原始购买份数，退款不冲减</span>
      </article>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="分档口明细">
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
        empty-description="可以扩大日期范围或确认学生支付后订单是否已进入统计服务。"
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

    <p class="report-footnote">
      统计口径：以订单首次支付时间落入所选区间为准，按应付金额与原始购买份数计算，退款不冲减历史数据；
      已完成、待取货、制作中与已支付的订单均计入。档口名称暂时不可用时显示编号，不影响金额数据。
    </p>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchSalesReport, type SalesReport } from '../../api/order-admin.ts'
import { describeApiError } from '../../api/http.ts'
import BaseButton from '../../components/BaseButton.vue'
import TableState from '../../components/TableState.vue'

/**
 * 经营报表页（档口负责人、餐厅经理、总经理）。
 *
 * 职责：选择日期区间，展示服务端按当前管理范围聚合的销售额、订单数、客单价与份数。
 * 边界：页面不传档口范围，也不根据明细重算总额；范围完全由服务端从操作者快照解析。
 * 单均份数与平均单价仅对服务端已返回的聚合值做除法展示，保留两位小数。
 */
const today = new Date()
const fromDate = ref(dateInput(addDays(today, -6)))
const toDate = ref(dateInput(today))
const rangeError = ref('')
const report = ref<SalesReport | null>(null)
const loading = ref(false)
const loadError = ref('')

/** 当前区间说明，展示实际生效的完整时间边界。 */
const rangeCaption = computed(() => {
  if (!report.value) return '尚未读取报表'
  return `${formatDateTime(report.value.from)} 至 ${formatDateTime(report.value.to)}（不含结束）`
})

onMounted(() => {
  void loadReport()
})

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
 * 报表页：时间筛选与指标卡分离，指标卡强调数字、弱化口径说明；
 * 明细表只展示服务端返回值，除零与格式化在前端兜底。
 */
.report-filters {
  margin-bottom: 16px;
  padding: 16px 20px;
}

.report-filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}

.report-field {
  display: grid;
  gap: 6px;
  color: var(--ops-muted);
  font-size: 12px;
}

.report-field .ops-input {
  min-width: 150px;
}

.report-range-hint {
  align-self: center;
  color: var(--ops-muted);
  font-size: 12px;
}

.report-summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.report-card {
  display: grid;
  gap: 6px;
  padding: 16px 18px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface);
}

.report-card__label {
  color: var(--ops-muted);
  font-size: 12px;
}

.report-card__value {
  color: var(--ops-ink);
  font-size: 24px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.report-card__hint {
  color: var(--ops-muted);
  font-size: 11px;
  line-height: 1.5;
}

.report-amount {
  color: var(--ops-ink);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.report-caption {
  color: var(--ops-muted);
  font-size: 12px;
}

.report-footnote {
  max-width: 820px;
  margin: 14px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.7;
}

@media (max-width: 900px) {
  .report-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 520px) {
  .report-summary {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
