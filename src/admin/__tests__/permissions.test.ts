import { describe, expect, it } from 'vitest'

import { navigationForRole, navigationGroupsForRole, pageTitle } from '../permissions.ts'

/**
 * 总经理前端入口契约。
 *
 * 固定文档 §3.2 的业务入口数量与顺序，防止后续调整角色矩阵时把总经理的
 * 全平台评价入口静默丢掉；其他角色不应看到该入口。
 */
describe('general manager navigation', () => {
  it('保留文档要求的 10 个业务入口', () => {
    const names = navigationForRole('GENERAL_MANAGER').map((item) => item.name)
    // 消息中心不在文档的业务入口统计内，单独排除后按文档核对。
    const businessNames = names.filter((name) => name !== 'notifications')
    expect(businessNames).toHaveLength(10)
    expect(businessNames).toEqual(
      expect.arrayContaining([
        'restaurants',
        'refunds',
        'reviews',
        'reviews-platform',
        'tickets',
        'coupons',
        'announcements',
        'scopes',
        'stats',
        'reports',
      ]),
    )
  })

  it('全平台评价位于平台治理分组且仅总经理可见', () => {
    const governance = navigationGroupsForRole('GENERAL_MANAGER').find(
      (group) => group.key === 'governance',
    )
    expect(governance?.items.map((item) => item.name)).toEqual([
      'restaurants',
      'refunds',
      'reviews',
      'reviews-platform',
      'tickets',
    ])
    expect(
      navigationForRole('RESTAURANT_MANAGER').some((item) => item.name === 'reviews-platform'),
    ).toBe(false)
    expect(pageTitle('reviews-platform')).toBe('全平台评价')
  })
})
