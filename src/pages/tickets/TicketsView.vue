<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">售后工单</h1>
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
            <!--
              「全部类型」的取值是空串：组件库把空串视为未选择，因此把同一段
              文字设成占位提示，选中后再看回「全部类型」时视觉不变。
            -->
            <el-select
              v-model="typeSelection"
              class="ticket-filter-select"
              placeholder="全部类型"
              :disabled="isSystemAdmin"
              :title="isSystemAdmin ? '系统管理员只能查看软件问题工单' : ''"
              @change="reload"
            >
              <el-option v-if="!isSystemAdmin" value="" label="全部类型" />
              <el-option value="SOFTWARE" label="软件问题" />
              <el-option v-if="!isSystemAdmin" value="DINING" label="用餐问题" />
            </el-select>
          </label>
          <label class="ticket-status-filter">
            <span>状态</span>
            <el-select
              v-model="statusFilter"
              class="ticket-filter-select"
              placeholder="全部状态"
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
          <span class="ops-list-count">已加载 {{ tickets.length }} 条</span>
        </div>
      </div>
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
                  <span class="ops-table__primary ticket-no">{{ ticket.displayNo }}</span>
                  <span class="ops-table__secondary">{{ formatTime(ticket.createdAt) }} 提交</span>
                </th>
                <td>
                  <span class="ops-table__primary">{{ ticket.typeLabel }}</span>
                  <span class="ops-table__secondary">{{ ticket.categoryLabel }}</span>
                </td>
                <td class="ticket-description">
                  <span class="ticket-description__text">{{ ticket.description || '—' }}</span>
                </td>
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

          <section class="ticket-section" aria-labelledby="ticket-ai-title">
            <div class="ticket-ai-head">
              <h3 id="ticket-ai-title">AI 辅助参考</h3>
              <BaseButton
                v-if="detail.status !== 'CLOSED'"
                variant="neutral"
                :loading="aiDraftBusy"
                :disabled="!!actionBusy || categoryBusy"
                @click="requestAiDraft(!!aiDraft)"
              >
                {{ aiDraft ? '重新生成' : '生成草稿' }}
              </BaseButton>
            </div>

            <div class="ticket-category-bar">
              <label class="ticket-category-select">
                <span>分类</span>
                <el-select
                  v-model="categoryChoice"
                  class="ticket-filter-select"
                  :disabled="detail.status === 'CLOSED' || !!actionBusy || categoryBusy"
                >
                  <el-option
                    v-for="opt in categoryOptions"
                    :key="opt.value"
                    :value="opt.value"
                    :label="opt.label"
                  />
                </el-select>
              </label>
              <BaseButton
                v-if="detail.status !== 'CLOSED'"
                variant="neutral"
                :loading="categoryBusy"
                :disabled="!!actionBusy || aiDraftBusy || categoryChoice === detail.category"
                @click="saveCategory(categoryChoice)"
              >
                保存分类
              </BaseButton>
            </div>

            <p v-if="aiDraftError" class="ticket-ai-error" role="alert">{{ aiDraftError }}</p>

            <div v-if="aiDraft" class="ticket-ai-draft">
              <div class="ticket-ai-draft__meta">
                <span v-if="aiDraft.suggestedCategoryLabel">
                  建议分类：{{ aiDraft.suggestedCategoryLabel }}
                </span>
                <BaseButton
                  v-if="
                    aiDraft.suggestedCategory &&
                    aiDraft.suggestedCategory !== detail.category &&
                    detail.status !== 'CLOSED'
                  "
                  variant="quiet"
                  :loading="categoryBusy"
                  :disabled="!!actionBusy || aiDraftBusy"
                  @click="saveCategory(aiDraft.suggestedCategory)"
                >
                  采纳分类
                </BaseButton>
              </div>
              <p class="ticket-ai-draft__content">{{ aiDraft.draftContent }}</p>
              <div v-if="detail.status === 'PROCESSING'" class="ticket-ai-draft__actions">
                <BaseButton
                  variant="neutral"
                  :disabled="!!actionBusy || aiDraftBusy || categoryBusy"
                  @click="fillDraftIntoReply"
                >
                  填入回复框
                </BaseButton>
              </div>
            </div>

            <div class="ticket-ai-similar">
              <h4>相似工单</h4>
              <p v-if="similarLoading" class="ticket-state">正在检索相似工单…</p>
              <p v-else-if="similarError" class="ticket-ai-error" role="status">{{ similarError }}</p>
              <p v-else-if="similarItems.length === 0" class="ticket-state">暂无相似工单。</p>
              <ul v-else class="ticket-similar-list">
                <li v-for="item in similarItems" :key="item.ticketId">
                  <header class="ticket-similar__head">
                    <span class="ticket-no">{{ item.displayNo }}</span>
                    <span>{{ item.categoryLabel }}</span>
                    <span class="ticket-similar__score">
                      相似度 {{ Math.round(item.similarity * 100) }}%
                    </span>
                  </header>
                  <p class="ticket-similar__text">{{ item.description }}</p>
                  <p v-if="item.latestStaffReply" class="ticket-similar__reply">
                    历史回复：{{ item.latestStaffReply }}
                  </p>
                </li>
              </ul>
            </div>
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
            <p class="ticket-hint">受理后学生端会收到通知。</p>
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
                  description="最长 1000 字，学生可见。"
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
                  description="仅管理端可见。"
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
                <p class="ticket-hint">关闭后不能继续回复。</p>
              </div>
              <BaseButton variant="danger" :disabled="!!actionBusy" @click="askClose"
                >关闭工单</BaseButton
              >
            </section>
          </template>

          <p v-else class="ticket-state">工单已关闭，只能查看历史记录。</p>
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
  fetchSimilarTickets,
  generateTicketAiDraft,
  getManagementTicket,
  getTicketAiDraft,
  listManagementTickets,
  replyManagementTicket,
  ticketCategoryOptions,
  updateManagementTicketCategory,
  type ManagementTicket,
  type SimilarTicketItem,
  type TicketAiDraft,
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

