import { apiRequest } from './http.ts'

/**
 * 账号目录汇总。
 *
 * 由 user-service 在数据库端聚合，不再逐页拉取账号目录后本地统计；
 * 账号量增长时响应体保持常量级，也不会出现“只统计到前 2000 个账号”的失真。
 * 只在系统管理员的工作台与账号治理页使用。
 */
export interface AccountDirectorySummary {
  /** 未软删除账号总数。 */
  total: number
  active: number
  banned: number
  /** 非顾客角色数量，用于「管理角色」指标。 */
  management: number
  /** 按后端约定顺序排列的角色计数。 */
  byRole: Array<{ roleCode: string; count: number }>
  /** 最近 7 天每天新增的账号数，按日期升序。 */
  dailyNew: Array<{ date: string; count: number }>
  /** 最近 7 天每天的账号总量，用于总数卡片的迷你趋势。 */
  dailyTotal: number[]
}

/** 读取账号目录汇总；仅系统管理员可用，调用方负责展示错误。 */
export function fetchAccountDirectorySummary(
  signal?: AbortSignal,
): Promise<AccountDirectorySummary> {
  return apiRequest<AccountDirectorySummary>('/users/admin/directory/summary', { signal })
}
