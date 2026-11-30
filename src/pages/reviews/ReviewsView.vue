<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">口碑与互动</p>
        <h1 id="page-title">评价管理</h1>
        <p class="ops-page-lead">{{ scopeLead }}</p>
      </div>
      <BaseButton
        variant="neutral"
        :loading="reviewsLoading"
        :disabled="reviewsLoading"
        @click="reloadReviews"
      >
        刷新评价
      </BaseButton>
    </section>

    <section class="ops-panel reviews-filter-panel" aria-label="评价筛选条件">
      <div class="reviews-filter">
        <FormField
          id="review-window"
          label="档口"
          :description="windowFieldHint"
          :error="windowsError ? '' : undefined"
        >
          <select
            id="review-window"
            v-model.number="selectedWindowId"
            class="ops-input review-window-select"
            :disabled="windowsLoading || windows.length === 0 || reviewsLoading"
            @change="onWindowChange"
          >
            <option v-if="windowsLoading" :value="0">正在读取档口…</option>
            <option v-else-if="windows.length === 0" :value="0">当前没有可选档口</option>
            <option v-for="window in windows" :key="window.windowId" :value="window.windowId">
              {{ window.windowName }}{{ window.location ? ` · ${window.location}` : '' }}
            </option>
          </select>
        </FormField>

        <fieldset class="reviews-filter__group">
          <legend>评分</legend>
          <label v-for="option in scoreOptions" :key="option.label" class="reviews-filter__radio">
            <input
              v-model="scoreFilter"
              type="radio"
              name="review-score"
              :value="option.value"
              @change="reloadReviews"
            />
            <span>{{ option.label }}</span>
          </label>
        </fieldset>

        <label class="reviews-filter__check">
          <input v-model="hasImagesOnly" type="checkbox" @change="reloadReviews" />
          <span>只看带图评价</span>
        </label>
      </div>

      <p v-if="windowsError" class="ops-inline-note" role="alert">
        {{ windowsError }}
        <BaseButton variant="quiet" @click="loadWindows">重新读取档口</BaseButton>
      </p>
    </section>

    <section
      v-if="selectedWindowId && rating"
      class="ops-panel reviews-summary"
      aria-label="档口评分概览"
    >
      <div class="reviews-summary__score">
        <span class="reviews-summary__value">{{
          rating.averageScore === null ? '—' : rating.averageScore.toFixed(1)
        }}</span>
        <span class="reviews-summary__unit">分</span>
      </div>
      <div class="reviews-summary__body">
        <p class="ops-kicker">当前档口</p>
        <h2>{{ selectedWindowName }}</h2>
        <p class="reviews-summary__meta">
          共 {{ rating.reviewCount }} 条评价；一星与五星可单独筛选，筛选后旧游标会失效并回到第一页。
        </p>
      </div>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="学生评价列表">
      <div class="ops-list-toolbar">
        <span class="ops-list-count">
          {{ selectedWindowId ? `已加载 ${reviews.length} 条评价` : '请选择档口后查看评价' }}
        </span>
        <span class="reviews-toolbar-hint">按发布时间倒序，每页最多 20 条</span>
      </div>

      <TableState
        :loading="reviewsLoading"
        :error="reviewsError"
        :empty="reviews.length === 0"
        :empty-title="emptyTitle"
        :empty-description="emptyDescription"
        @retry="reloadReviews"
      >
        <div class="review-list">
          <article
            v-for="review in reviews"
            :key="review.reviewId"
            class="review-card"
            :aria-label="`${review.authorName} 的评价`"
          >
            <header class="review-card__head">
              <span class="review-avatar" aria-hidden="true">
                <img v-if="review.authorAvatarUrl" :src="review.authorAvatarUrl" alt="" />
                <template v-else>{{ initialOf(review.authorName) }}</template>
              </span>
              <div class="review-card__identity">
                <span class="review-card__author">{{ review.authorName }}</span>
                <span class="review-card__time">{{ formatTime(review.createdAt) }}</span>
              </div>
              <span class="review-stars" role="img" :aria-label="`${review.score} 星`">
                <span
                  v-for="index in 5"
                  :key="index"
                  :class="{ 'is-on': index <= review.score }"
                  aria-hidden="true"
                  >★</span
                >
              </span>
            </header>

            <p class="review-card__content">{{ review.content || '（学生未填写文字）' }}</p>

            <ul v-if="review.images.length" class="review-images" aria-label="评价图片">
              <li v-for="(image, index) in review.images" :key="image">
                <a :href="image" target="_blank" rel="noreferrer">
                  <img :src="image" :alt="`评价图片 ${index + 1}`" loading="lazy" />
                </a>
              </li>
            </ul>

            <ul v-if="review.tags.length" class="review-tags" aria-label="评价标签">
              <li v-for="tag in review.tags" :key="tag">{{ tag }}</li>
            </ul>

            <footer class="review-card__foot">
              <BaseButton variant="quiet" @click="toggleDiscussions(review)">
                {{
                  expandedReviewId === review.reviewId
                    ? '收起讨论'
                    : `查看讨论（${review.discussionCount}）`
                }}
              </BaseButton>
            </footer>

            <section
              v-if="expandedReviewId === review.reviewId"
              class="review-discussions"
              :aria-label="`${review.authorName} 评价的讨论区`"
            >
              <p v-if="discussionsLoading" class="reviews-state" role="status">正在读取讨论…</p>
              <p
                v-else-if="discussionsError"
                class="reviews-state reviews-state--error"
                role="alert"
              >
                {{ discussionsError }}
                <BaseButton variant="quiet" @click="loadDiscussions(review.reviewId)"
                  >重试</BaseButton
                >
              </p>
              <p v-else-if="discussions.length === 0" class="reviews-state">
                这条评价还没有讨论，可以在下方以商家身份发表第一条回复。
              </p>
              <ul v-else class="discussion-list">
                <li
                  v-for="discussion in discussions"
                  :key="discussion.discussionId"
                  class="discussion-item"
                >
                  <header class="discussion-item__head">
                    <span class="discussion-item__author">{{ discussion.authorName }}</span>
                    <span v-if="discussion.official" class="discussion-badge">商家</span>
                    <span class="discussion-item__time">{{
                      formatTime(discussion.createdAt)
                    }}</span>
                  </header>
                  <p class="discussion-item__content">{{ discussion.content }}</p>

                  <ul
                    v-if="discussion.replies.length"
                    class="discussion-replies"
                    aria-label="楼层回复预览"
                  >
                    <li v-for="reply in discussion.replies" :key="reply.discussionId">
                      <span class="discussion-replies__author">
                        {{ reply.authorName }}
                        <template v-if="reply.parentAuthorName">
                          回复 {{ reply.parentAuthorName }}</template
                        >
                      </span>
                      <span v-if="reply.official" class="discussion-badge">商家</span>
                      <span class="discussion-replies__content">{{ reply.content }}</span>
                    </li>
                  </ul>
                  <p
                    v-if="discussion.replyCount > discussion.replies.length"
                    class="discussion-replies__more"
                  >
                    另有
                    {{ discussion.replyCount - discussion.replies.length }} 条回复，学生端可见。
                  </p>

                  <div class="discussion-item__actions">
                    <BaseButton variant="danger" @click="askHide(discussion)">隐藏</BaseButton>
                  </div>
                </li>
              </ul>

              <div v-if="discussionHasMore" class="review-more">
                <BaseButton
                  variant="neutral"
                  :loading="discussionsLoadingMore"
                  :disabled="discussionsLoadingMore"
                  @click="loadMoreDiscussions"
                >
                  加载更多讨论
                </BaseButton>
              </div>

              <form class="review-reply" novalidate @submit.prevent="submitReply(review)">
                <FormField
                  :id="`reply-${review.reviewId}`"
                  label="以商家身份回复"
                  description="回复会作为顶层讨论展示在学生端，最长 500 字；提交失败会保留输入。"
                  :error="replyError"
                  required
                >
                  <textarea
                    :id="`reply-${review.reviewId}`"
                    v-model="replyContent"
                    class="ops-input review-reply__input"
                    rows="3"
                    maxlength="500"
                    :disabled="replyBusy"
                    :aria-invalid="!!replyError"
                  ></textarea>
                </FormField>
                <div class="review-reply__actions">
                  <span class="review-reply__count">{{ replyContent.length }} / 500</span>
                  <BaseButton type="submit" :loading="replyBusy" :disabled="replyBusy"
                    >发表回复</BaseButton
                  >
                </div>
              </form>
            </section>
          </article>
        </div>

        <div v-if="reviewsHasMore" class="review-more">
          <BaseButton
            variant="neutral"
            :loading="reviewsLoadingMore"
            :disabled="reviewsLoadingMore"
            @click="loadMoreReviews"
          >
            加载更多评价
          </BaseButton>
        </div>
      </TableState>
    </section>

    <ConfirmDialog
      v-model:open="hideOpen"
      title="隐藏这条讨论"
      :description="hideDescription"
      confirm-label="确认隐藏"
      danger
      :loading="hideBusy"
      :error="hideError"
      @confirm="confirmHide"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { describeApiError } from '../../api/http.ts'
