import { apiRequest } from './http.ts'

/** 公告状态：0 草稿、1 已发布、2 已下线，与后端 home_announcements.status 对齐。 */
export type AnnouncementStatus = 0 | 1 | 2

/** 管理端公告列表视图，与后端 HomeAnnouncementAdminVO 对齐。 */
export interface AnnouncementAdmin {
  announcementId: number
  title: string
  content: string
  status: AnnouncementStatus
  /** 生效开始时间，后端 LocalDateTime 的 ISO 字符串。 */
  startAt: string
  /** 生效结束时间；null 表示长期有效直到手动下线。 */
  endAt: string | null
  /** 最近一次发布时间；草稿为 null。 */
  publishedAt: string | null
  createdBy: number
  updatedBy: number
  createdAt: string | null
  updatedAt: string | null
}

/** 新建与编辑共用的请求体；状态变化必须走发布/下线接口。 */
export interface AnnouncementSaveRequest {
  title: string
  content: string
  startAt: string
  endAt: string | null
}

/** 读取全部公告（含草稿与已下线），按修改时间倒序返回。 */
export function listAnnouncements(signal?: AbortSignal): Promise<AnnouncementAdmin[]> {
  return apiRequest<AnnouncementAdmin[]>('/products/admin/announcements', { signal })
}

/** 新建公告，后端固定保存为草稿。 */
export function createAnnouncement(request: AnnouncementSaveRequest): Promise<AnnouncementAdmin> {
  return apiRequest<AnnouncementAdmin>('/products/admin/announcements', {
    method: 'POST',
    body: request,
  })
}

/** 更新公告内容与生效窗口；已发布公告保存后由后端刷新发布时间。 */
export function updateAnnouncement(
  announcementId: number,
  request: AnnouncementSaveRequest,
): Promise<AnnouncementAdmin> {
  return apiRequest<AnnouncementAdmin>('/products/admin/announcements/' + announcementId, {
    method: 'PUT',
    body: request,
  })
}

/** 发布公告；开始时间未到时首页仍不会展示，到点自动生效。 */
export function publishAnnouncement(announcementId: number): Promise<AnnouncementAdmin> {
  return apiRequest<AnnouncementAdmin>(
    '/products/admin/announcements/' + announcementId + '/publish',
    { method: 'POST' },
  )
}

/**
 * 删除草稿或已下线公告。
 *
 * 发布中的公告不能直接删除，服务端返回 409，必须先下线；删除为物理删除，
 * 记录不再保留，不能通过重新发布恢复。
 */
export function deleteAnnouncement(announcementId: number): Promise<null> {
  return apiRequest<null>('/products/admin/announcements/' + announcementId, {
    method: 'DELETE',
  })
}

/** 下线公告，使其立即从学生端首页消失；记录保留，可重新发布。 */
export function offlineAnnouncement(announcementId: number): Promise<AnnouncementAdmin> {
  return apiRequest<AnnouncementAdmin>(
    '/products/admin/announcements/' + announcementId + '/offline',
    { method: 'POST' },
  )
}
