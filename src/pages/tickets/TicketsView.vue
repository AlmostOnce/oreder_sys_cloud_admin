<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">学生反馈</p>
        <h1 id="page-title">售后工单</h1>
        <p class="ops-page-lead">{{ scopeLead }}</p>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
        刷新队列
      </BaseButton>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="工单队列">
      <div class="ops-list-toolbar ticket-toolbar">
        <label class="ops-search">
          <span class="ops-visually-hidden">筛选已加载工单</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="searchText"
            type="search"
            placeholder="按工单号、描述、窗口或学生编号筛选"
            autocomplete="off"
          />
          <button
            v-if="searchText"
            type="button"
            class="ops-search__clear"
            @click="searchText = ''"
          >
            清除
          </button>
        </label>
        <div class="ticket-toolbar__right">
          <label class="ticket-status-filter">
            <span>类型</span>
            <select
              v-model="typeSelection"
              class="ops-input"
              :disabled="isSystemAdmin"
              :title="isSystemAdmin ? '系统管理员只能查看软件问题工单' : ''"
              @change="reload"
            >
              <option v-if="!isSystemAdmin" value="">全部类型</option>
              <option value="SOFTWARE">软件问题</option>
              <option v-if="!isSystemAdmin" value="DINING">用餐问题</option>
            </select>
          </label>
          <label class="ticket-status-filter">
            <span>状态</span>
            <select v-model="statusFilter" class="ops-input" @change="reload">
              <option v-for="option in statusOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </label>
          <span class="ops-list-count">已加载 {{ tickets.length }} 条</span>
        </div>
      </div>

      <p class="ticket-search-note">关键词只筛选已加载的工单；切换状态或类型会重新从第一页读取。</p>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="tickets.length === 0"
        :empty-title="emptyTitle"
        :empty-description="emptyDescription"
        @retry="reload"
      >
        <div v-if="filteredTickets.length === 0" class="ops-table-state" role="status">
          <span class="ops-state-rule" aria-hidden="true"></span>
          <h2>没有匹配的工单</h2>
          <p>关键词只筛选当前已加载的数据，可以清除后继续翻页。</p>
          <BaseButton variant="neutral" @click="searchText = ''">清除筛选</BaseButton>
        </div>
        <div v-else class="ops-table-scroll" tabindex="0" aria-label="工单列表，可横向滚动">
          <table class="ops-table ticket-table">
            <thead>
              <tr>
                <th scope="col">工单</th>
                <th scope="col">类型</th>
                <th scope="col">反馈内容</th>
                <th scope="col">关联对象</th>
                <th scope="col">提交人</th>
                <th scope="col">状态</th>
                <th scope="col">最近更新</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ticket in filteredTickets" :key="ticket.ticketId">
                <th scope="row">
                  <span class="ops-table__primary">{{ ticket.displayNo }}</span>
                  <span class="ops-table__secondary">{{ formatTime(ticket.createdAt) }} 提交</span>
                </th>
                <td>
                  <span class="ops-table__primary">{{ ticket.typeLabel }}</span>
                  <span class="ops-table__secondary">{{ ticket.categoryLabel }}</span>
                </td>
                <td class="ticket-description">{{ ticket.description || '—' }}</td>
                <td>
                  <span class="ops-table__primary">{{ ticket.windowName || '不涉及档口' }}</span>
                  <span class="ops-table__secondary">
                    {{
                      ticket.orderNo ? `订单 ${ticket.orderNo}` : ticket.deviceInfo || '无关联订单'
                    }}
                  </span>
                </td>
                <td>#{{ ticket.customerId }}</td>
                <td>
                  <span class="ops-status" :class="statusClass(ticket.status)">
                    <i aria-hidden="true"></i>{{ ticket.statusLabel }}
                  </span>
                </td>
                <td>{{ formatTime(ticket.updatedAt) }}</td>
                <td class="ops-table__actions">
                  <BaseButton variant="quiet" @click="openDetail(ticket)">查看</BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="hasMore" class="ticket-more">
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

    <dialog ref="detailDialog" class="ops-dialog ticket-detail" @cancel="onDetailCancel">
      <div class="ops-dialog__form">
        <div class="ops-dialog__header">
          <span class="ops-dialog__eyebrow">工单详情</span>
          <h2>{{ detail ? `${detail.displayNo} · ${detail.typeLabel}` : '正在读取工单' }}</h2>
          <p v-if="detail">
            {{ detail.categoryLabel }} · 提交于 {{ formatTime(detail.createdAt) }}
          </p>
          <p v-else>正在读取学生反馈与处理记录。</p>
        </div>

        <p v-if="detailLoading" class="ticket-state" role="status">正在读取工单…</p>
        <div v-else-if="detailError" class="ticket-state ticket-state--error" role="alert">
          <p>{{ detailError }}</p>
          <BaseButton variant="neutral" @click="retryDetail">重新加载</BaseButton>
        </div>

        <template v-else-if="detail">
          <div class="ticket-head">
            <span class="ops-status" :class="statusClass(detail.status)">
              <i aria-hidden="true"></i>{{ detail.statusLabel }}
            </span>
            <span v-if="detail.customerUnread" class="ticket-flag">学生有未读回复</span>
            <span class="ticket-head__updated">最近更新 {{ formatTime(detail.updatedAt) }}</span>
          </div>

          <dl class="ticket-facts">
            <div>
              <dt>提交学生</dt>
              <dd>#{{ detail.customerId }}</dd>
            </div>
            <div>
              <dt>关联档口</dt>
              <dd>{{ detail.windowName || '不涉及档口' }}</dd>
            </div>
            <div>
              <dt>关联订单</dt>
              <dd>{{ detail.orderNo || '无' }}</dd>
            </div>
            <div>
              <dt>设备信息</dt>
              <dd>{{ detail.deviceInfo || '无' }}</dd>
            </div>
            <div>
              <dt>最近回复</dt>
              <dd>{{ detail.lastReplyAt ? formatTime(detail.lastReplyAt) : '尚未回复' }}</dd>
            </div>
            <div>
              <dt>关闭时间</dt>
              <dd>{{ detail.closedAt ? formatTime(detail.closedAt) : '未关闭' }}</dd>
            </div>
          </dl>

          <section class="ticket-section" aria-labelledby="ticket-description-title">
            <h3 id="ticket-description-title">问题描述</h3>
            <p class="ticket-description-text">{{ detail.description }}</p>
            <ul v-if="detail.imageUrls.length" class="ticket-images" aria-label="问题图片">
              <li v-for="(image, index) in detail.imageUrls" :key="image">
                <a :href="image" target="_blank" rel="noreferrer">
                  <img :src="image" :alt="`问题图片 ${index + 1}`" loading="lazy" />
                </a>
              </li>
            </ul>
          </section>

          <section class="ticket-section" aria-labelledby="ticket-timeline-title">
            <h3 id="ticket-timeline-title">处理时间线</h3>
            <p v-if="detail.messages.length === 0" class="ticket-state">还没有处理记录。</p>
            <ol v-else class="ticket-timeline">
              <li
                v-for="message in detail.messages"
                :key="message.messageId"
                :class="{ 'is-internal': message.internalNote }"
              >
                <header class="ticket-timeline__head">
                  <span class="ticket-timeline__sender">{{ message.senderLabel }}</span>
                  <span v-if="message.internalNote" class="ticket-internal-badge"
                    >仅管理端可见</span
                  >
                  <span class="ticket-timeline__time">{{ formatTime(message.createdAt) }}</span>
                </header>
                <p class="ticket-timeline__content">{{ message.content }}</p>
                <ul v-if="message.imageUrls.length" class="ticket-images" aria-label="消息图片">
                  <li v-for="(image, index) in message.imageUrls" :key="image">
                    <a :href="image" target="_blank" rel="noreferrer">
                      <img :src="image" :alt="`消息图片 ${index + 1}`" loading="lazy" />
                    </a>
                  </li>
                </ul>
              </li>
            </ol>
          </section>

          <p v-if="actionError" class="ops-alert ops-alert--error" role="alert">
            {{ actionError }}
          </p>

          <section
            v-if="detail.status === 'PENDING'"
            class="ticket-section ticket-actions"
            aria-labelledby="ticket-accept-title"
          >
            <h3 id="ticket-accept-title">受理工单</h3>
            <p class="ticket-hint">
              受理后工单进入处理中，学生端会收到状态变更通知；受理不会关闭工单。
            </p>
            <BaseButton
              :loading="actionBusy === 'accept'"
              :disabled="!!actionBusy"
              @click="acceptTicket"
            >
              受理这条工单
            </BaseButton>
          </section>

          <template v-else-if="detail.status === 'PROCESSING'">
            <section class="ticket-section" aria-labelledby="ticket-reply-title">
              <h3 id="ticket-reply-title">公开回复学生</h3>
              <form novalidate @submit.prevent="submitReply">
                <FormField
                  id="ticket-reply"
                  label="回复内容"
                  description="回复会进入学生可见时间线并提醒学生查看，最长 1000 字；提交失败会保留输入。"
                  :error="replyError"
                  required
                >
                  <textarea
                    id="ticket-reply"
                    v-model="replyContent"
                    class="ops-input ticket-textarea"
                    rows="3"
                    maxlength="1000"
                    :disabled="!!actionBusy"
                    :aria-invalid="!!replyError"
                  ></textarea>
                </FormField>
                <div class="ticket-form-actions">
                  <span class="ticket-counter">{{ replyContent.length }} / 1000</span>
                  <BaseButton
                    type="submit"
                    :loading="actionBusy === 'reply'"
                    :disabled="!!actionBusy"
                  >
                    发表回复
                  </BaseButton>
                </div>
              </form>
            </section>

            <section class="ticket-section" aria-labelledby="ticket-note-title">
              <h3 id="ticket-note-title">内部备注</h3>
              <form novalidate @submit.prevent="submitNote">
                <FormField
                  id="ticket-note"
                  label="备注内容"
                  description="仅管理端可见，不通知学生，也不会写入学生端时间线。"
                  :error="noteError"
                  required
                >
                  <textarea
                    id="ticket-note"
                    v-model="noteContent"
                    class="ops-input ticket-textarea"
                    rows="2"
                    maxlength="1000"
                    :disabled="!!actionBusy"
                    :aria-invalid="!!noteError"
                  ></textarea>
                </FormField>
                <div class="ticket-form-actions">
                  <span class="ticket-counter">{{ noteContent.length }} / 1000</span>
                  <BaseButton
                    variant="neutral"
                    type="submit"
                    :loading="actionBusy === 'note'"
                    :disabled="!!actionBusy"
                  >
                    保存备注
                  </BaseButton>
                </div>
              </form>
            </section>

            <section class="ticket-section ticket-close" aria-labelledby="ticket-close-title">
              <div>
                <h3 id="ticket-close-title">关闭工单</h3>
                <p class="ticket-hint">
                  关闭后工单只读，不能继续回复或添加备注；该操作不会触发退款。
                </p>
              </div>
              <BaseButton variant="danger" :disabled="!!actionBusy" @click="askClose"
                >关闭工单</BaseButton
              >
            </section>
          </template>

          <p v-else class="ticket-state">
            工单已关闭，只能查看历史记录；如需继续处理，请让学生重新提交反馈。
          </p>
        </template>

        <div class="ops-dialog__actions ticket-detail__footer">
          <BaseButton variant="neutral" :disabled="!!actionBusy" @click="closeDetail"
            >关闭</BaseButton
          >
        </div>
      </div>
    </dialog>

    <ConfirmDialog
      v-model:open="closeOpen"
      title="确认关闭工单"
      :description="closeDescription"
      confirm-label="确认关闭"
      danger
      :loading="closeBusy"
      :error="closeError"
      @confirm="confirmClose"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { describeApiError } from '../../api/http.ts'
