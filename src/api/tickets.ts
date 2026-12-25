import { apiRequest, fetchCursorPage, toQueryString, type CursorPage } from './http.ts'

/**
 * 售后工单的管理端契约。
 *
 * 职责：集中声明工单队列、详情、受理、公开回复、内部备注与关闭的请求/响应类型。
 * 边界：角色入口与数据范围由支持服务校验；系统管理员只可见软件工单，餐厅经理
 * 只可见授权餐厅的用餐工单，前端不自行推导可见范围。
 */

/** 工单状态编码，与后端 SupportStatus 一致。 */
export type TicketStatus = 'PENDING' | 'PROCESSING' | 'CLOSED'

/** 工单类型编码，与后端 SupportType 一致。 */
export type TicketType = 'DINING' | 'SOFTWARE'

/** 工单时间线消息，与后端 SupportTicketMessageVO 对齐。 */
export interface TicketMessage {
  messageId: string
  /** 发送方编码，如 CUSTOMER / STAFF / SYSTEM。 */
  senderType: string
  senderLabel: string
  content: string
  imageUrls: string[]
  /** 内部备注仅管理端可见，学生端时间线已在 SQL 层过滤。 */
  internalNote: boolean
  createdAt: string
}

/** 管理端工单视图，与后端 SupportManagementTicketVO 对齐。 */
export interface ManagementTicket {
  ticketId: string
  displayNo: string
  type: TicketType | string
  typeLabel: string
  category: string
  categoryLabel: string
  status: TicketStatus | string
  statusLabel: string
  /** 提交学生的内部用户编号；首期没有昵称。 */
  customerId: number
  orderId: number | null
  orderNo: string | null
  windowId: number | null
  windowName: string | null
  restaurantId: number | null
  description: string
  imageUrls: string[]
  deviceInfo: string | null
  /** 学生是否有未读的商家公开回复。 */
  customerUnread: boolean
  createdAt: string
  updatedAt: string
  lastReplyAt: string | null
  closedAt: string | null
  /** 完整时间线；队列列表返回空数组。 */
  messages: TicketMessage[]
}

/** 工单队列筛选条件；状态与类型为空表示不筛选，游标为空表示第一页。 */
export interface TicketQueueQuery {
  status?: TicketStatus | null
  /**
   * 类型筛选。
   *
   * 系统管理员只能传 SOFTWARE；传用餐类型会被服务端拒绝（403），
   * 因此页面在系统管理员视角把类型锁定为软件问题，而不是让它可选。
   */
  type?: TicketType | null
  cursor?: string | null
}

/** 工单待办计数，与后端工单 summary 接口对齐。 */
export interface TicketSummary {
  pending: number
  processing: number
  closed: number
}

/**
 * 读取当前账号可处理的工单计数。
 *
 * 系统管理员只统计软件工单，餐厅经理与总经理按各自数据范围统计；
 * 与工单队列共用同一套角色与范围规则，前端不传范围参数。
 */
export function fetchTicketSummary(signal?: AbortSignal): Promise<TicketSummary> {
  return apiRequest<TicketSummary>('/support/management/tickets/summary', { signal })
}

/**
 * 拉取当前账号可处理的管理端工单队列。
 *
 * 支持服务按角色与数据范围在数据库层过滤：系统管理员强制只查软件工单，
 * 餐厅经理只查授权餐厅的用餐工单；游标分页，单页最多 20 条。
 */
export function listManagementTickets(
  query: TicketQueueQuery = {},
  signal?: AbortSignal,
): Promise<CursorPage<ManagementTicket>> {
  return fetchCursorPage<ManagementTicket>(
    '/support/management/tickets',
    {
      status: query.status ?? undefined,
      type: query.type ?? undefined,
      cursor: query.cursor,
      limit: 20,
    },
    signal,
  )
}

/** 读取工单详情，包含内部备注在内的完整时间线。 */
export function getManagementTicket(
  ticketId: string,
  signal?: AbortSignal,
): Promise<ManagementTicket> {
  return apiRequest<ManagementTicket>('/support/management/tickets/' + ticketId, { signal })
}

/** 受理工单：待受理 → 处理中；重复受理返回当前状态。 */
export function acceptManagementTicket(ticketId: string): Promise<ManagementTicket> {
  return apiRequest<ManagementTicket>('/support/management/tickets/' + ticketId + '/accept', {
    method: 'POST',
  })
}

/**
 * 公开回复学生。
 *
 * 回复进入学生可见时间线并置学生未读；只有处理中的工单可以回复，
 * 已关闭工单返回 409，由页面提示刷新。
 */
export function replyManagementTicket(
  ticketId: string,
  content: string,
): Promise<ManagementTicket> {
  return apiRequest<ManagementTicket>('/support/management/tickets/' + ticketId + '/reply', {
    method: 'POST',
    body: { content },
  })
}

/**
 * 添加内部备注。
 *
 * 备注只对管理端可见，不置学生未读、不发送通知，也不更新最近回复时间，
 * 用于员工交接时记录核实情况。
 */
export function addManagementTicketNote(
  ticketId: string,
  content: string,
): Promise<ManagementTicket> {
  return apiRequest<ManagementTicket>('/support/management/tickets/' + ticketId + '/notes', {
    method: 'POST',
    body: { content },
  })
}

