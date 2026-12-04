<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">系统日志</h1>
      </div>
      <div class="audit-heading-actions">
        <BaseButton
          variant="neutral"
          :loading="exporting"
          :disabled="exporting || loading"
          @click="exportCsv"
        >
          导出
        </BaseButton>
        <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
          刷新
        </BaseButton>
      </div>
    </section>

    <p v-if="retentionDays > 0" class="ops-inline-note">
      审计记录保留 {{ retentionDays }} 天，超期记录不参与查询与导出；变更快照在页面与导出中均已脱敏。
    </p>

    <!--
      时间窗口快捷筛选：进入页面先看最近 24 小时，排查时不用手填时间。
      点击任一窗口立即查询；手动改筛选后取消选中态，避免按钮状态与实际条件不一致。
    -->
    <div class="audit-quick" aria-label="时间窗口快捷筛选">
      <button
        v-for="range in QUICK_RANGES"
        :key="range.key"
        class="audit-quick__item"
        :class="{ 'is-active': activeRange === range.key }"
        :aria-pressed="activeRange === range.key"
        type="button"
        @click="applyQuickRange(range.key)"
      >
        {{ range.label }}
      </button>
    </div>

    <!--
      筛选与列表合并在同一块面板里：查询条件紧贴被它影响的数据，
      表头吸顶时工具栏也留在同一张卡内，滚动不会与结果脱节。
      关键词走公共 .ops-search（放大镜与占位提示与其它列表页一致），
      时间与结果保留原生控件；查询只在提交时触发，输入过程不发请求。
    -->
    <section class="ops-panel ops-list-panel" aria-label="审计流水">
      <form
        class="ops-list-toolbar audit-toolbar"
        role="search"
        aria-label="审计流水筛选"
        @submit.prevent="applyFilters"
      >
        <label class="ops-search">
          <span class="ops-visually-hidden">按动作码、服务名、目标标识、角色检索</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="filters.keyword"
            type="search"
            placeholder="动作码、服务名、目标标识、角色"
            autocomplete="off"
            @input="markManualFilter"
          />
        </label>
        <div class="audit-toolbar__filters">
          <label class="audit-filter">
            <span>起始时间</span>
            <!--
              时间范围改用组件库日期面板：value 仍输出 YYYY-MM-DDTHH:mm，
              与快捷范围 toLocalInput 的格式一致，筛选请求无需改动。
            -->
            <el-date-picker
              v-model="filters.from"
              class="audit-filter__control"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              placeholder="起始时间"
              aria-label="起始时间"
              @change="markManualFilter"
            />
          </label>
          <label class="audit-filter">
            <span>结束时间</span>
            <el-date-picker
              v-model="filters.to"
              class="audit-filter__control"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              placeholder="结束时间"
              aria-label="结束时间"
              @change="markManualFilter"
            />
          </label>
          <label class="audit-filter">
            <span>操作者用户 ID</span>
            <!--
              操作者筛选是精确匹配，与关键词的模糊检索互补：
              追「谁把总经理降成顾客了」时先从列表点操作者带入，也可手填 ID。
              只接受数字，避免把用户号或邮箱误填进精确条件后静默查空。
            -->
            <input
              v-model="filters.actorUserId"
              class="audit-filter__control ops-input"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="全部操作者"
              aria-label="操作者用户 ID"
              @input="onActorInput"
            />
          </label>
          <label class="audit-filter">
            <span>结果</span>
            <el-select
              v-model="filters.outcome"
              class="audit-filter__control"
              placeholder="全部结果"
              aria-label="结果"
              @change="markManualFilter"
            >
              <el-option value="" label="全部结果" />
              <el-option value="SUCCESS" label="成功" />
              <el-option value="FAILURE" label="失败" />
            </el-select>
          </label>
          <BaseButton type="submit" :disabled="loading">查询</BaseButton>
        </div>
      </form>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="records.length === 0"
        empty-title="没有匹配的审计记录"
        empty-description="可以放宽时间范围或清空关键词后重新查询。"
        @retry="reload"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="审计流水列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">发生时间</th>
                <th scope="col">操作者</th>
                <th scope="col">动作</th>
                <th scope="col">目标</th>
                <th scope="col">结果</th>
                <th scope="col">来源</th>
                <th scope="col" class="ops-table__actions-heading">详情</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="entry in records" :key="entry.auditId">
                <tr>
                  <th scope="row">
                    <span class="ops-table__primary">{{ formatTime(entry.occurredAt) }}</span>
                    <span class="ops-table__secondary">{{ entry.serviceName }}</span>
                  </th>
                  <td>
                    <!--
                      操作者可直接点成筛选条件：排障时看到可疑操作，第一步就是
                      把这个人当时间窗内的全部动作拉出来，不该让用户自己抄 ID。
                    -->
                    <button
                      v-if="entry.actorUserId !== null"
                      type="button"
                      class="audit-actor"
                      :title="`只看用户 #${entry.actorUserId} 的操作`"
                      @click="filterByActor(entry.actorUserId)"
                    >
                      <span class="ops-table__primary">{{ actorLabel(entry) }}</span>
                    </button>
                    <span v-else class="ops-table__primary">{{ actorLabel(entry) }}</span>
                    <span class="ops-table__secondary">{{ roleLabel(entry.actorRole) }}</span>
                  </td>
                  <td>
                    <code class="audit-code">{{ entry.action }}</code>
                  </td>
                  <td>
                    <span class="ops-table__primary">{{ entry.targetType }}</span>
                    <span class="ops-table__secondary">{{ entry.targetId ?? '—' }}</span>
                  </td>
                  <td>
                    <span
                      class="ops-status"
                      :class="
                        entry.outcome === 'FAILURE' ? 'audit-status--fail' : 'ops-status--active'
                      "
                    >
                      <i aria-hidden="true"></i>{{ entry.outcome === 'FAILURE' ? '失败' : '成功' }}
                    </span>
                    <span v-if="entry.errorCode" class="ops-table__secondary">{{
                      entry.errorCode
                    }}</span>
                  </td>
                  <td>
                    <span class="ops-table__primary">{{ entry.clientIp ?? '—' }}</span>
                    <span class="ops-table__secondary">{{ entry.requestId ?? '无请求标识' }}</span>
                  </td>
                  <td>
                    <BaseButton variant="quiet" @click="toggle(entry.auditId)">
                      {{ expanded === entry.auditId ? '收起' : '查看' }}
                    </BaseButton>
                  </td>
                </tr>
                <tr v-if="expanded === entry.auditId" class="audit-detail-row">
                  <td colspan="7">
                    <div class="audit-detail">
                      <dl class="audit-detail__grid">
                        <div>
                          <dt>事件标识</dt>
                          <dd>{{ entry.eventId }}</dd>
                        </div>
                        <div>
                          <dt>请求标识</dt>
                          <dd>{{ entry.requestId ?? '—' }}</dd>
                        </div>
                        <div>
                          <dt>操作者用户 ID</dt>
                          <dd>{{ entry.actorUserId ?? '—' }}</dd>
                        </div>
                        <div>
                          <dt>客户端</dt>
                          <dd>{{ entry.userAgent ?? '—' }}</dd>
                        </div>
                        <div>
                          <dt>失败错误码</dt>
                          <dd>{{ entry.errorCode ?? '—' }}</dd>
                        </div>
                      </dl>
                      <div class="audit-detail__snapshots">
                        <div>
                          <p class="audit-detail__title">变更前</p>
                          <pre>{{ formatJson(entry.beforeState) }}</pre>
                        </div>
                        <div>
                          <p class="audit-detail__title">变更后</p>
                          <pre>{{ formatJson(entry.afterState) }}</pre>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </TableState>

      <div class="audit-pager">
        <span>共 {{ total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
        <div class="audit-pager__actions">
          <BaseButton variant="quiet" :disabled="page <= 1 || loading" @click="goTo(page - 1)">
            上一页
          </BaseButton>
          <BaseButton
            variant="quiet"
            :disabled="page >= totalPages || loading"
            @click="goTo(page + 1)"
          >
            下一页
          </BaseButton>
        </div>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  exportAuditLogs,
  fetchAuditRetentionDays,
  listAuditLogs,
  type AuditLogEntry,
} from '../../api/audit.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import TableState from '../../components/TableState.vue'

/**
 * 系统日志页（系统管理员）。
 *
 * 职责：按时间、结果与关键词检索审计流水，展开单条查看变更前后快照。
 * 边界：本页只读，不提供任何修改或删除入口；也不在这里做前端埋点，
 * 因为绕过页面的 curl 调用同样要能被记下来，记录只能在服务端发生。
 * 数据范围：审计含全平台账号变更与资金操作，后端仅对 SYSTEM_ADMIN 开放，
 * 总经理即使有业务范围也看不到。
 */
const records = ref<AuditLogEntry[]>([])
/** 服务端下发的保留期；0 表示尚未读到，此时不展示口径提示。 */
const retentionDays = ref(0)
const loading = ref(false)
const loadError = ref('')
const total = ref(0)
const page = ref(1)
const expanded = ref<number | null>(null)

/** 导出中状态；导出期间禁用按钮，避免重复点击生成多份文件。 */
const exporting = ref(false)

/** 每页条数；后端允许 1–200，20 条与其余列表页保持一致。 */
const PAGE_SIZE = 20

/** 已提交的筛选条件；输入框改动不会立即触发请求，需点「查询」。 */
const filters = reactive({
  from: '',
  to: '',
  /** 操作者用户 ID，精确匹配；空串表示不限操作者。 */
  actorUserId: '',
  outcome: '',
  keyword: '',
})

/** 时间窗口快捷筛选标识；all 表示不限制时间。 */
type AuditQuickRange = 'hour' | 'day' | 'today' | 'week' | 'all'

const activeRange = ref<AuditQuickRange | ''>('day')

const QUICK_RANGES: ReadonlyArray<{ key: AuditQuickRange; label: string }> = [
  { key: 'hour', label: '近 1 小时' },
  { key: 'day', label: '近 24 小时' },
  { key: 'today', label: '今天' },
  { key: 'week', label: '近 7 天' },
  { key: 'all', label: '全部时间' },
]

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

onMounted(() => {
  void applyQuickRange('day')
  void fetchAuditRetentionDays()
    .then((days) => {
      retentionDays.value = days
    })
    .catch(() => {
      // 保留期只是说明信息，读取失败不影响日志查询。
    })
})

/** 把 Date 转成与时间控件 value-format 一致的本地时间字符串。 */
function toLocalInput(value: Date): string {
  const pad = (input: number): string => String(input).padStart(2, '0')
  return (
    `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}` +
    `T${pad(value.getHours())}:${pad(value.getMinutes())}`
  )
}

/**
 * 应用时间窗口快捷筛选。
 *
 * 这类入口比手填时间更贴合排障路径：选完立即回到第一页查询；
 * 「全部时间」不携带时间条件，避免把空值误传成边界。
 */
async function applyQuickRange(range: AuditQuickRange): Promise<void> {
  const now = new Date()
  if (range === 'hour') {
    filters.from = toLocalInput(new Date(now.getTime() - 60 * 60 * 1000))
    filters.to = toLocalInput(now)
  } else if (range === 'day') {
    filters.from = toLocalInput(new Date(now.getTime() - 24 * 60 * 60 * 1000))
    filters.to = toLocalInput(now)
  } else if (range === 'today') {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    filters.from = toLocalInput(start)
    filters.to = toLocalInput(now)
  } else if (range === 'week') {
    filters.from = toLocalInput(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000))
    filters.to = toLocalInput(now)
  } else {
    filters.from = ''
    filters.to = ''
  }
  activeRange.value = range
  page.value = 1
  void reload()
}