import {
  acceptManagementTicket,
  addManagementTicketNote,
  closeManagementTicket,
  getManagementTicket,
  listManagementTickets,
  replyManagementTicket,
  type ManagementTicket,
  type TicketStatus,
  type TicketType,
} from '../../api/tickets.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 售后工单页。
 *
 * 职责：按状态与本地关键词检索工单队列，查看含内部备注的完整时间线，
 * 受理、公开回复、添加内部备注并在处理完成后关闭工单。
 * 权限：餐厅经理、总经理与系统管理员可进入；可见范围由支持服务按角色与餐厅范围裁剪，
 * 前端不展示的入口不是安全边界。
 * 边界：关闭不可继续处理，必须二次确认；每次写操作成功后使用后端返回的详情刷新，
 * 不使用本地假数据；提交期间禁用按钮，避免重复处理。
 */
const auth = useAuthStore()

const statusOptions: { label: string; value: '' | TicketStatus }[] = [
  { label: '全部状态', value: '' },
  { label: '待受理', value: 'PENDING' },
  { label: '处理中', value: 'PROCESSING' },
  { label: '已关闭', value: 'CLOSED' },
]

const tickets = ref<ManagementTicket[]>([])
const cursor = ref<string | null>(null)
const hasMore = ref(false)
const loading = ref(false)
const loadingMore = ref(false)
const loadError = ref('')
const statusFilter = ref<'' | TicketStatus>('')
const typeFilter = ref<'' | TicketType>('')
const searchText = ref('')

