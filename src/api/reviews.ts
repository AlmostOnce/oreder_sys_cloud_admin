import { apiRequest, fetchCursorPage, type CursorPage } from './http.ts'

/**
 * 店铺评价与讨论的管理端契约。
 *
 * 职责：集中声明评价分页、评分概览、讨论分页、回复与隐藏的请求/响应类型，
 * 页面不直接拼路径，也不自行推导后端字段。
 * 边界：读取接口对登录用户开放，但隐藏与回复的实际数据范围仍由评论服务校验；
 * 这里不缓存令牌，也不在前端判断角色能不能管理某个档口。
 */

/** 评分筛选口径；后端只接受一星与五星两种筛选。 */
export type ReviewScoreFilter = 1 | 5

/** 评价讨论视图，与后端 ReviewDiscussionVO 对齐。 */
export interface ReviewDiscussion {
  discussionId: string
  /** 所属评价类型，店铺评价固定为 WINDOW_REVIEW。 */
  reviewType: string
  /** 所属评价公开标识。 */
  reviewId: string
  /** 楼层根评论标识。 */
  rootId: string
  /** 被回复评论标识；顶层评论为 null。 */
  parentId: string | null
  /** 楼层深度：1 顶层，2 回复。 */
  depth: number
  authorName: string
  authorAvatarUrl: string
  authorRole: string
  /** 是否为商家官方发言，由评论时的角色快照派生。 */
  official: boolean
  /** 被回复人展示名；顶层评论为 null。 */
  parentAuthorName: string | null
  content: string
  /** 内容版本，编辑时需原样回传；管理端只读时不使用。 */
  version: number
  createdAt: string
  updatedAt: string | null
  /** 该楼层下的可见回复数；非顶层评论为 0。 */
  replyCount: number
  /** 楼层预览回复；列表接口仅对顶层评论填充。 */
  replies: ReviewDiscussion[]
  /** 当前登录用户是否为作者，决定是否展示本人操作。 */
  mine: boolean
}

/** 店铺评价视图，与后端 WindowReviewVO 对齐。 */
export interface WindowReview {
  reviewId: string
  windowId: number
  authorName: string
  authorAvatarUrl: string
  score: number
  content: string
  images: string[]
  tags: string[]
  createdAt: string
  /** 顶层讨论数。 */
  discussionCount: number
  /** 最新若干条顶层讨论预览，最多三条。 */
  discussions: ReviewDiscussion[]
}

/** 档口评分概览，与后端 WindowRatingVO 对齐。 */
export interface WindowRating {
  reviewCount: number
  /** 无评价时为 null，不能当作 0 分展示。 */
  averageScore: number | null
}

/** 顾客侧档口摘要，与后端 WindowSummaryVO 对齐。 */
export interface BrowseWindow {
  windowId: number
  restaurantId: number
  windowCode: string
  windowName: string
  description: string | null
  sortOrder: number
  location: string | null
  imageUrl: string | null
  /** 1 营业、0 休息；旧数据可能为 null，按营业中兼容。 */
  isOpen: number | null
}

/** 评价分页筛选条件；cursor 为空表示第一页。 */
export interface ReviewPageQuery {
  cursor?: string | null
  score?: ReviewScoreFilter | null
  hasImages?: boolean
}

/**
 * 拉取指定档口的评价分页。
 *
 * 后端切换档口或评分筛选后要求重新从第一页开始；沿用旧游标会返回 400
 * “分页游标与当前筛选不匹配”，页面必须回到第一页并提示，而不是吞掉错误。
 */
export function listWindowReviews(
  windowId: number,
  query: ReviewPageQuery = {},
  signal?: AbortSignal,
): Promise<CursorPage<WindowReview>> {
  return fetchCursorPage<WindowReview>(
    '/comments/window-reviews/windows/' + windowId,
    {
      cursor: query.cursor,
      limit: 20,
      score: query.score ?? undefined,
      hasImages: query.hasImages ? 'true' : undefined,
    },
    signal,
  )
}

/** 读取指定档口的评分概览；无评价时 averageScore 为 null。 */
export function getWindowRating(windowId: number, signal?: AbortSignal): Promise<WindowRating> {
  return apiRequest<WindowRating>('/comments/window-reviews/windows/' + windowId + '/rating', {
    signal,
  })
}

/**
 * 读取全平台评价流。
 *
 * 仅总经理可用，不限定档口，按发布时间倒序跨店分页；条目仍携带 windowId，
 * 页面用已加载的档口列表把编号映射为名称。评分与带图筛选口径与档口分页一致，
 * 切换筛选后同样必须回到第一页。
 */
export function listPlatformWindowReviews(
  query: ReviewPageQuery = {},
  signal?: AbortSignal,
): Promise<CursorPage<WindowReview>> {
  return fetchCursorPage<WindowReview>(
    '/comments/window-reviews/admin/platform',
    {
      cursor: query.cursor,
      limit: 20,
      score: query.score ?? undefined,
      hasImages: query.hasImages ? 'true' : undefined,
    },
    signal,
  )
}

/**
 * 读取顾客侧启用档口列表。
 *
 * 总经理没有档口管理接口的访问权，管理端的评价、管理范围与优惠券页用它获取
 * 全平台启用中的档口；后端对该只读入口显式放行总经理，但仍只返回轻量摘要。
 * 已停用档口不在列表中，因此停用档口的评价暂不在管理端展示。
 */
export function listBrowseWindows(signal?: AbortSignal): Promise<BrowseWindow[]> {
  return apiRequest<BrowseWindow[]>('/products/windows', { signal })
}

/** 分页读取一条店铺评价下的顶层讨论。 */
export function listReviewDiscussions(
  reviewId: string,
  cursor?: string | null,
  signal?: AbortSignal,
): Promise<CursorPage<ReviewDiscussion>> {
  return fetchCursorPage<ReviewDiscussion>(
    '/comments/window-reviews/' + reviewId + '/discussions',
    { cursor, limit: 20 },
    signal,
  )
}

/**
 * 生成评论写请求的幂等键。
 *
 * 评论服务要求每次发帖带 `Idempotency-Key`，相同键重复提交只落一条；
 * 优先使用浏览器加密随机数，旧环境回退到时间戳加随机串，仍保证足够区分度。
 */
export function createDiscussionIdempotencyKey(): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  return `admin-review-${random}`
}

/**
 * 以商家身份回复一条店铺评价（发表顶层讨论）。
 *
 * 幂等键由调用方传入并在失败重试时复用，避免网络超时后重复发帖；
 * 成功后页面应重新拉取讨论列表，不使用本地假数据。
 */
export function replyToWindowReview(
  reviewId: string,
  content: string,
  idempotencyKey: string,
): Promise<ReviewDiscussion> {
  return apiRequest<ReviewDiscussion>('/comments/window-reviews/' + reviewId + '/discussions', {
    method: 'POST',
    body: { content },
    headers: { 'Idempotency-Key': idempotencyKey },
  })
}

/**
 * 隐藏一条评价讨论。
 *
 * 隐藏不可恢复：学生端与评价详情立即不再展示该内容，记录仍保留用于追责；
 * 越权与重复隐藏由评论服务分别返回 403 与幂等成功。
 */
export function hideDiscussion(discussionId: string): Promise<null> {
  return apiRequest<null>('/comments/discussions/' + discussionId + '/hide', { method: 'POST' })
}
