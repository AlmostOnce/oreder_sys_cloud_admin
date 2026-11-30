<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">账号治理</p>
        <h1 id="page-title">系统日志</h1>
        <p class="ops-page-lead">
          全平台管理操作的审计流水：谁、在什么时候、对什么对象做了什么，结果如何。记录由各业务服务在服务端写入，管理端只负责查看。
        </p>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
        刷新
      </BaseButton>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="审计流水筛选">
      <form class="audit-toolbar" @submit.prevent="applyFilters">
        <label class="audit-filter">
          <span>起始时间</span>
          <input v-model="filters.from" type="datetime-local" class="ops-input" />
        </label>
        <label class="audit-filter">
          <span>结束时间</span>
          <input v-model="filters.to" type="datetime-local" class="ops-input" />
        </label>
        <label class="audit-filter">
          <span>结果</span>
          <select v-model="filters.outcome" class="ops-input">
            <option value="">全部结果</option>
            <option value="SUCCESS">成功</option>
            <option value="FAILURE">失败</option>
          </select>
        </label>
        <label class="audit-filter audit-filter--grow">
          <span>关键词</span>
          <input
            v-model="filters.keyword"
            type="search"
            class="ops-input"
            placeholder="动作码、服务名、目标标识、角色"
            autocomplete="off"
          />
        </label>
        <BaseButton type="submit" :disabled="loading">查询</BaseButton>
      </form>
      <p class="audit-hint">
        结束时间为开区间：留空表示不限。审计表只追加，服务端没有修改与删除接口，数据库账号也没有对应权限。
      </p>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="审计流水列表">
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
                    <span class="ops-table__primary">{{ actorLabel(entry) }}</span>
                    <span class="ops-table__secondary">{{ roleLabel(entry.actorRole) }}</span>
                  </td>
                  <td><code class="audit-code">{{ entry.action }}</code></td>
                  <td>
                    <span class="ops-table__primary">{{ entry.targetType }}</span>
                    <span class="ops-table__secondary">{{ entry.targetId ?? '—' }}</span>
                  </td>
                  <td>
                    <span
                      class="audit-badge"
                      :class="entry.outcome === 'FAILURE' ? 'audit-badge--fail' : 'audit-badge--ok'"
                    >
                      {{ entry.outcome === 'FAILURE' ? '失败' : '成功' }}
                    </span>
                    <span v-if="entry.errorCode" class="ops-table__secondary">{{ entry.errorCode }}</span>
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
import { listAuditLogs, type AuditLogEntry } from '../../api/audit.ts'
import { describeApiError } from '../../api/http.ts'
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
const loading = ref(false)
const loadError = ref('')
const total = ref(0)
const page = ref(1)
const expanded = ref<number | null>(null)

/** 每页条数；后端允许 1–200，20 条与其余列表页保持一致。 */
const PAGE_SIZE = 20

/** 已提交的筛选条件；输入框改动不会立即触发请求，需点「查询」。 */
const filters = reactive({
  from: '',
  to: '',
  outcome: '',
  keyword: '',
})

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

onMounted(() => {
  void reload()
})

/** 读取当前页。展开行在刷新后收起，避免指向已不在列表中的记录。 */
async function reload(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const result = await listAuditLogs({
      from: filters.from,
      to: filters.to,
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
.audit-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
  padding: 20px;
}

.audit-filter {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--ops-ink-secondary);
}

.audit-filter--grow {
  flex: 1 1 220px;
}

.audit-filter .ops-input {
  min-width: 160px;
}

.audit-hint {
  margin: 0;
  padding: 0 20px 18px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ops-muted);
}

.audit-code {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--ops-ink);
}

.audit-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
}

.audit-badge--ok {
  color: var(--ops-success);
  background: var(--ops-success-soft);
}

.audit-badge--fail {
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
}

.audit-detail-row > td {
  padding: 0 16px 16px;
  background: var(--ops-surface);
}

.audit-detail {
  display: grid;
  gap: 14px;
  padding: 16px;
  background: var(--ops-surface-sunken);
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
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
  font-size: 13px;
  color: var(--ops-ink-secondary);
}

.audit-detail pre {
  max-height: 240px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.5;
  color: var(--ops-ink);
  background: var(--ops-surface);
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-control);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.audit-pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px;
  font-size: 13px;
  color: var(--ops-muted);
  border-top: 1px solid var(--ops-border-soft);
}

.audit-pager__actions {
  display: flex;
  gap: 8px;
}
</style>