const detailDialog = ref<HTMLDialogElement | null>(null)
const detail = ref<ManagementTicket | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const activeTicketId = ref('')
const actionError = ref('')
/** 当前进行中的写操作，用于统一禁用表单；空串表示空闲。 */
const actionBusy = ref<'' | 'accept' | 'reply' | 'note'>('')
const replyContent = ref('')
const replyError = ref('')
const noteContent = ref('')
const noteError = ref('')

const closeOpen = ref(false)
const closeBusy = ref(false)
const closeError = ref('')

/** 队列请求令牌，快速切换状态时丢弃过期响应。 */
let loadToken = 0

/** 页面导语按角色说明可见范围。 */
const scopeLead = computed(() => {
  if (auth.profile?.roleCode === 'SYSTEM_ADMIN')
    return '处理软件问题工单；用餐问题由餐厅经理与总经理负责。'
  if (auth.profile?.roleCode === 'RESTAURANT_MANAGER') return '处理本餐厅范围内的用餐问题工单。'
  return '查看并处理全平台工单；可见范围由当前管理范围决定。'
})

const emptyTitle = computed(() =>
  statusFilter.value ? '当前状态下没有工单' : '当前没有可处理的工单',
)

/**
 * 系统管理员只能处理软件问题。
 *
 * 服务端对非软件类型的筛选与操作都返回 403，所以这里把类型在选择器上锁死，
 * 而不是给一个会被拒绝的选项——让操作者点一下才失败，等于用报错解释规则。
 */