/** 手动修改筛选后取消快捷窗口选中态，保证按钮状态与当前条件一致。 */
function markManualFilter(): void {
  activeRange.value = ''
}

/**
 * 操作者输入只保留数字。
 *
 * 审计的 actorUserId 是内部用户编号，不是用户号或邮箱；允许字母会让精确条件
 * 悄悄查空。这里同时改写输入框与筛选状态，粘贴带空格的 ID 也能落到正确值。
 */
function onActorInput(event: Event): void {
  const input = event.target as HTMLInputElement
  const digits = input.value.replace(/\D/g, '')
  if (digits !== input.value) input.value = digits
  filters.actorUserId = digits
  markManualFilter()
}

/**
 * 读取操作者筛选值。
 *
 * 正常路径已被 onActorInput 清洗；这里再校验一次，避免程序化写入把 0 或超长数字
 * 当成有效条件发给服务端。空串表示不限制操作者。
 */
function actorFilterValue(): number | undefined {
  const raw = filters.actorUserId.trim()
  if (!raw) return undefined
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : undefined
}

/** 点击行内操作者，直接按该用户重查第一页；时间窗口条件保持不变。 */
function filterByActor(actorUserId: number): void {
  filters.actorUserId = String(actorUserId)
  page.value = 1
  void reload()
}

