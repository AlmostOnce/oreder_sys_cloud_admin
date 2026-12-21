import { apiRequest, fetchCursorPage, type CursorPage } from './http.ts'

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