const isSystemAdmin = computed(() => auth.profile?.roleCode === 'SYSTEM_ADMIN')

/** 类型选择器：系统管理员固定 SOFTWARE，其它角色可自由切换。 */
const typeSelection = computed<'' | TicketType>({
  get: () => (isSystemAdmin.value ? 'SOFTWARE' : typeFilter.value),
  set: (value) => {
    typeFilter.value = value
  },
})

/** 实际发给服务端的类型参数，重载与翻页共用同一来源。 */
const effectiveType = computed<TicketType | null>(() =>
  isSystemAdmin.value ? 'SOFTWARE' : typeFilter.value || null,
)

const emptyDescription = computed(() =>
  statusFilter.value
    ? '可以切换状态查看其他工单，或稍后刷新队列。'
    : '学生提交反馈后会出现在这里，也可以稍后刷新队列。',
)

/** 本地关键词筛选：只过滤已加载数据，不伪造服务端搜索结果。 */
const filteredTickets = computed(() => {
  const keyword = searchText.value.trim().toLowerCase()
  if (!keyword) return tickets.value
  return tickets.value.filter((ticket) =>
    [
      ticket.displayNo,
      ticket.description,
      ticket.windowName ?? '',
      ticket.orderNo ?? '',
      String(ticket.customerId),
    ]
      .join(' ')
      .toLowerCase()
      .includes(keyword),
  )
})