/** 读取当前页。展开行在刷新后收起，避免指向已不在列表中的记录。 */
async function reload(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const result = await listAuditLogs({
      from: filters.from,
      to: filters.to,
      actorUserId: actorFilterValue(),
      outcome: filters.outcome,
      keyword: filters.keyword,
      page: page.value,
      size: PAGE_SIZE,
    })
    records.value = result.records
    total.value = result.total
    expanded.value = null
  } catch (error) {
    loadError.value = describeApiError(error, '系统日志加载失败，请稍后重试。', {
      forbidden: '当前账号没有查看系统日志的权限。',
    })
  } finally {
    loading.value = false
  }
}

/** 筛选条件变化后回到第一页，避免停在越界页码上。 */
function applyFilters(): void {
  page.value = 1
  void reload()
}

/**
 * 按当前筛选条件导出 CSV。
 *
 * 与查询使用同一套条件；服务端上限 5000 条，超出会返回 409，这里直接展示后端文案，
 * 由用户缩小时间范围，而不是前端自己截断。
 */
async function exportCsv(): Promise<void> {
  exporting.value = true
  try {
    const { blob, filename } = await exportAuditLogs({
      from: filters.from,
      to: filters.to,
      actorUserId: actorFilterValue(),
      outcome: filters.outcome,
      keyword: filters.keyword,
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename ?? 'audit-logs.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    // 立即回收会让部分浏览器取消尚未开始的下载，延后一秒释放。
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    notify('导出已开始下载')
  } catch (error) {
    notify(describeApiError(error, '导出失败，请稍后重试。'), 'error')
  } finally {
    exporting.value = false
  }
}

/** 翻页。 */
function goTo(target: number): void {
  if (target < 1 || target > totalPages.value) return
  page.value = target
  void reload()
}

/** 展开或收起单条详情。 */
function toggle(auditId: number): void {
  expanded.value = expanded.value === auditId ? null : auditId
}

/** 后端返回的是不含时区的服务端本地时间，按浏览器本地时区展示即可。 */
function formatTime(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', { hour12: false })
}

/** 操作者展示：有用户 ID 显示 ID，匿名场景说明来源已丢失。 */
function actorLabel(entry: AuditLogEntry): string {
  return entry.actorUserId === null ? '匿名 / 未解析' : `用户 #${entry.actorUserId}`
}

/** 角色编码转中文；未知角色原样展示，不猜测。 */
function roleLabel(roleCode: string): string {
  const labels: Record<string, string> = {
    ANONYMOUS: '匿名',
    CUSTOMER: '顾客',
    STALL_MANAGER: '档口负责人',
    RESTAURANT_MANAGER: '餐厅经理',
    GENERAL_MANAGER: '总经理',
    SYSTEM_ADMIN: '系统管理员',
  }
  return labels[roleCode] ?? roleCode
}

/** 快照美化；解析失败时原样展示，不吞掉可能是脏数据的内容。 */
function formatJson(value: string | null): string {
  if (!value) return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}
</script>

<style scoped>
/*
 * 审计页样式：只补本页特有的部分——带标签的筛选行、动作码小片、展开后的快照区与分页脚。
 * 面板、工具栏、搜索框、表格、状态胶囊与按钮全部复用公共类；
 * 这里出现的颜色、圆角、阴影与时长一律引用 --ops-* 令牌，不声明新的色值。
 */

/* 标题栏右侧按钮组：导出与刷新并排，间距走 8px 控件级节奏。 */
.audit-heading-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 时间快捷筛选：小片式按钮，激活态用主题底色，不做额外边框层级。 */
.audit-quick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 12px 16px 0;
}

.audit-quick__item {
  min-height: 30px;
  padding: 0 11px;
  border: 1px solid transparent;
  border-radius: 999px;
  color: var(--ops-muted);
  background: var(--ops-surface-sunken);
  cursor: pointer;
  font-size: 12px;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease);
}

