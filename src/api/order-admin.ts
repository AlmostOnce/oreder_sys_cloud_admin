import { apiRequest, fetchCursorPage, toQueryString, type CursorPage } from './http.ts'

/**
 * 订单工作台与经营报表的管理端契约。
 *
 * 职责：声明商家订单队列、状态推进与经营报表的请求/响应类型。
 * 边界：档口数据范围由服务端按操作者快照校验；页面不自行扩大范围，
 * 也不在本地重算金额或客单价。经营报表读取统计服务，订单服务只负责订单事实。
 */

/** 队列状态筛选编码，与后端白名单一一对应。 */
export type QueueStatusFilter =
  'all' | 'active' | 'paid' | 'preparing' | 'waiting' | 'completed' | 'cancelled'

/**
 * 订单菜品快照，用于商家出餐与核销核对。
 *
 * 字段来自下单时保存的快照，不随商品服务当前目录变化；份数取「可履约份数」，
 * 已批准退款的份数不应交付。不包含学生信息、单价与取餐码。
 */
export interface OrderItemLine {
  itemId: number
  productName: string | null
  specificationText: string | null
  quantity: number
  fulfillableQuantity: number
}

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
  /** 出餐所需菜品快照；历史订单可能缺明细，此时为 null 或空数组。 */
  items: OrderItemLine[] | null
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

/**
 * 档口订单待办计数，与后端 OrderQueueSummaryVO 对齐。
 *
 * 只统计履约中的订单；已完成、已取消与已退款不进入任何字段。
 */
export interface OrderQueueSummary {
  windowId: number | null
  paid: number
  preparing: number
  waitingPickup: number
}

/**
 * 读取当前账号可管理档口的待办计数。
 *
 * 不传 windowId 时由服务端汇总全部授权档口；传档口时只统计该档口。
 */
export function fetchOrderQueueSummary(
  windowId?: number | null,
): Promise<OrderQueueSummary> {
  const query = windowId ? `?windowId=${windowId}` : ''
  return apiRequest<OrderQueueSummary>('/orders/admin/queue/summary' + query)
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
  /** 所属食堂；商品服务暂不可用时为 null。 */
  restaurantId: number | null
  windowName: string | null
  orderCount: number
  grossAmount: number
  paidQuantity: number
}

/** 经营趋势中的一个时间点；period 格式由 bucket 决定。 */
export interface SalesTrendPoint {
  period: string
  grossAmount: number
  orderCount: number
}

/** 经营报表中的一个对比基期（环比或同比）。 */
export interface SalesComparison {
  /** 对比口径：PREVIOUS 上一个等长周期，YEAR 去年同期。 */
  label: 'PREVIOUS' | 'YEAR'
  from: string
  to: string
  orderCount: number
  grossAmount: number
  averageOrderAmount: number
  paidQuantity: number
  windows: SalesWindowRow[]
  trend: SalesTrendPoint[]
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
  trend: SalesTrendPoint[]
  /** 请求 compare 时返回的对比基期；未请求时为空数组。 */
  comparisons: SalesComparison[]
}

/** 趋势粒度：小时、日、ISO 周、自然月、自然年。 */
export type SalesTrendBucket = 'HOUR' | 'DAY' | 'WEEK' | 'MONTH' | 'YEAR'

/** 对比口径：上一个等长周期、去年同期，或两者都要。 */
export type SalesCompare = 'PREVIOUS' | 'YEAR' | 'BOTH'

/** 报表时间区间；from 含、to 不含，均为 ISO 日期时间。 */
export interface SalesReportQuery {
  from: string
  to: string
  windowId?: number
  /** 按食堂筛选；服务端通过档口归属收窄，不会突破当前账号范围。 */
  restaurantId?: number
  bucket?: SalesTrendBucket
  /** 让服务端在同一响应里附带环比 / 同比基期，避免前端多次请求再拼接。 */
  compare?: SalesCompare
}

/**
 * 读取经营报表或经营统计。
 *
 * 不传 windowId/restaurantId 时按操作者范围汇总：全平台统计全部档口，餐厅展开为下属档口，
 * 档口只统计直接授权范围。区间上限由服务端按趋势粒度分级（小时 7 天、日 92 天、周 366 天、
 * 月 1096 天、年 3650 天），所以日、周、月、季度、年五种视图都能一次取完。
 * 一切金额、订单数、趋势与对比差额都由统计服务聚合，页面不重算。
 */
export function fetchSalesReport(
  query: SalesReportQuery,
  signal?: AbortSignal,
): Promise<SalesReport> {
  const queryString = toQueryString({
    from: query.from,
    to: query.to,
    windowId: query.windowId,
    restaurantId: query.restaurantId,
    bucket: query.bucket,
    compare: query.compare,
  })
  return apiRequest<SalesReport>('/statistics/admin/sales-report' + queryString, { signal })
}