const closeDescription = computed(() => {
  if (!detail.value) return ''
  return `将关闭工单 ${detail.value.displayNo}（${detail.value.typeLabel} · ${detail.value.categoryLabel}）。关闭后学生和管理端都不能继续回复或补充，且不会触发退款。`
})

onMounted(() => {
  void reload()
})

/** 重新拉取第一页；刷新期间保留旧列表，避免整页闪烁。 */
async function reload(): Promise<void> {
  const token = ++loadToken
  loading.value = true
  loadError.value = ''
  try {
    const page = await listManagementTickets({
      status: statusFilter.value || null,
      type: effectiveType.value,
    })
    if (token !== loadToken) return
    tickets.value = page.items
    cursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    if (token !== loadToken) return
    loadError.value = describeApiError(error, '工单队列加载失败，请稍后重试。')
  } finally {
    if (token === loadToken) loading.value = false
  }
}

/** 按游标追加下一页，并按 ticketId 去重。 */
async function loadMore(): Promise<void> {
  if (loadingMore.value || !cursor.value) return
  loadingMore.value = true
  try {
    const page = await listManagementTickets({
      status: statusFilter.value || null,
      type: effectiveType.value,
      cursor: cursor.value,
    })
    const known = new Set(tickets.value.map((ticket) => ticket.ticketId))
    tickets.value = [
      ...tickets.value,
      ...page.items.filter((ticket) => !known.has(ticket.ticketId)),
    ]
    cursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    notify(describeApiError(error, '加载更多工单失败，请稍后重试。'), 'info')
  } finally {
    loadingMore.value = false
  }
}

/** 打开详情对话框并读取完整时间线；重置上一次的输入与错误。 */
async function openDetail(ticket: ManagementTicket): Promise<void> {
  activeTicketId.value = ticket.ticketId
  detail.value = null
  detailError.value = ''
  detailLoading.value = true
  actionError.value = ''
  replyContent.value = ''
  replyError.value = ''
  noteContent.value = ''
  noteError.value = ''
  closeError.value = ''
  await nextTick()
  if (detailDialog.value && !detailDialog.value.open) detailDialog.value.showModal()
  await fetchDetail()
}

/** 读取当前工单详情；失败时保留对话框并允许重试。 */
async function fetchDetail(): Promise<void> {
  if (!activeTicketId.value) return
  detailLoading.value = true
  detailError.value = ''
  try {
    const ticket = await getManagementTicket(activeTicketId.value)
    detail.value = ticket
    applyTicket(ticket)
  } catch (error) {
    detailError.value = describeApiError(error, '工单详情加载失败，请稍后重试。')
  } finally {
    detailLoading.value = false
  }
}

/** 详情加载失败后的重试入口。 */
function retryDetail(): void {
  void fetchDetail()
}

/** 请求进行中禁止关闭，避免结果返回时对话框已不存在。 */
function closeDetail(): void {
  if (actionBusy.value || closeBusy.value) return
  detailDialog.value?.close()
  detail.value = null
  activeTicketId.value = ''
}

/** 原生 Escape 关闭前走统一关闭逻辑。 */
function onDetailCancel(event: Event): void {
  event.preventDefault()
  closeDetail()
}

