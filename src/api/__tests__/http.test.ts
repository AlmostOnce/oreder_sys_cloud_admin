import { describe, expect, it } from 'vitest'
import { ApiError } from '../../auth/errors.ts'
import { describeApiError } from '../http.ts'

/**
 * 错误文案映射的最小用例。
 *
 * 页面依赖该函数把请求异常转换成可展示中文；固定 403/404/409 的业务覆盖文案、
 * 网络错误的排查提示和未知异常兜底，避免后续调整时静默改变用户看到的说明。
 */
describe('describeApiError', () => {
  it('403 优先使用调用方覆盖文案', () => {
    const error = new ApiError('当前账号没有执行此操作的权限。', 403)
    expect(describeApiError(error, '兜底文案', { forbidden: '目标记录超出你的管理范围。' })).toBe(
      '目标记录超出你的管理范围。',
    )
    expect(describeApiError(error, '兜底文案')).toBe('当前账号没有执行此操作的权限。')
  })

  it('404 与 409 使用默认业务说明', () => {
    expect(describeApiError(new ApiError('', 404), '兜底文案')).toContain('不存在')
    expect(describeApiError(new ApiError('', 409), '兜底文案')).toContain('数据状态已变化')
  })

  it('409 优先展示后端给出的具体原因', () => {
    // 后端在 CONFLICT 上写了具体业务原因，前端不应统一替换成「数据状态已变化」。
    const error = new ApiError('该订单的这道菜已经评价', 409)
    expect(describeApiError(error, '兜底文案')).toBe('该订单的这道菜已经评价')
    // 调用方显式覆盖的优先级仍高于后端文案。
    expect(describeApiError(error, '兜底文案', { conflict: '请勿重复评价。' })).toBe(
      '请勿重复评价。',
    )
  })

  it('网络错误保留网关排查提示', () => {
    const error = new ApiError('网络连接失败，请检查网关是否已启动后重试。', 0)
    expect(describeApiError(error, '兜底文案')).toContain('网关')
  })

  it('未知异常回退到调用方兜底文案', () => {
    expect(describeApiError('boom', '兜底文案')).toBe('兜底文案')
    expect(describeApiError(new Error(''), '兜底文案')).toBe('兜底文案')
  })
})
