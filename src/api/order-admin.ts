import { apiRequest, fetchCursorPage, toQueryString, type CursorPage } from './http.ts'

/**
 * 订单工作台与经营报表的管理端契约。
 *
 * 职责：声明商家订单队列、状态推进与经营报表的请求/响应类型。
 * 边界：档口数据范围由服务端按操作者快照校验；页面不自行扩大范围，
 * 也不在本地重算金额或客单价。
 */

/** 队列状态筛选编码，与后端白名单一一对应。 */
export type QueueStatusFilter =
  'all' | 'active' | 'paid' | 'preparing' | 'waiting' | 'completed' | 'cancelled'

/** 商家可见的订单摘要；不包含学生备注以外的个人敏感信息。 */
export interface AdminOrderSummary {
  orderId: number
  orderNo: string
  windowId: number
  /** 商品服务补全的档口名称，失败时为 null。 */
  windowName: string | null
  totalAmount: number
  discountAmount: number
  payableAmount: number
  /** 后端返回的中文状态值，例如“已支付”“制作中”。 */
  status: string
  remark: string | null
  createdAt: string
  updatedAt: string | null
}

/**
 * 读取指定档口的订单队列。
 *
 * 档口必须位于当前账号数据范围内，否则后端返回 404；切换状态后需丢弃旧游标。
 */
export function listWindowQueue(
  windowId: number,
  status: QueueStatusFilter,
  cursor?: string | null,
  signal?: AbortSignal,
): Promise<CursorPage<AdminOrderSummary>> {
  return fetchCursorPage<AdminOrderSummary>(
    '/orders/admin/queue',
    { windowId, status, cursor, limit: 20 },
    signal,
  )
}

/** 商家可推进的目标状态枚举名；已完成必须走取餐核销。 */
export type ManagerOrderTarget = 'PREPARING' | 'WAITING_FOR_PICKUP'

/** 推进订单状态；后端校验合法迁移与数据范围，冲突返回 409。 */
export function advanceOrderStatus(
  orderId: number,
  status: ManagerOrderTarget,
): Promise<{ orderId: number; status: string }> {
  return apiRequest<{ orderId: number; status: string }>('/orders/' + orderId + '/status', {
    method: 'PATCH',
    body: { status },
  })
}

/** 单个档口的经营聚合行。 */
export interface SalesWindowRow {
  windowId: number
  windowName: string | null
  orderCount: number
  grossAmount: number
  paidQuantity: number
}

/** 经营报表响应；所有指标由后端计算。 */
export interface SalesReport {
  from: string
  to: string
  windowId: number | null
  orderCount: number
  grossAmount: number
  averageOrderAmount: number
  paidQuantity: number
  windows: SalesWindowRow[]
}

/** 报表时间区间；from 含、to 不含，均为 ISO 日期时间。 */
export interface SalesReportQuery {
  from: string
  to: string
  windowId?: number
}

/**
 * 读取经营报表。
 *
 * 不传 windowId 时按操作者范围汇总：全平台统计全部档口，餐厅展开为下属档口，
 * 档口只统计直接授权范围。一切金额与订单数均由服务端聚合。
 */
export function fetchSalesReport(
  query: SalesReportQuery,
  signal?: AbortSignal,
): Promise<SalesReport> {
  const queryString = toQueryString({
    from: query.from,
    to: query.to,
    windowId: query.windowId,
  })
  return apiRequest<SalesReport>('/orders/admin/sales-report' + queryString, { signal })
}
