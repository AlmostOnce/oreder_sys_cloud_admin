import { describe, expect, it } from 'vitest'
import {
  CATALOG_ALLOWED_ROLES,
  CATALOG_WRITE_ALLOWED_ROLES,
  MERCHANT_NOTIFICATION_ALLOWED_ROLES,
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
})