/** AI 辅助区状态：与回复表单解耦，失败不影响人工处理工单。 */
const similarItems = ref<SimilarTicketItem[]>([])
const similarLoading = ref(false)
const similarError = ref('')
const aiDraft = ref<TicketAiDraft | null>(null)
const aiDraftBusy = ref(false)
const aiDraftError = ref('')
const categoryChoice = ref('')
const categoryBusy = ref(false)

/** AI 请求令牌：切换或关闭详情时递增，用于丢弃过期的异步响应。 */
let aiLoadToken = 0

/** 当前工单类型对应的分类白名单。 */
const categoryOptions = computed(() =>
  detail.value ? ticketCategoryOptions(detail.value.type) : [],
)

/** 队列请求令牌，快速切换状态时丢弃过期响应。 */
let loadToken = 0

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
  statusFilter.value ? '可以切换状态查看其他工单。' : '学生提交反馈后会出现在这里。',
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
  resetAiAssist()
  const token = ++aiLoadToken
  await nextTick()
  if (detailDialog.value && !detailDialog.value.open) detailDialog.value.showModal()
  await fetchDetail()
  if (token === aiLoadToken && detail.value) {
    void loadAiAssist(activeTicketId.value, token)
  }
}

/** 清空上一次详情遗留的 AI 草稿、相似结果与分类选择。 */
function resetAiAssist(): void {
  similarItems.value = []
  similarLoading.value = false
  similarError.value = ''
  aiDraft.value = null
  aiDraftBusy.value = false
  aiDraftError.value = ''
  categoryBusy.value = false
  categoryChoice.value = detail.value?.category ?? ''
}

/**
 * 并行读取已保存草稿与相似工单参考；任一路失败只在该区域提示，不阻塞工单处理。
 */
