import { describe, expect, it } from 'vitest'

import {
  AI_CONFIG_ALLOWED_ROLES,
  CATALOG_ALLOWED_ROLES,
  CATALOG_WRITE_ALLOWED_ROLES,
  MERCHANT_NOTIFICATION_ALLOWED_ROLES,
  navigationForRole,
  navigationGroupsForRole,
  pageTitle,
  roleCanAccess,
} from '../permissions.ts'

/**
 * 方案 B 的前端权限约定。
 *
 * 前端只控制入口呈现，真正的边界是服务端逐方法 @PreAuthorize；
 * 这里钉住常量，防止把菜单写权限误放回给餐厅经理。
 */
describe('菜单权限矩阵', () => {
  it('店主与餐厅经理都能进入菜单页', () => {
    expect(roleCanAccess('STALL_MANAGER', CATALOG_ALLOWED_ROLES)).toBe(true)
    expect(roleCanAccess('RESTAURANT_MANAGER', CATALOG_ALLOWED_ROLES)).toBe(true)
    expect(roleCanAccess('GENERAL_MANAGER', CATALOG_ALLOWED_ROLES)).toBe(false)
  })

  it('菜单写权限只给档口负责人', () => {
    expect(roleCanAccess('STALL_MANAGER', CATALOG_WRITE_ALLOWED_ROLES)).toBe(true)
    expect(roleCanAccess('RESTAURANT_MANAGER', CATALOG_WRITE_ALLOWED_ROLES)).toBe(false)
    expect(roleCanAccess('GENERAL_MANAGER', CATALOG_WRITE_ALLOWED_ROLES)).toBe(false)
    expect(roleCanAccess('SYSTEM_ADMIN', CATALOG_WRITE_ALLOWED_ROLES)).toBe(false)
  })

  it('商家待办通知开关只展示给实际收件角色', () => {
    expect(roleCanAccess('STALL_MANAGER', MERCHANT_NOTIFICATION_ALLOWED_ROLES)).toBe(true)
    expect(roleCanAccess('RESTAURANT_MANAGER', MERCHANT_NOTIFICATION_ALLOWED_ROLES)).toBe(true)
    expect(roleCanAccess('GENERAL_MANAGER', MERCHANT_NOTIFICATION_ALLOWED_ROLES)).toBe(false)
    expect(roleCanAccess('SYSTEM_ADMIN', MERCHANT_NOTIFICATION_ALLOWED_ROLES)).toBe(false)
  })

  it('AI 场景与 Prompt 配置只对系统管理员开放', () => {
    expect(roleCanAccess('SYSTEM_ADMIN', AI_CONFIG_ALLOWED_ROLES)).toBe(true)
    expect(roleCanAccess('GENERAL_MANAGER', AI_CONFIG_ALLOWED_ROLES)).toBe(false)
    expect(roleCanAccess('RESTAURANT_MANAGER', AI_CONFIG_ALLOWED_ROLES)).toBe(false)
    expect(navigationForRole('SYSTEM_ADMIN').some((item) => item.name === 'ai-config')).toBe(true)
    expect(navigationForRole('GENERAL_MANAGER').some((item) => item.name === 'ai-config')).toBe(false)
    expect(pageTitle('ai-config')).toBe('AI 场景与 Prompt')
  })
})

/**
 * 总经理前端入口契约。
 *
 * 固定文档 §3.2 的业务入口数量与顺序，防止后续调整角色矩阵时把总经理的
 * 全平台评价入口静默丢掉；其他角色不应看到该入口。
 */
describe('general manager navigation', () => {
  it('保留业务入口并包含知识库', () => {
    const names = navigationForRole('GENERAL_MANAGER').map((item) => item.name)
    // 消息中心不在文档的业务入口统计内，单独排除后按文档核对。
    const businessNames = names.filter((name) => name !== 'notifications')
    // 知识库是后续新增的管理入口，总经理与系统管理员可见，因此统计从 10 调整为 11。
    expect(businessNames).toHaveLength(11)
    expect(businessNames).toEqual(
      expect.arrayContaining([
        'restaurants',
        'refunds',
        'reviews',
        'reviews-platform',
        'tickets',
        'coupons',
        'announcements',
        'ai-knowledge',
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