import { listWindows, type WindowAdmin } from '../../api/catalog.ts'
import {
  createDiscussionIdempotencyKey,
  getWindowRating,
  hideDiscussion,
  listBrowseWindows,
  listReviewDiscussions,
  listWindowReviews,
  replyToWindowReview,
  type ReviewDiscussion,
  type ReviewScoreFilter,
  type WindowRating,
  type WindowReview,
} from '../../api/reviews.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 评价管理页。
 *
 * 职责：先选择管理范围内的档口，再按评分/带图条件浏览学生评价，展开讨论区查看详情，
 * 以商家身份回复或隐藏违规讨论。
 * 权限：档口负责人、餐厅经理与总经理可进入；档口列表按角色取不同来源，
 * 隐藏与回复的实际管理范围仍由评论服务校验，前端不自行放行。
 * 分页：评价与讨论都使用游标分页；切换档口或评分筛选后必须回到第一页，
 * 后端返回“游标与当前筛选不匹配”的 400 时原样提示，不吞掉错误。
 * 写操作：回复带幂等键且提交期间禁用按钮；隐藏不可恢复，必须二次确认。
 */
const auth = useAuthStore()

/** 档口下拉选项的展示结构，抹平管理端窗口与顾客侧窗口的字段差异。 */
interface WindowOption {
  windowId: number
  windowName: string
  location: string | null
}

