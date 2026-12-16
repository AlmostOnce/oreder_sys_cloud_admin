import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  offlineAnnouncement,
  publishAnnouncement,
  updateAnnouncement,
} from '../announcements.ts'

/**
 * 公告管理接口契约的最小用例。
 *
 * 固定列表、新建、编辑、发布、下线与删除的路径与方法，防止删除被误接到
 * 下线端点，或编辑被误发成 POST 导致新建出一条重复公告。
 */
describe('announcements api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue([])
  })

  it('读取全部公告', async () => {
    await listAnnouncements()
    expect(request).toHaveBeenCalledWith('/products/admin/announcements', { signal: undefined })
  })

  it('新建与编辑分别使用 POST 与 PUT', async () => {
    const body = {
      title: '周末营业时间调整',
      content: '周六提前半小时闭店。',
      startAt: '2026-12-06T00:00',
      endAt: null,
    }
    request.mockResolvedValue({ announcementId: 1 })
    await createAnnouncement(body)
    await updateAnnouncement(1, body)
    expect(request.mock.calls).toEqual([
      ['/products/admin/announcements', { method: 'POST', body }],
      ['/products/admin/announcements/1', { method: 'PUT', body }],
    ])
  })

  it('发布与下线使用独立动作路径', async () => {
    request.mockResolvedValue({ announcementId: 1 })
    await publishAnnouncement(1)
    await offlineAnnouncement(1)
    expect(request.mock.calls).toEqual([
      ['/products/admin/announcements/1/publish', { method: 'POST' }],
      ['/products/admin/announcements/1/offline', { method: 'POST' }],
    ])
  })

  it('删除公告使用 DELETE 且不带请求体', async () => {
    request.mockResolvedValue(null)
    await deleteAnnouncement(1)
    expect(request).toHaveBeenCalledWith('/products/admin/announcements/1', {
      method: 'DELETE',
    })
  })
})