async function loadAiAssist(ticketId: string, token: number): Promise<void> {
  similarLoading.value = true
  similarError.value = ''
  const [draftResult, similarResult] = await Promise.allSettled([
    getTicketAiDraft(ticketId),
    fetchSimilarTickets(ticketId, 5),
  ])
  if (token !== aiLoadToken || ticketId !== activeTicketId.value) return

  if (draftResult.status === 'fulfilled') {
    aiDraft.value = draftResult.value
  }
  if (similarResult.status === 'fulfilled') {
    similarItems.value = similarResult.value
  } else {
    similarError.value = '相似工单检索暂不可用。'
  }
  similarLoading.value = false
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
  if (actionBusy.value || closeBusy.value || aiDraftBusy.value || categoryBusy.value) return
  aiLoadToken++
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

/**
 * 生成（force=true 时重新生成）AI 回复草稿。
 * 草稿只写入数据库与当前面板，绝不自动填入或自动发表给学生。
 */
async function requestAiDraft(force: boolean): Promise<void> {
  if (!detail.value || aiDraftBusy.value || categoryBusy.value) return
  const ticketId = detail.value.ticketId
  const token = aiLoadToken
  aiDraftBusy.value = true
  aiDraftError.value = ''
  try {
    const draft = await generateTicketAiDraft(ticketId, force)
    if (token !== aiLoadToken || ticketId !== activeTicketId.value) return
    aiDraft.value = draft
  } catch (error) {
    if (token !== aiLoadToken) return
    aiDraftError.value = describeApiError(error, '草稿生成失败，请稍后重试。')
  } finally {
    if (token === aiLoadToken) aiDraftBusy.value = false
  }
}

/** 人工确认修改分类（含采纳 AI 建议分类）；成功后同步详情与列表行。 */
async function saveCategory(category: string): Promise<void> {
  if (!detail.value || categoryBusy.value || !category) return
  categoryBusy.value = true
  actionError.value = ''
  try {
    const updated = await updateManagementTicketCategory(detail.value.ticketId, category)
    applyTicket(updated)
    categoryChoice.value = updated.category
    notify('分类已更新。')
  } catch (error) {
    aiDraftError.value = describeApiError(error, '分类更新失败，请稍后重试。')
  } finally {
    categoryBusy.value = false
  }
}

/** 把 AI 草稿复制到公开回复输入框；是否发送仍由处理人点击「发表回复」决定。 */
function fillDraftIntoReply(): void {
  if (!aiDraft.value) return
  replyContent.value = aiDraft.value.draftContent.slice(0, 1000)
  replyError.value = ''
  document.getElementById('ticket-reply')?.focus()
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
 * 工单页私有样式。
 *
 * 列表骨架（面板、筛选条、搜索框、表格、状态胶囊、加载/空态）沿用 operations.css
 * 的公共类，这里只补本页特有内容：
 * 1. 搜索框 + 类型/状态筛选的排布（搜索占左侧弹性宽度，筛选项靠右成组）；
 * 2. 工单号等宽、反馈内容两行截断（列宽稳定，长描述不撑开表格）；
 * 3. 详情对话框内的键值小格、处理时间线、内部备注的暖色标记；
 * 4. 「仅管理端可见」标签与关闭区做成可辨识的独立块。
 * 对话框的 16px 圆角、玻璃底、浮层阴影、遮罩模糊与 200ms 进场全部由
 * .ops-dialog 提供，页面只收窄宽度，不重复声明这些视觉规则。
 * 颜色、圆角、阴影、时长统一引用 --ops-* 令牌，页面内不写死新的十六进制色值。
 */
.ticket-toolbar {
  flex-wrap: wrap;
  row-gap: 10px;
}

/* 筛选组靠右成组，允许换行：类型下拉在窄容器里不会把计数挤出行外。 */
.ticket-toolbar__right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
}

.ticket-status-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12px;
}

.ticket-status-filter > span {
  flex: 0 0 auto;
}

/* 筛选下拉定宽：容纳「全部状态」等最长选项，窄屏再收窄。 */
.ticket-status-filter .ticket-filter-select {
  width: 132px;
}

.ticket-status-filter .ticket-filter-select :deep(.el-select__wrapper) {
  min-height: 36px;
  padding: 2px 10px;
  font-size: 12.5px;
}

/* 八列在窄屏依次压缩会把中文标题挤成竖排，给一个下限让横向滚动接管。 */
.ticket-table {
  min-width: 1080px;
}

/* 工单号用等宽字体，和订单号、退款单号同一套数字字形。 */
.ticket-no {
  font-family: var(--font-mono);
  font-size: 12.5px;
  letter-spacing: 0.01em;
}

/*
 * 反馈内容截断到两行：列表只做扫读，完整描述在详情对话框里。
 * 截断写在内层 span 上：td 一旦改成非 table-cell 的 display，
 * 列宽与分隔线会脱离表格布局，内层块级截断才不会影响表格结构。
 */
.ticket-description {
  max-width: 280px;
}

.ticket-description__text {
  display: -webkit-box;
  overflow: hidden;
  color: var(--ops-ink-secondary);
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/* 分页按钮与表格之间补一条区段线，和订单、退款队列的尾部一致。 */
.ticket-more {
  display: flex;
  justify-content: center;
  padding: 14px 16px;
  border-top: 1px solid var(--ops-border-soft);
}

/*
 * 详情对话框只收窄宽度：内边距由 .ops-dialog__form 的 24px 统一提供，
 * 这里必须复位为 0，否则内外两层叠加成 48px，时间线与表单被挤成窄条。
 */
.ticket-detail {
  width: min(760px, calc(100vw - 24px));
  max-height: calc(100vh - 32px);
  padding: 0;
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

/* 「学生有未读回复」是提醒而不是错误，用暖琥珀胶囊，与状态标签同一形状语言。 */
.ticket-flag {
  padding: 2px 9px;
  border: 1px solid var(--ops-warning-line);
  border-radius: var(--ops-radius-pill);
  color: var(--ops-warning);
  background: var(--ops-warning-soft);
  font-size: 11px;
  font-weight: 500;
}

.ticket-head__updated {
  margin-left: auto;
  color: var(--ops-muted);
  font-size: 12px;
}

/*
 * 关联信息：每个字段是一枚独立小格（白玻璃 + 8px 圆角），
 * 比一整块深底更容易按「学生 / 档口 / 订单」逐项扫读；
 * 小屏两列、再窄一列，字段值允许任意断行，长设备串不会撑破格子。
 */
.ticket-facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin: 0 0 20px;
}

.ticket-facts > div {
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-control);
  background: var(--ops-glass);
}