.audit-quick__item:hover {
  color: var(--ops-ink);
  border-color: var(--ops-border);
}

.audit-quick__item.is-active {
  color: var(--ops-primary);
  border-color: var(--ops-primary);
  background: var(--ops-primary-soft);
  font-weight: 500;
}

/* 工具栏：一行放不下时换行，搜索框优先占满剩余宽度并保持 200px 下限。 */
.audit-toolbar {
  flex-wrap: wrap;
  /* 底边对齐：搜索框 38px 与右侧输入框的底边落在同一条线上。 */
  align-items: flex-end;
  gap: 10px 12px;
}

.audit-toolbar__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px 10px;
}

/* 时间与结果是窄控件，标签压在控件上方；底边与搜索框的 38px 对齐由 flex-end 完成。 */
.audit-filter {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--ops-muted);
  font-size: 12px;
}

/* 时间与结果控件定宽：组件库默认撑满，在横向筛选条里会被拉长；高度统一 38px。 */
.audit-filter .audit-filter__control {
  width: 190px;
}

.audit-filter .audit-filter__control :deep(.el-input__wrapper),
.audit-filter .audit-filter__control :deep(.el-select__wrapper) {
  min-height: 38px;
}

/*
 * 操作者按钮：外观与普通单元格文字一致，只在悬停与聚焦时转主色提示可点。
 * 不画下划线、不做成蓝色链接——这一列的主信息是「谁」，筛选是附带动作；
 * 焦点环由全局 :focus-visible 统一提供。
 */
