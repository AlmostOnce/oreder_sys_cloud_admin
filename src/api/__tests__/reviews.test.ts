import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  createDiscussionIdempotencyKey,
  listPlatformWindowReviews,
  listWindowReviews,
  replyToWindowReview,
} from '../reviews.ts'

/**
 * 评价接口契约的最小用例。
 *
 * 固定三件事：档口评价路径与筛选参数不能被改错；商家回复必须携带幂等键与正文；
 * 幂等键每次生成都不同，避免重试请求被后端误判为重复。
 */
describe('reviews api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
  })

  it('按档口读取评价时只传递已选择的筛选条件', async () => {
    await listWindowReviews(12, { score: 1, hasImages: true })
    expect(request).toHaveBeenCalledWith(
      '/comments/window-reviews/windows/12?limit=20&score=1&hasImages=true',
      { signal: undefined },
    )
  })

  it('未选择评分与带图时不同时传空参数', async () => {
    await listWindowReviews(7)
    const path = request.mock.calls[0]?.[0] as string
    expect(path).toBe('/comments/window-reviews/windows/7?limit=20')
  })

  it('全平台评价流走管理员路径并保留筛选与游标', async () => {
    request.mockResolvedValue({ items: [], nextCursor: null, hasMore: false })
    await listPlatformWindowReviews({ cursor: 'review-9', score: 5, hasImages: true })
    expect(request).toHaveBeenCalledWith(
      '/comments/window-reviews/admin/platform?cursor=review-9&limit=20&score=5&hasImages=true',
      { signal: undefined },
    )
  })

  it('商家回复携带幂等键与纯文本正文', async () => {
    request.mockResolvedValue({ discussionId: 'd-1' })
    await replyToWindowReview('review-1', '感谢反馈', 'key-1')
    expect(request).toHaveBeenCalledWith('/comments/window-reviews/review-1/discussions', {
      method: 'POST',
      body: { content: '感谢反馈' },
      headers: { 'Idempotency-Key': 'key-1' },
    })
  })

  it('幂等键带管理员前缀且每次不同', () => {
    const first = createDiscussionIdempotencyKey()
    const second = createDiscussionIdempotencyKey()
    expect(first.startsWith('admin-review-')).toBe(true)
    expect(first).not.toBe(second)
  })
})
