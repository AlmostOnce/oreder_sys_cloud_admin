import { apiRequest, fetchCursorPage, type CursorPage } from './http.ts'
import type { OrderItemLine } from './order-admin.ts'

/**
 * 订单模块的管理端契约。
 *
 * 职责：集中声明取餐核销与退款审批的请求/响应类型，页面不直接拼路径。
 * 边界：角色与数据范围仍由订单服务校验；这里不缓存令牌，也不推导权限。
 */

/** 核销成功后的交付清单，与后端 PickupVerifyVO 对齐。 */
export interface PickupVerifyResult {
  orderId: number
  /** 订单编号，供交付时与学生核对。 */
  orderNo: string
  /** 变更后的订单状态中文名称，当前固定为“已完成”。 */
  status: string
  /** 本次应交付总份数，已批准退款的份数不计入。 */
  totalQuantity: number
  /** 菜品快照；历史订单可能缺明细，此时为空数组。 */
  items: OrderItemLine[]
}

/**
 * 核销六位取餐码。
 *
 * 后端按操作者频控，并校验订单所属窗口是否在当前账号数据范围内；
 * 取餐码无效与越权统一返回 404，避免通过错误差异枚举有效取餐码。
 */
export function verifyPickup(pickupCode: string): Promise<PickupVerifyResult> {
  return apiRequest<PickupVerifyResult>('/orders/pickup/verify', {
    method: 'POST',
    body: { pickupCode },
  })
}

/**
 * 退款待办计数，与后端 RefundQueueSummaryVO 对齐。
 *
 * 两个字段按角色只会有一个有值：档口负责人看 pendingApproval，
 * 经理与总经理看 escalated。
 */
export interface RefundQueueSummary {
  pendingApproval: number
  escalated: number
}

/** 读取当前账号角色口径下的退款待办计数。 */
export function fetchRefundQueueSummary(): Promise<RefundQueueSummary> {
  return apiRequest<RefundQueueSummary>('/orders/refunds/manage/summary')
}

/** 退款工作流状态；与 order_db.order_refunds.status 的英文枚举一致。 */
export type RefundStatus =
  'PENDING' | 'APPEALED' | 'APPROVED' | 'PROCESSING' | 'SUCCESS' | 'REJECTED' | 'CLOSED'

/** 管理端退款记录，与后端 RefundVO 对齐。 */
export interface RefundRecord {
  refundId: number
  refundNo: string
  requestKey: string
  orderId: number
  itemId: number
  productName: string
  quantity: number
  /** 服务端计算的退款金额，单位元。 */
  amount: number
  status: RefundStatus
  /** 学生填写的申请原因。 */
  reason: string
  /** 最近一次审批说明，未审批时为空串或 null。 */
  decisionReason: string | null
  /** 批准时是否回补库存；完成订单恒为 false。 */
  restock: boolean
  /** 申请时间，后端 LocalDateTime 的 ISO 字符串。 */
  createdAt: string
  /** 商家处理截止时间。 */
  dueAt: string
}

/**
 * 拉取当前账号可处理的退款队列。
 *
 * 档口负责人只返回 PENDING；餐厅经理返回 APPEALED（学生升级的争议）；
 * 总经理可查看全平台 APPEALED。游标分页，单页最多 20 条。
 *
 * 除持全平台范围的总经理外，`windowId` 必填：服务端拒绝在没有店铺的情况下
 * 返回队列（400「请选择权限范围内的店铺」），因此页面必须先选定档口。
 *
 * @param windowId 档口主键；总经理查看全部时传 null
 * @param cursor   上一页最后一条的游标
 */
export function listManagedRefunds(
  windowId: number | null,
  cursor?: string | null,
  signal?: AbortSignal,
): Promise<CursorPage<RefundRecord>> {
  return fetchCursorPage<RefundRecord>('/orders/refunds/manage', { windowId, cursor }, signal)
}

/** 退款审批命令；拒绝时后端会忽略 restock。 */
export interface RefundDecisionRequest {
  approve: boolean
  restock: boolean
  /** 必填审批说明，最长 500 字，会写入审批轨迹。 */
  reason: string
}

/**
 * 提交退款审批。
 *
 * 后端要求当前状态与角色匹配（档口只处理 PENDING，经理只处理 APPEALED），
 * 重复相同决定幂等，冲突状态返回 409。
 */
export function decideRefund(
  refundId: number,
  request: RefundDecisionRequest,
): Promise<RefundRecord> {
  return apiRequest<RefundRecord>('/orders/refunds/' + refundId + '/decision', {
    method: 'POST',
    body: request,
  })
}