/** 评分筛选选项；null 表示不筛选。 */
const scoreOptions: { label: string; value: ReviewScoreFilter | null }[] = [
  { label: '全部', value: null },
  { label: '一星', value: 1 },
  { label: '五星', value: 5 },
]

const windows = ref<WindowOption[]>([])
const windowsLoading = ref(false)
const windowsError = ref('')
const selectedWindowId = ref(0)

const reviews = ref<WindowReview[]>([])
const reviewsLoading = ref(false)
const reviewsLoadingMore = ref(false)
const reviewsError = ref('')
const reviewCursor = ref<string | null>(null)
const reviewsHasMore = ref(false)
const scoreFilter = ref<ReviewScoreFilter | null>(null)
const hasImagesOnly = ref(false)

const rating = ref<WindowRating | null>(null)

/** 当前展开讨论区的评价标识；同一时间只展开一条，避免长列表重复请求。 */
const expandedReviewId = ref('')
const discussions = ref<ReviewDiscussion[]>([])
const discussionCursor = ref<string | null>(null)
const discussionHasMore = ref(false)
const discussionsLoading = ref(false)
const discussionsLoadingMore = ref(false)
const discussionsError = ref('')

const replyContent = ref('')
const replyError = ref('')
const replyBusy = ref(false)
/**
 * 每条评价复用的幂等键。
 *
 * 提交失败后保留同一个键，用户直接重试不会产生重复楼层；成功后再删除，
 * 下一次回复使用新键。
 */
const replyKeys = new Map<string, string>()

const hideOpen = ref(false)
const hideBusy = ref(false)
const hideError = ref('')
const hideTarget = ref<ReviewDiscussion | null>(null)

