import { apiRequest } from './http.ts'

/**
 * 工作台待办计数接口。
 *
 * 工作台只展示服务端聚合的计数，不从游标分页列表的第一页推算“待处理量”。
 * 三个接口都按当前 JWT 操作者的数据范围统计，前端不传档口、餐厅或账号编号；
 * 统计范围由订单服务、支持服务按角色与授权范围收敛，页面不能借工作台扩大范围。
 */

/** 档口订单待办：已支付、制作中、待取货。 */
export interface OrderQueueSummary {
  /** 指定档口时回显编号；按全部授权档口汇总时为空。 */
  windowId: number | null
  paid: number
  preparing: number
  waitingPickup: number
}

/**
 * 读取当前账号授权范围内的订单待办计数。
 *
 * 仅档口负责人与餐厅经理可用；不传 windowId，由服务端汇总全部授权档口，
 * 避免工作台成为选择档口的越权入口。
 */
export function fetchOrderQueueSummary(signal?: AbortSignal): Promise<OrderQueueSummary> {
  return apiRequest<OrderQueueSummary>('/orders/admin/queue/summary', { signal })
}

/** 退款待办：档口负责人看待审批，经理与总经理看争议退款。 */
export interface RefundQueueSummary {
  pendingApproval: number
  escalated: number
}

/** 读取当前账号可处理的退款计数；两个字段按角色互斥，未开放的一侧为 0。 */
export function fetchRefundQueueSummary(signal?: AbortSignal): Promise<RefundQueueSummary> {
  return apiRequest<RefundQueueSummary>('/orders/refunds/manage/summary', { signal })
}

/** 工单待办：待受理、处理中、已关闭。 */
export interface TicketSummary {
  pending: number
  processing: number
  closed: number
}

/**
 * 读取当前账号可处理的工单计数。
 *
 * 系统管理员只统计软件工单，餐厅经理与总经理按各自数据范围统计；
 * 与工单队列共用同一套角色与范围规则。
 */
export function fetchTicketSummary(signal?: AbortSignal): Promise<TicketSummary> {
  return apiRequest<TicketSummary>('/support/management/tickets/summary', { signal })
}