/**
 * 用后端返回的最新工单同时更新详情与列表行。
 *
 * 列表项原本不含时间线，用详情替换不会影响列表展示字段；
 * 这样无需额外刷新队列即可看到状态变化。
 */
function applyTicket(ticket: ManagementTicket): void {
  detail.value = ticket
  tickets.value = tickets.value.map((item) => (item.ticketId === ticket.ticketId ? ticket : item))
}

/** 受理当前工单。 */
async function acceptTicket(): Promise<void> {
  if (!detail.value || actionBusy.value) return
  actionBusy.value = 'accept'
  actionError.value = ''
  try {
    const updated = await acceptManagementTicket(detail.value.ticketId)
    applyTicket(updated)
    notify('工单已受理，学生端会收到状态变更通知。')
  } catch (error) {
    actionError.value = describeApiError(error, '受理失败，请稍后重试。')
  } finally {
    actionBusy.value = ''
  }
}

/** 提交公开回复；成功后用返回详情刷新时间线。 */
async function submitReply(): Promise<void> {
  if (!detail.value || actionBusy.value) return
  replyError.value = ''
  actionError.value = ''
  const content = replyContent.value.trim()
  if (!content) {
    replyError.value = '请填写回复内容。'
    return
  }
  actionBusy.value = 'reply'
  try {
    const updated = await replyManagementTicket(detail.value.ticketId, content)
    replyContent.value = ''
    applyTicket(updated)
    notify('回复已发送，学生端会收到提醒。')
  } catch (error) {
    replyError.value = describeApiError(error, '回复提交失败，请稍后重试。')
  } finally {
    actionBusy.value = ''
  }
}

/** 保存内部备注；成功后刷新时间线但不通知学生。 */
async function submitNote(): Promise<void> {
  if (!detail.value || actionBusy.value) return
  noteError.value = ''
  actionError.value = ''
  const content = noteContent.value.trim()
  if (!content) {
    noteError.value = '请填写备注内容。'
    return
  }
  actionBusy.value = 'note'
  try {
    const updated = await addManagementTicketNote(detail.value.ticketId, content)
    noteContent.value = ''
    applyTicket(updated)
    notify('内部备注已保存，仅管理端可见。')
  } catch (error) {
    noteError.value = describeApiError(error, '备注保存失败，请稍后重试。')
  } finally {
    actionBusy.value = ''
  }
}

/** 打开关闭确认框；关闭不可继续回复，必须先说明影响。 */
function askClose(): void {
  closeError.value = ''
  closeOpen.value = true
}

/** 确认关闭；成功后更新详情与列表，对话框保留展示关闭后的只读状态。 */
async function confirmClose(): Promise<void> {
  if (!detail.value || closeBusy.value) return
  closeBusy.value = true
  closeError.value = ''
  try {
    const updated = await closeManagementTicket(detail.value.ticketId)
    applyTicket(updated)
    closeOpen.value = false
    notify('工单已关闭，后续只能查看历史记录。')
  } catch (error) {
    closeError.value = describeApiError(error, '关闭失败，请稍后重试。')
  } finally {
    closeBusy.value = false
  }
}

/** 状态徽标配色：待受理警示、处理中绿色、已关闭中性。 */
function statusClass(status: string): string {
  if (status === 'PENDING') return 'ops-status--open'
  if (status === 'PROCESSING') return 'ops-status--active'
  return 'ops-status--inactive'
}

/** 后端 LocalDateTime 无时区，按浏览器本地时间展示到分钟。 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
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
 * 工单页样式：列表沿用运营端表格；详情使用可滚动模态框，
 * 时间线用左侧竖线体现先后顺序，内部备注以暖色底强调“仅管理端可见”。
 */
.ticket-toolbar {
  flex-wrap: wrap;
}

.ticket-toolbar__right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.ticket-status-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12px;
}

.ticket-status-filter select {
  min-width: 120px;
}

.ticket-search-note {
  margin: 0;
  padding: 8px 16px;
  border-bottom: 1px solid var(--ops-border-soft);
  color: var(--ops-muted);
  font-size: 12px;
}