.ticket-facts dt {
  color: var(--ops-muted);
  font-size: 11.5px;
}

.ticket-facts dd {
  margin: 3px 0 0;
  color: var(--ops-ink);
  font-size: 12.5px;
  overflow-wrap: anywhere;
}

.ticket-section {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--ops-border-soft);
}

.ticket-section h3 {
  position: relative;
  margin: 0 0 8px;
  padding-left: 10px;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

/* 段落标题左侧一道蜂蜜金短条：纯装饰的分节记号，不承载任何状态含义。 */
.ticket-section h3::before {
  position: absolute;
  top: 50%;
  left: 0;
  width: 3px;
  height: 12px;
  border-radius: var(--ops-radius-pill);
  background: var(--ops-honey);
  content: '';
  transform: translateY(-50%);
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

/* 缩略图：控件档圆角 + 悬停时轻微上浮，提示可以点开看大图。 */
.ticket-images img {
  width: 78px;
  height: 78px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  object-fit: cover;
  transition: box-shadow var(--ops-dur-base) var(--ops-ease);
}

.ticket-images a:hover img {
  box-shadow: var(--ops-shadow-hover);
}

/*
 * 处理时间线：左侧一道细线表示先后顺序，每条记录是一块玻璃小卡。
 * 节点圆点用 2px 白描边把它从竖线上「顶」出来，滚动时节点不会与线段糊在一起。
 */
.ticket-timeline {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0 0 0 18px;
  border-left: 2px solid var(--ops-border-soft);
  list-style: none;
}

.ticket-timeline li {
  position: relative;
  padding: 10px 12px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-control);
  background: var(--ops-glass);
}

.ticket-timeline li::before {
  position: absolute;
  top: 15px;
  left: -25px;
  width: 8px;
  height: 8px;
  border: 2px solid var(--ops-surface);
  border-radius: 50%;
  background: var(--ops-border-strong);
  content: '';
}

/* 内部备注：暖琥珀描边 + 软底，和公开回复一眼可分；节点同步染色。 */
.ticket-timeline li.is-internal {
  border-color: var(--ops-warning-line);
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
  padding: 1px 8px;
  border: 1px solid var(--ops-warning-line);
  border-radius: var(--ops-radius-pill);
  color: var(--ops-warning);
  background: var(--ops-surface);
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

/*
 * 关闭工单区：整块抬成一张中性玻璃卡，与「回复」「备注」两个表单段分开，
 * 颜色只交给右侧的危险按钮，区块本身不染色——关闭是终态动作，但不该比主流程更抢眼。
 */
.ticket-close {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 20px;
  padding: 14px 16px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass);
}

.ticket-close .ticket-hint {
  margin-bottom: 0;
}

.ticket-detail__footer {
  margin-top: 20px;
}

.ticket-ai-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.ticket-ai-head h3 {
  margin-bottom: 0;
}

.ticket-category-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.ticket-category-select {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12.5px;
}

.ticket-category-select .ticket-filter-select {
  width: 160px;
}

.ticket-ai-draft {
  padding: 12px 14px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass);
}

.ticket-ai-draft__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--ops-ink-secondary);
  font-size: 12.5px;
}

.ticket-ai-draft__content {
  margin: 8px 0 0;
  color: var(--ops-ink);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.ticket-ai-draft__actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.ticket-ai-similar {
  margin-top: 14px;
}

.ticket-ai-similar h4 {
  margin: 0 0 8px;
  color: var(--ops-ink-secondary);
  font-size: 13px;
  font-weight: 600;
}

.ticket-ai-error {
  margin: 0 0 10px;
  color: var(--ops-danger);
  font-size: 12.5px;
}

.ticket-similar-list {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ticket-similar-list li {
  padding: 10px 12px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-control);
  background: var(--ops-glass);
}

.ticket-similar__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12px;
}

.ticket-similar__score {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.ticket-similar__text,
.ticket-similar__reply {
  margin: 6px 0 0;
  color: var(--ops-ink-secondary);
  font-size: 12.5px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.ticket-similar__reply {
  color: var(--ops-muted);
}

@media (max-width: 760px) {
  .ticket-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ticket-description {
    max-width: 200px;
  }

  .ticket-status-filter .ticket-filter-select {
    width: 100px;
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

/* 减少动态：缩略图不再随悬停改变阴影，只保留静态描边。 */
@media (prefers-reduced-motion: reduce) {
  .ticket-images img {
    transition: none;
  }
}
</style>
