import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  bindWindowImage,
  bindWindowImages,
  listProductSpecifications,
  replaceProductSpecifications,
} from '../catalog.ts'

/**
 * 档口图片接口契约。
 *
 * 后端有两个入口：`/images` 完整替换图库（≤5 张，顺序即展示顺序），
 * `/image` 兼容旧的单图封面替换。菜单管理页的图库编辑器必须打 `/images`，
 * 否则一次只能换一张，且无法调整顺序。
 */
describe('window image api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ windowId: 7, imageFileKeys: [], imageUrls: [] })
  })

  it('完整替换图库走 PUT /images 并保持顺序', async () => {
    await bindWindowImages(7, ['aaa', 'bbb'])

    expect(request).toHaveBeenCalledWith('/products/admin/windows/7/images', {
      method: 'PUT',
      body: { fileKeys: ['aaa', 'bbb'] },
    })
  })

  it('清空图库提交空数组而不是省略字段', async () => {
    await bindWindowImages(7, [])

    expect(request).toHaveBeenCalledWith('/products/admin/windows/7/images', {
      method: 'PUT',
      body: { fileKeys: [] },
    })
  })

  it('单图封面仍走兼容入口 /image', async () => {
    await bindWindowImage(7, 'ccc')

    expect(request).toHaveBeenCalledWith('/products/admin/windows/7/image', {
      method: 'PUT',
      body: { fileKey: 'ccc' },
    })
  })
})

/**
 * 菜品规格接口契约：后端 ProductSpecificationController 路径固定为
 * /products/admin/products/{productId}/specifications，保存为 PUT 整份替换。
 */
describe('product specification api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue([])
  })

  it('读取规格走 GET 且携带取消信号', async () => {
    const controller = new AbortController()
    await listProductSpecifications(42, controller.signal)
    expect(request).toHaveBeenCalledWith('/products/admin/products/42/specifications', {
      signal: controller.signal,
    })
  })

  it('保存规格走 PUT 并原样提交整份 groups（空组表示清空）', async () => {
    const payload = { groups: [] as Array<never> }
    await replaceProductSpecifications(42, payload)
    expect(request).toHaveBeenCalledWith('/products/admin/products/42/specifications', {
      method: 'PUT',
      body: { groups: [] },
    })
  })
})