/** 页码请求令牌，快速切换档口或筛选时丢弃过期响应，避免旧数据覆盖新条件。 */
let reviewLoadToken = 0
/** 讨论请求令牌，切换展开的评价时丢弃上一条评价的响应。 */
let discussionLoadToken = 0

const isGeneralManager = computed(() => auth.profile?.roleCode === 'GENERAL_MANAGER')

/** 页面导语按角色说明可见范围与操作边界。 */
const scopeLead = computed(() => {
  if (isGeneralManager.value) return '查看全平台启用档口的评价，回复学生反馈并隐藏违规讨论。'
  if (auth.profile?.roleCode === 'RESTAURANT_MANAGER')
    return '查看本餐厅范围内档口的评价与讨论，回复或隐藏违规内容。'
  return '查看当前档口的评价与讨论，回复学生反馈并隐藏违规内容。'
})

/** 档口字段说明：总经理入口只能列出启用档口，需要在界面上如实说明。 */
const windowFieldHint = computed(() =>
  isGeneralManager.value
    ? '总经理入口列出全平台启用中的档口；已停用档口的评价暂不在管理端展示。'
    : '列表只包含当前账号管理范围内的档口，越权档口由评论服务拒绝操作。',
)

const selectedWindowName = computed(
  () =>
    windows.value.find((window) => window.windowId === selectedWindowId.value)?.windowName ??
    '未选择档口',
)

const emptyTitle = computed(() => (selectedWindowId.value ? '当前筛选下没有评价' : '请选择档口'))

const emptyDescription = computed(() =>
  selectedWindowId.value
    ? '可以切换评分或带图筛选，或稍后刷新再看。'
    : '评价按档口组织，选择档口后会加载该档口的学生评价。',
)

const hideDescription = computed(() => {
  if (!hideTarget.value) return ''
  const content = hideTarget.value.content.slice(0, 60)
  return `将隐藏 ${hideTarget.value.authorName} 的讨论“${content}${hideTarget.value.content.length > 60 ? '…' : ''}”。隐藏后学生端立即不再展示，当前没有恢复入口。`
})

onMounted(() => {
  void loadWindows()
})

/**
 * 读取可选档口。
 *
 * 档口负责人与餐厅经理使用管理端窗口接口，服务端按管理范围裁剪并包含已停用档口；
 * 总经理没有该接口的访问权，改用顾客侧启用档口列表（后端对该只读入口放行总经理）。
 */
async function loadWindows(): Promise<void> {
  windowsLoading.value = true
  windowsError.value = ''
  try {
    const list: (
      WindowAdmin | { windowId: number; windowName: string; location: string | null }
    )[] = isGeneralManager.value ? await listBrowseWindows() : await listWindows()
    windows.value = list.map((window) => ({
      windowId: window.windowId,
      windowName: window.windowName,
      location: window.location,
    }))
    if (
      windows.value.length &&
      !windows.value.some((window) => window.windowId === selectedWindowId.value)
    ) {
      const firstWindow = windows.value[0]
      if (firstWindow) {
        selectedWindowId.value = firstWindow.windowId
        await Promise.all([reloadReviews(), loadRating()])
      }
    }
  } catch (error) {
    windowsError.value = describeApiError(error, '档口列表加载失败，请稍后重试。')
  } finally {
    windowsLoading.value = false
  }
}

/** 切换档口后重置评价与讨论区，并重新读取评分概览。 */
function onWindowChange(): void {
  discardDiscussions()
  replyContent.value = ''
  replyError.value = ''
  void reloadReviews()
  void loadRating()
}

/**
 * 收起讨论区并让在途请求失效。
 *
 * 令牌自增后，之前发出的讨论请求即使返回也不会写回已清空的列表。
 */
function discardDiscussions(): void {
  discussionLoadToken += 1
  expandedReviewId.value = ''
  discussions.value = []
  discussionCursor.value = null
  discussionHasMore.value = false
  discussionsError.value = ''
  discussionsLoading.value = false
  discussionsLoadingMore.value = false
}

/** 读取当前档口评分概览；失败只提示，不影响评价列表本身。 */
async function loadRating(): Promise<void> {
  if (!selectedWindowId.value) {
    rating.value = null
    return
  }
  try {
    rating.value = await getWindowRating(selectedWindowId.value)
  } catch {
    rating.value = null
  }
}

