import { apiRequest } from './http.ts'

/**
 * 平台优惠券模板的管理端契约。
 *
 * 职责：集中声明模板列表、创建草稿、发布、停止领取与停止使用的请求/响应类型。
 * 边界：只有总经理可访问，服务端还会复核平台数据范围；停止领取不影响已领券，
 * 停止使用会撤销尚未锁定的用户券，两者文案必须在页面区分。
 */

/** 模板生命周期，与后端 CouponTemplateStatus 一致。 */
export type CouponTemplateStatus = 'DRAFT' | 'PUBLISHED' | 'CLAIM_STOPPED' | 'STOPPED'

/** 模板适用范围编码：CAMPUS 全校，WINDOWS 限定窗口。 */
export type CouponScopeType = 'CAMPUS' | 'WINDOWS'

/** 模板视图，与后端 CouponTemplateVO 对齐。 */
export interface CouponTemplate {
  templateId: number
  title: string
  /** 订单商品金额门槛，单位元，由后端返回。 */
  minSpend: number
  /** 固定减免金额，单位元，由后端返回。 */
  discountAmount: number
  scopeType: CouponScopeType | string
  /** 限定窗口编号；全校券为空数组。 */
  windowIds: number[]
  claimStartAt: string
  claimEndAt: string
  validFrom: string
  validUntil: string
  totalQuantity: number
  remainingQuantity: number
  status: CouponTemplateStatus | string
}

/** 创建草稿请求；出资方与发行方由服务端固定为平台。 */
export interface CouponTemplateCreateRequest {
  title: string
  minSpend: number
  discountAmount: number
  totalQuantity: number
  /** 空数组表示全校适用，有值为限定窗口。 */
  windowIds: number[]
  /** 后端 LocalDateTime，使用 datetime-local 的 `YYYY-MM-DDTHH:mm` 即可。 */
  claimStartAt: string
  claimEndAt: string
  validFrom: string
  validUntil: string
}

/** 读取全部平台券模板；该接口返回全量数组，不做服务端分页。 */
export function listCouponTemplates(signal?: AbortSignal): Promise<CouponTemplate[]> {
  return apiRequest<CouponTemplate[]>('/coupons/admin/templates', { signal })
}

/** 创建草稿；创建后不会自动发布，学生此时不可领取。 */
export function createCouponTemplate(
  request: CouponTemplateCreateRequest,
): Promise<CouponTemplate> {
  return apiRequest<CouponTemplate>('/coupons/admin/templates', {
    method: 'POST',
    body: request,
  })
}

/** 发布草稿；领取仍受时间窗与剩余数量限制。 */
export function publishCouponTemplate(templateId: number): Promise<null> {
  return apiRequest<null>('/coupons/admin/templates/' + templateId + '/publish', {
    method: 'POST',
  })
}

/** 停止新增领取；已经领取且有效的券仍可继续使用。 */
export function stopCouponClaims(templateId: number): Promise<null> {
  return apiRequest<null>('/coupons/admin/templates/' + templateId + '/stop-claims', {
    method: 'POST',
  })
}

/** 停止使用：停止新锁券并撤销尚未锁定的用户券，已锁定订单不受影响。 */
export function stopCouponUse(templateId: number): Promise<null> {
  return apiRequest<null>('/coupons/admin/templates/' + templateId + '/stop-use', {
    method: 'POST',
  })
}
