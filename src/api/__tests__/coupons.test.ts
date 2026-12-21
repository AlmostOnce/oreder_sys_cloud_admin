import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  createCouponTemplate,
  deleteCouponTemplate,
  listCouponTemplates,
  publishCouponTemplate,
  stopCouponClaims,
  stopCouponUse,
  updateCouponTemplate,
} from '../coupons.ts'

/**
 * 优惠券管理接口契约的最小用例。
 *
 * 固定模板列表、创建草稿与三种生命周期操作路径，防止发布、停止领取、
 * 停止使用被误接到同一端点而改变业务后果。
 */
describe('coupons api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue([])
  })

  it('读取平台模板列表', async () => {
    await listCouponTemplates()
    expect(request).toHaveBeenCalledWith('/coupons/admin/templates', { signal: undefined })
  })

  it('创建草稿按后端字段发送请求体', async () => {
    const body = {
      title: '满 20 减 5',
      minSpend: 20,
      discountAmount: 5,
      totalQuantity: 100,
      windowIds: [3, 8],
      claimStartAt: '2026-12-01T00:00',
      claimEndAt: '2026-12-07T23:59',
      validFrom: '2026-12-01T00:00',
      validUntil: '2026-12-31T23:59',
    }
    request.mockResolvedValue({ templateId: 1 })
    await createCouponTemplate(body)
    expect(request).toHaveBeenCalledWith('/coupons/admin/templates', {
      method: 'POST',
      body,
    })
  })

  it('编辑草稿使用 PUT 并提交完整配置', async () => {
    const body = {
      title: '满 30 减 8',
      minSpend: 30,
      discountAmount: 8,
      totalQuantity: 80,
      windowIds: [5],
      claimStartAt: '2026-12-02T00:00',
      claimEndAt: '2026-12-08T23:59',
      validFrom: '2026-12-02T00:00',
      validUntil: '2026-12-31T23:59',
    }
    request.mockResolvedValue({ templateId: 9 })
    await updateCouponTemplate(9, body)
    expect(request).toHaveBeenCalledWith('/coupons/admin/templates/9', {
      method: 'PUT',
      body,
    })
  })

  it('删除模板使用 DELETE 且不带请求体', async () => {
    request.mockResolvedValue(null)
    await deleteCouponTemplate(9)
    expect(request).toHaveBeenCalledWith('/coupons/admin/templates/9', { method: 'DELETE' })
  })

  it('发布、停止领取与停止使用分别使用独立路径', async () => {
    await publishCouponTemplate(9)
    await stopCouponClaims(9)
    await stopCouponUse(9)
    expect(request.mock.calls.map((call) => call[0])).toEqual([
      '/coupons/admin/templates/9/publish',
      '/coupons/admin/templates/9/stop-claims',
      '/coupons/admin/templates/9/stop-use',
    ])
    for (const call of request.mock.calls) {
      expect(call[1]).toEqual({ method: 'POST' })
    }
  })
})