/**
 * 重新拉取第一页评价。
 *
 * 筛选变化时必须丢弃旧游标；请求令牌保证快速切换时只有最后一次响应生效。
 */
async function reloadReviews(): Promise<void> {
  if (!selectedWindowId.value) return
  const windowId = selectedWindowId.value
  const token = ++reviewLoadToken
  reviewsLoading.value = true
  reviewsError.value = ''
  discardDiscussions()
  try {
    const page = await listWindowReviews(windowId, {
      score: scoreFilter.value,
      hasImages: hasImagesOnly.value,
    })
    if (token !== reviewLoadToken) return
    reviews.value = page.items
    reviewCursor.value = page.nextCursor
    reviewsHasMore.value = page.hasMore
  } catch (error) {
    if (token !== reviewLoadToken) return
    reviewsError.value = describeApiError(error, '评价加载失败，请稍后重试。', {
      conflict: '筛选条件已变化，请重新加载第一页。',
    })
  } finally {
    if (token === reviewLoadToken) reviewsLoading.value = false
  }
}

/** 按游标追加评价，并按 reviewId 去重，避免重复点击产生重复卡片。 */
async function loadMoreReviews(): Promise<void> {
  if (reviewsLoadingMore.value || !reviewCursor.value) return
  reviewsLoadingMore.value = true
  try {
    const page = await listWindowReviews(selectedWindowId.value, {
      cursor: reviewCursor.value,
      score: scoreFilter.value,
      hasImages: hasImagesOnly.value,
    })
    const known = new Set(reviews.value.map((review) => review.reviewId))
    reviews.value = [
      ...reviews.value,
      ...page.items.filter((review) => !known.has(review.reviewId)),
    ]
    reviewCursor.value = page.nextCursor
    reviewsHasMore.value = page.hasMore
  } catch (error) {
    notify(
      describeApiError(error, '加载更多评价失败，请稍后重试。', {
        conflict: '筛选条件已变化，请刷新后重试。',
      }),
      'info',
    )
  } finally {
    reviewsLoadingMore.value = false
  }
}

/** 展开或收起一条评价的讨论区；展开时立即读取第一页讨论。 */
function toggleDiscussions(review: WindowReview): void {
  if (expandedReviewId.value === review.reviewId) {
    discardDiscussions()
    replyContent.value = ''
    replyError.value = ''
    return
  }
  expandedReviewId.value = review.reviewId
  replyContent.value = ''
  replyError.value = ''
  void loadDiscussions(review.reviewId)
}

/** 读取指定评价的顶层讨论第一页；令牌保证只采用当前展开评价的响应。 */
async function loadDiscussions(reviewId: string): Promise<void> {
  const token = ++discussionLoadToken
  discussionsLoading.value = true
  discussionsError.value = ''
  discussions.value = []
  discussionCursor.value = null
  discussionHasMore.value = false
  try {
    const page = await listReviewDiscussions(reviewId)
    if (token !== discussionLoadToken) return
    discussions.value = page.items
    discussionCursor.value = page.nextCursor
    discussionHasMore.value = page.hasMore
  } catch (error) {
    if (token !== discussionLoadToken) return
    discussionsError.value = describeApiError(error, '讨论加载失败，请稍后重试。')
  } finally {
    if (token === discussionLoadToken) discussionsLoading.value = false
  }
}

/** 追加讨论分页；仍按 discussionId 去重。 */
async function loadMoreDiscussions(): Promise<void> {
  if (discussionsLoadingMore.value || !discussionCursor.value || !expandedReviewId.value) return
  const reviewId = expandedReviewId.value
  const token = discussionLoadToken
  discussionsLoadingMore.value = true
  try {
    const page = await listReviewDiscussions(reviewId, discussionCursor.value)
    if (token !== discussionLoadToken || reviewId !== expandedReviewId.value) return
    const known = new Set(discussions.value.map((item) => item.discussionId))
    discussions.value = [
      ...discussions.value,
      ...page.items.filter((item) => !known.has(item.discussionId)),
    ]
    discussionCursor.value = page.nextCursor
    discussionHasMore.value = page.hasMore
  } catch (error) {
    notify(describeApiError(error, '加载更多讨论失败，请稍后重试。'), 'info')
  } finally {
    discussionsLoadingMore.value = false
  }
}