/**
 * 关闭工单。
 *
 * 关闭后工单只读，不能继续受理、回复或添加备注；关闭本身不触发退款或订单状态变更。
 * 原因可空，会作为一条系统消息写入时间线。
 */
export function closeManagementTicket(
  ticketId: string,
  reason?: string,
): Promise<ManagementTicket> {
  return apiRequest<ManagementTicket>('/support/management/tickets/' + ticketId + '/close', {
    method: 'POST',
    body: { reason: reason?.trim() || null },
  })
}

/** 相似历史工单参考项，与后端 SimilarTicketVO 对齐（调用前服务端已逐条复核操作者范围）。 */
export interface SimilarTicketItem {
  ticketId: string
  displayNo: string
  type: TicketType | string
  typeLabel: string
  category: string
  categoryLabel: string
  status: TicketStatus | string
  statusLabel: string
  similarity: number
  description: string
  latestStaffReply: string
  createdAt: string
}

/** AI 回复草稿，与后端 TicketAiDraftVO 对齐；草稿不会自动发送给学生。 */
export interface TicketAiDraft {
  ticketId: string
  draftContent: string
  suggestedCategory: string
  suggestedCategoryLabel: string
  status: 'DRAFT' | 'SENT' | string
  promptVersion: number
  modelName: string
  createdAt: string | null
  updatedAt: string | null
  sentAt: string | null
}

/** 工单向量补索引批次结果，与后端 TicketIndexBackfillVO 对齐。 */
export interface TicketIndexBackfillResult {
  scanned: number
  changed: number
  unchanged: number
  failed: number
  nextBeforeId: number | null
  hasMore: boolean
}

const DINING_CATEGORY_OPTIONS = [
  { value: 'HYGIENE', label: '卫生/异物' },
  { value: 'WRONG_ITEM', label: '出餐错误' },
  { value: 'ATTITUDE', label: '服务态度' },
  { value: 'WAIT_TIME', label: '等待过久' },
  { value: 'PORTION_PRICE', label: '分量/价格' },
  { value: 'OTHER', label: '其他' },
]

const SOFTWARE_CATEGORY_OPTIONS = [
  { value: 'CRASH', label: '闪退/卡顿' },
  { value: 'PAYMENT', label: '支付异常' },
  { value: 'ORDER', label: '下单/订单异常' },
  { value: 'DISPLAY', label: '页面显示' },
  { value: 'ACCOUNT', label: '登录/账号' },
  { value: 'OTHER', label: '其他' },
]

/**
 * 按工单类型返回合法分类白名单（与后端 SupportCategory 一一对应）。
 * 类型不匹配的分类提交到服务端会返回 400，因此选择器只展示当前类型可选分类。
 */
export function ticketCategoryOptions(type: TicketType | string): { value: string; label: string }[] {
  if (type === 'DINING') return DINING_CATEGORY_OPTIONS
  if (type === 'SOFTWARE') return SOFTWARE_CATEGORY_OPTIONS
  return []
}

/** 检索与目标工单相似的历史工单；服务端逐条按当前操作者餐厅/类型权限过滤。 */
export function fetchSimilarTickets(
  ticketId: string,
  topK = 5,
  signal?: AbortSignal,
): Promise<SimilarTicketItem[]> {
  return apiRequest<SimilarTicketItem[]>(
    '/support/management/tickets/' + encodeURIComponent(ticketId) + '/similar' + toQueryString({ topK }),
    { signal },
  )
}

/** 读取当前已保存的 AI 草稿；未生成过时返回 null。 */
export function getTicketAiDraft(
  ticketId: string,
  signal?: AbortSignal,
): Promise<TicketAiDraft | null> {
  return apiRequest<TicketAiDraft | null>(
    '/support/management/tickets/' + encodeURIComponent(ticketId) + '/ai-draft',
    { signal },
  )
}

/**
 * 生成或强制重新生成 AI 草稿。
 * 只写入草稿表，不会向学生发送任何消息；force=false 时已有草稿会直接复用。
 */
export function generateTicketAiDraft(
  ticketId: string,
  force = false,
): Promise<TicketAiDraft> {
  return apiRequest<TicketAiDraft>(
    '/support/management/tickets/' +
      encodeURIComponent(ticketId) +
      '/ai-draft' +
      toQueryString({ force: String(force) }),
    { method: 'POST' },
  )
}

/** 人工确认修改工单分类（包括采纳 AI 建议分类）；已关闭工单返回 409。 */
export function updateManagementTicketCategory(
  ticketId: string,
  category: string,
): Promise<ManagementTicket> {
  return apiRequest<ManagementTicket>(
    '/support/management/tickets/' + encodeURIComponent(ticketId) + '/category',
    {
      method: 'POST',
      body: { category },
    },
  )
}

/** 分批补齐存量工单向量索引（仅系统管理员或总经理）。 */
export function backfillTicketIndex(
  beforeId?: number | null,
  limit = 50,
): Promise<TicketIndexBackfillResult> {
  return apiRequest<TicketIndexBackfillResult>(
    '/support/management/tickets/ai-index/backfill' + toQueryString({ beforeId, limit }),
    { method: 'POST' },
  )
}