.ticket-description {
  max-width: 280px;
  color: var(--ops-ink-secondary);
  line-height: 1.6;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.ticket-more {
  display: flex;
  justify-content: center;
  padding: 16px;
  border-top: 1px solid var(--ops-border-soft);
}

.ticket-detail {
  width: min(720px, calc(100vw - 24px));
  max-height: calc(100vh - 32px);
  padding: 24px;
  overflow: auto;
}

.ticket-state {
  margin: 0;
  color: var(--ops-muted);
  font-size: 13px;
  line-height: 1.7;
}

.ticket-state--error {
  display: grid;
  justify-items: start;
  gap: 8px;
  color: var(--ops-danger);
}

.ticket-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}

.ticket-flag {
  padding: 2px 8px;
  border-radius: 999px;
  color: var(--ops-warning);
  background: var(--ops-warning-soft);
  font-size: 11px;
  font-weight: 500;
}

.ticket-head__updated {
  color: var(--ops-muted);
  font-size: 12px;
}

.ticket-facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 20px;
  margin: 0 0 20px;
  padding: 16px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface-sunken);
}

.ticket-facts dt {
  color: var(--ops-muted);
  font-size: 12px;
}

.ticket-facts dd {
  margin: 2px 0 0;
  color: var(--ops-ink);
  font-size: 13px;
  overflow-wrap: anywhere;
}

.ticket-section {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--ops-border-soft);
}

.ticket-section h3 {
  margin: 0 0 8px;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.ticket-description-text {
  margin: 0;
  color: var(--ops-ink);
  font-size: 13px;
  line-height: 1.75;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.ticket-images {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.ticket-images img {
  width: 78px;
  height: 78px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  object-fit: cover;
}

.ticket-timeline {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0 0 0 16px;
  border-left: 2px solid var(--ops-border-soft);
  list-style: none;
}

.ticket-timeline li {
  position: relative;
  padding: 10px 12px;
  border-radius: var(--ops-radius-control);
  background: var(--ops-surface-sunken);
}

.ticket-timeline li::before {
  position: absolute;
  top: 16px;
  left: -23px;
  width: 8px;
  height: 8px;
  border: 2px solid var(--ops-surface);
  border-radius: 50%;
  background: var(--ops-border);
  content: '';
}

.ticket-timeline li.is-internal {
  border: 1px solid #e6d9bb;
  background: var(--ops-warning-soft);
}

.ticket-timeline li.is-internal::before {
  background: var(--ops-warning);
}

.ticket-timeline__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.ticket-timeline__sender {
  color: var(--ops-ink);
  font-size: 13px;
  font-weight: 600;
}

.ticket-timeline__time {
  color: var(--ops-muted);
  font-size: 12px;
}

.ticket-internal-badge {
  padding: 1px 6px;
  border-radius: 4px;
  color: var(--ops-warning);
  background: #fff;
  font-size: 11px;
  font-weight: 500;
}

.ticket-timeline__content {
  margin: 6px 0 0;
  color: var(--ops-ink-secondary);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.ticket-textarea {
  min-height: 76px;
  padding: 10px 12px;
  resize: vertical;
  line-height: 1.7;
}

.ticket-form-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
}

.ticket-counter {
  color: var(--ops-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.ticket-hint {
  margin: 0 0 10px;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.7;
}

.ticket-close {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ticket-close .ticket-hint {
  margin-bottom: 0;
}

.ticket-detail__footer {
  margin-top: 20px;
}

@media (max-width: 760px) {
  .ticket-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ticket-description {
    max-width: 200px;
  }

  .ticket-status-filter select {
    min-width: 100px;
  }
}

@media (max-width: 520px) {
  .ticket-facts {
    grid-template-columns: minmax(0, 1fr);
  }

  .ticket-toolbar__right {
    width: 100%;
    justify-content: space-between;
  }
}
</style>