/** 提交商家回复；成功后重新拉取讨论，避免用本地假数据拼出服务端未返回的字段。 */
async function submitReply(review: WindowReview): Promise<void> {
  if (replyBusy.value) return
  replyError.value = ''
  const content = replyContent.value.trim()
  if (!content) {
    replyError.value = '请填写回复内容。'
    return
  }
  replyBusy.value = true
  try {
    let key = replyKeys.get(review.reviewId)
    if (!key) {
      key = createDiscussionIdempotencyKey()
      replyKeys.set(review.reviewId, key)
    }
    await replyToWindowReview(review.reviewId, content, key)
    replyKeys.delete(review.reviewId)
    replyContent.value = ''
    notify('回复已发表，学生端会立即展示。')
    await loadDiscussions(review.reviewId)
  } catch (error) {
    replyError.value = describeApiError(error, '回复提交失败，请稍后重试。', {
      forbidden: '当前账号没有回复该档口评价的权限。',
      notFound: '评价不存在或已不在当前管理范围内。',
      conflict: '评论状态已变化，请刷新后重试。',
    })
  } finally {
    replyBusy.value = false
  }
}

/** 打开隐藏确认框，明确展示对象与不可恢复的影响。 */
function askHide(discussion: ReviewDiscussion): void {
  hideTarget.value = discussion
  hideError.value = ''
  hideOpen.value = true
}

/** 确认后调用隐藏接口；成功后重新拉取当前评价的讨论列表。 */
async function confirmHide(): Promise<void> {
  if (!hideTarget.value || hideBusy.value) return
  const reviewId = expandedReviewId.value
  hideBusy.value = true
  hideError.value = ''
  try {
    await hideDiscussion(hideTarget.value.discussionId)
    hideOpen.value = false
    hideTarget.value = null
    notify('讨论已隐藏，学生端立即不再展示。')
    if (reviewId) await loadDiscussions(reviewId)
  } catch (error) {
    hideError.value = describeApiError(error, '隐藏失败，请稍后重试。', {
      forbidden: '当前账号没有管理该档口评价的权限。',
      notFound: '讨论不存在或已被处理。',
      conflict: '讨论状态已变化，请关闭后刷新。',
    })
  } finally {
    hideBusy.value = false
  }
}

/** 取作者名首字符作为无头像时的占位，避免空白圆形。 */
function initialOf(name: string): string {
  return name?.trim().slice(0, 1) || '客'
}

/** 后端 LocalDateTime 无时区，按浏览器本地时间展示到分钟。 */
function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value || '—'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}
</script>

<style scoped>
/*
 * 评价页样式：筛选区沿用面板与控件变量；评价正文以卡片式排版呈现，
 * 比表格更适合长文本与图片，同时保持与现有运营端的边框、圆角和字色一致。
 */
.reviews-filter-panel {
  padding: 18px 20px;
}

.reviews-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 20px 28px;
}

.review-window-select {
  min-width: 260px;
}

.reviews-filter__group {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 0;
  padding: 0;
  border: 0;
}

.reviews-filter__group legend {
  margin-bottom: 8px;
  color: var(--ops-ink);
  font-size: 12px;
  font-weight: 500;
}

.reviews-filter__radio,
.reviews-filter__check {
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  gap: 8px;
  color: var(--ops-ink-secondary);
  font-size: 13px;
  cursor: pointer;
}

.reviews-filter__check {
  margin-bottom: 1px;
}

.reviews-summary {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 20px 24px;
}

.reviews-summary__score {
  display: flex;
  align-items: baseline;
  gap: 4px;
  color: var(--ops-primary);
}

.reviews-summary__value {
  font-family: var(--font-mono);
  font-size: 40px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  line-height: 1;
}

.reviews-summary__unit {
  font-size: 13px;
  color: var(--ops-muted);
}

