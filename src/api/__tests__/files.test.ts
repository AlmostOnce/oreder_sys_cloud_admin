import { describe, expect, it } from 'vitest'
import { imageUrlUsesFileKey } from '../files.ts'

/**
 * 图片对账路径比较的最小用例。
 *
 * 该函数决定“绑定结果不确定时是否已经绑定成功”，判断错误会导致误删仍被引用的图片，
 * 因此固定覆盖完整地址、相对地址、尾部斜杠与不同文件键四种情况。
 */
describe('imageUrlUsesFileKey', () => {
  it('匹配完整地址与相对地址', () => {
    expect(imageUrlUsesFileKey('http://gateway/api/files/abc123/content', 'abc123')).toBe(true)
    expect(imageUrlUsesFileKey('/api/files/abc123/content', 'abc123')).toBe(true)
    // 网关可能返回带尾部斜杠的地址，路径比较前应已去掉尾部斜杠。
    expect(imageUrlUsesFileKey('/api/files/abc123/content/', 'abc123')).toBe(true)
  })

  it('不同文件键或空值不匹配', () => {
    expect(imageUrlUsesFileKey('/api/files/other/content', 'abc123')).toBe(false)
    expect(imageUrlUsesFileKey(null, 'abc123')).toBe(false)
    expect(imageUrlUsesFileKey('/api/files/abc123/content', '')).toBe(false)
  })
})