.audit-actor {
  padding: 0;
  border: 0;
  color: inherit;
  background: none;
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.audit-actor:hover .ops-table__primary,
.audit-actor:focus-visible .ops-table__primary {
  color: var(--ops-primary);
}

/* 动作码是「值」不是正文：等宽字体 + 蜂蜜金软底小片，扫读时整列能对齐。 */
.audit-code {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  background: var(--ops-honey-soft);
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
  font-family: var(--font-mono);
  font-size: 12px;
}

/*
 * 失败态：公共样式只有 active / inactive / open / closed 四种 .ops-status 变体，
 * 没有危险色版本（公共样式缺口，仅在此按同一套胶囊规格用危险色令牌补齐）。
 * 成功态直接复用 .ops-status--active，不再单独定义。
 */
.audit-status--fail {
  border-color: var(--ops-danger-line);
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
}

/* 展开行整格压深半度，作为「这一段属于上一行」的分区信号。 */
.audit-detail-row > td {
  padding: 0 16px 16px;
  background: var(--ops-surface-sunken);
}

/* 快照区是下沉玻璃块：12px 圆角，不再叠阴影，层级靠底色深浅区分。 */
.audit-detail {
  display: grid;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass);
}

.audit-detail__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px 24px;
  margin: 0;
  font-size: 13px;
}

.audit-detail__grid dt {
  margin: 0 0 2px;
  color: var(--ops-muted);
}

.audit-detail__grid dd {
  margin: 0;
  color: var(--ops-ink);
  overflow-wrap: anywhere;
}

.audit-detail__snapshots {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
}

.audit-detail__title {
  margin: 0 0 6px;
  color: var(--ops-ink-secondary);
  font-size: 12px;
  font-weight: 500;
}

/* 快照正文是结构化数据，保持等宽；白底小卡让 JSON 缩进仍然读得清。 */
.audit-detail pre {
  max-height: 240px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  background: var(--ops-surface);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 分页脚与工具栏同一条边距：卡片上下两条区段线对齐，表格不会看起来歪一格。 */
.audit-pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-top: 1px solid var(--ops-border-soft);
  color: var(--ops-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.audit-pager__actions {
  display: flex;
  gap: 6px;
}

/*
 * 窄屏：公共 .ops-list-toolbar 会改成纵向排列并拉伸子项，
 * 这里把对齐方式交回 stretch，否则筛选组会右对齐、留出一条空白。
 */
@media (max-width: 760px) {
  .audit-toolbar {
    align-items: stretch;
  }

  .audit-filter .audit-filter__control {
    width: 100%;
  }
}
</style>