.reviews-summary__body h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 17px;
  font-weight: 600;
}

.reviews-summary__meta {
  margin: 4px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.7;
}

.reviews-toolbar-hint {
  color: var(--ops-muted);
  font-size: 12px;
}

.review-list {
  display: grid;
  gap: 0;
}

.review-card {
  padding: 20px 24px;
  border-bottom: 1px solid var(--ops-border-soft);
}

.review-card:last-child {
  border-bottom: 0;
}

.review-card__head {
  display: flex;
  align-items: center;
  gap: 12px;
}

.review-avatar {
  display: inline-flex;
  width: 36px;
  height: 36px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid var(--ops-border);
  border-radius: 50%;
  color: var(--ops-ink-secondary);
  background: var(--ops-surface-sunken);
  font-size: 14px;
  font-weight: 600;
}

.review-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.review-card__identity {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 2px;
}

.review-card__author {
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.review-card__time {
  color: var(--ops-muted);
  font-size: 12px;
}

.review-stars {
  display: inline-flex;
  gap: 2px;
  color: var(--ops-border);
  font-size: 15px;
  line-height: 1;
}

.review-stars .is-on {
  color: var(--ops-warning);
}

.review-card__content {
  margin: 14px 0 0;
  color: var(--ops-ink);
  font-size: 14px;
  line-height: 1.75;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.review-images {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.review-images img {
  width: 84px;
  height: 84px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  object-fit: cover;
}

.review-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.review-tags li {
  padding: 2px 8px;
  border-radius: 999px;
  color: var(--ops-ink-secondary);
  background: var(--ops-surface-sunken);
  font-size: 12px;
}

.review-card__foot {
  display: flex;
  justify-content: flex-start;
  margin-top: 8px;
}

.review-discussions {
  margin-top: 4px;
  padding: 16px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface-sunken);
}

.reviews-state {
  margin: 0;
  color: var(--ops-muted);
  font-size: 13px;
  line-height: 1.7;
}

.reviews-state--error {
  color: var(--ops-danger);
}

.discussion-list {
  display: grid;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.discussion-item {
  padding-bottom: 14px;
  border-bottom: 1px solid var(--ops-border-soft);
}

.discussion-item:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.discussion-item__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.discussion-item__author {
  color: var(--ops-ink);
  font-size: 13px;
  font-weight: 600;
}

.discussion-item__time {
  color: var(--ops-muted);
  font-size: 12px;
}

.discussion-badge {
  padding: 1px 6px;
  border-radius: 4px;
  color: var(--ops-primary);
  background: var(--ops-primary-soft, #e6f0ea);
  font-size: 11px;
  font-weight: 500;
}

.discussion-item__content {
  margin: 6px 0 0;
  color: var(--ops-ink);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.discussion-replies {
  display: grid;
  gap: 6px;
  margin: 10px 0 0;
  padding: 10px 12px;
  border-left: 2px solid var(--ops-border);
  list-style: none;
}

.discussion-replies__author {
  margin-right: 6px;
  color: var(--ops-ink-secondary);
  font-size: 12px;
  font-weight: 500;
}

.discussion-replies__content {
  color: var(--ops-ink-secondary);
  font-size: 12px;
  line-height: 1.6;
}

.discussion-replies__more {
  margin: 6px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
}

.discussion-item__actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 6px;
}

.review-more {
  display: flex;
  justify-content: center;
  padding: 16px;
  border-top: 1px solid var(--ops-border-soft);
}

.review-reply {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--ops-border);
}

.review-reply__input {
  min-height: 80px;
  padding: 10px 12px;
  resize: vertical;
  line-height: 1.7;
}

.review-reply__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
}

.review-reply__count {
  color: var(--ops-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 760px) {
  .reviews-summary {
    align-items: flex-start;
  }

  .reviews-summary__value {
    font-size: 32px;
  }

  .review-card {
    padding: 16px;
  }

  .reviews-toolbar-hint {
    display: none;
  }
}

@media (max-width: 560px) {
  .review-window-select {
    min-width: 100%;
  }

  .reviews-summary {
    flex-direction: column;
    gap: 8px;
  }
}
</style>
