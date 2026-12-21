<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">{{ platformMode ? '全平台评价' : '评价管理' }}</h1>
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

    <!--
      筛选区：档口下拉 + 评分分段 + 带图开关。
      评分与带图仍用原生 radio / checkbox，只是把输入移出视口、由旁边的胶囊承接视觉。
      这样方向键切换、空格勾选与读屏器播报的行为与改造前完全一致，
      改的只是外观；选中、悬停、聚焦三种状态都映射到那层 <span> 上。
    -->
    <section class="ops-panel reviews-filter-panel" aria-label="评价筛选条件">
      <div class="reviews-filter">
        <!--
          总经理可在“按档口”和“全平台”之间切换；其他角色没有全平台视图，不渲染这一组。
          仍用原生 radio 承载键盘与读屏，视觉由相邻胶囊承接，与评分筛选保持同一套交互。
        -->
        <fieldset v-if="isGeneralManager" class="reviews-filter__group reviews-mode">
          <legend>范围</legend>
          <label v-for="option in modeOptions" :key="option.label" class="review-pill">
            <input
              v-model="platformMode"
              type="radio"
              name="review-mode"
              :value="option.value"
              class="ops-visually-hidden"
              @change="onModeChange"
            />
            <span>{{ option.label }}</span>
          </label>
        </fieldset>

        <FormField
          v-if="!platformMode"
          id="review-window"
          label="档口"
          :error="windowsError ? '' : undefined"
        >
          <!--
            0 表示尚未选档口；加载中 / 无档口时下拉处于禁用态，
            用占位提示交代当前状态，不占用可选条目。
          -->
          <el-select
            id="review-window"
            v-model="selectedWindowId"
            class="review-window-select"
            :placeholder="
              windowsLoading
                ? '正在读取档口…'
                : windows.length === 0
                  ? '当前没有可选档口'
                  : '请选择档口'
            "
            :disabled="windowsLoading || windows.length === 0 || reviewsLoading"
            @change="onWindowChange"
          >
            <el-option
              v-for="window in windows"
              :key="window.windowId"
              :value="window.windowId"
              :label="`${window.windowName}${window.location ? ` · ${window.location}` : ''}`"
            />
          </el-select>
        </FormField>

        <fieldset class="reviews-filter__group">
          <legend>评分</legend>
          <label v-for="option in scoreOptions" :key="option.label" class="review-pill">
            <input
              v-model="scoreFilter"
              type="radio"
              name="review-score"
              :value="option.value"
              class="ops-visually-hidden"
              @change="reloadReviews"
            />
            <span>{{ option.label }}</span>
          </label>
        </fieldset>

        <label class="review-pill review-pill--check">
          <input
            v-model="hasImagesOnly"
            type="checkbox"
            class="ops-visually-hidden"
            @change="reloadReviews"
          />
          <span>只看带图评价</span>
        </label>
      </div>

      <p v-if="windowsError" class="ops-inline-note" role="alert">
        {{ windowsError }}
        <BaseButton variant="quiet" @click="loadWindows">重新读取档口</BaseButton>
      </p>
    </section>

    <!--
      评分概览：单块玻璃卡。左侧蜂蜜金图标底只做装饰，分数用墨色等宽数字，
      右侧档口名与条数承担标签职责。没有筛选档口时整块不渲染，不留空壳。
    -->
    <section
      v-if="!platformMode && selectedWindowId && rating"
      class="ops-panel reviews-summary"
      aria-label="档口评分概览"
    >
      <span class="reviews-summary__icon" aria-hidden="true">
        <svg viewBox="0 0 20 20">
          <path d="M10 3.2 12 8l5 .4-3.8 3.3 1.2 4.9L10 13.9 5.6 16.6l1.2-4.9L3 8.4 8 8Z" />
        </svg>
      </span>
      <div class="reviews-summary__score">
        <span class="reviews-summary__value">{{
          rating.averageScore === null ? '—' : rating.averageScore.toFixed(1)
        }}</span>
        <span class="reviews-summary__unit">分</span>
      </div>
      <div class="reviews-summary__body">
        <h2>{{ selectedWindowName }}</h2>
        <p class="reviews-summary__meta">共 {{ rating.reviewCount }} 条评价</p>
      </div>
    </section>

    <section class="ops-panel ops-list-panel reviews-list-panel" aria-label="学生评价列表">
      <div class="ops-list-toolbar">
        <span class="ops-list-count">
          {{
            platformMode
              ? `已加载 ${reviews.length} 条全平台评价`
              : selectedWindowId
                ? `已加载 ${reviews.length} 条评价`
                : '未选择档口'
          }}
        </span>
        <span class="reviews-toolbar-hint">每页 20 条</span>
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
                <span class="review-card__time">
                  <span v-if="platformMode" class="review-card__window">{{
                    windowNameOf(review.windowId)
                  }}</span>
                  {{ formatTime(review.createdAt) }}
                </span>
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
              <p v-else-if="discussions.length === 0" class="reviews-state">还没有讨论。</p>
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
                  description="最长 500 字。"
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
import { computed, onMounted, ref, watch } from 'vue'
import { describeApiError } from '../../api/http.ts'
import { listWindows, type WindowAdmin } from '../../api/catalog.ts'
import {
  createDiscussionIdempotencyKey,
  getWindowRating,
  hideDiscussion,
  listBrowseWindows,
  listPlatformWindowReviews,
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
const props = withDefaults(defineProps<{ platformFirst?: boolean }>(), { platformFirst: false })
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

/** 总经理可见的评价范围选项；false 按档口，true 跨档口。 */
const modeOptions: { label: string; value: boolean }[] = [
  { label: '按档口', value: false },
  { label: '全平台', value: true },
]

const windows = ref<WindowOption[]>([])
const windowsLoading = ref(false)
const windowsError = ref('')
const selectedWindowId = ref(0)
/**
 * 总经理是否使用跨档口评价流。
 *
 * 从“全平台评价”入口进入时默认开启；其他角色恒为 false，不渲染切换项。
 * 同一组件两种入口共用状态，切换后仍在当前路由内，不额外发导航请求。
 */
const platformMode = ref(props.platformFirst)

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

const selectedWindowName = computed(
  () =>
    windows.value.find((window) => window.windowId === selectedWindowId.value)?.windowName ??
    '未选择档口',
)

const emptyTitle = computed(() => {
  if (platformMode.value) return '全平台还没有符合条件的评价'
  return selectedWindowId.value ? '当前筛选下没有评价' : '请选择档口'
})

const emptyDescription = computed(() => {
  if (platformMode.value) return '换个评分或带图条件再试。'
  return selectedWindowId.value ? '换个筛选条件再试。' : '选择档口后加载评价。'
})

const hideDescription = computed(() => {
  if (!hideTarget.value) return ''
  const content = hideTarget.value.content.slice(0, 60)
  return `将隐藏 ${hideTarget.value.authorName} 的讨论“${content}${hideTarget.value.content.length > 60 ? '…' : ''}”。隐藏后学生端立即不再展示，当前没有恢复入口。`
})

onMounted(() => {
  void loadWindows()
})

/**
 * 两个入口共用同一组件：从“评价管理”切到“全平台评价”时 Vue 可能复用实例，
 * 只改 props 不会重建 ref。这里跟随入口意图重置范围，并丢弃旧档口游标，
 * 避免全平台页面继续显示上一次的档口结果。
 */
watch(
  () => props.platformFirst,
  (value) => {
    if (platformMode.value === value) return
    platformMode.value = value
    onModeChange()
  },
)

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
 * 切换“按档口 / 全平台”范围。
 *
 * 两种范围共用同一份列表与游标，必须整体清空后重新从第一页加载，避免把档口游标
 * 带到全平台接口；进入全平台时评分概览没有意义，一并清空。
 */
function onModeChange(): void {
  discardDiscussions()
  replyContent.value = ''
  replyError.value = ''
  reviews.value = []
  reviewCursor.value = null
  reviewsHasMore.value = false
  reviewsError.value = ''
  if (platformMode.value) {
    rating.value = null
    void reloadReviews()
    return
  }
  if (!selectedWindowId.value) return
  void reloadReviews()
  void loadRating()
}

/** 把评价携带的档口编号映射为名称；停用档口不在顾客侧列表中时回退为编号。 */
function windowNameOf(windowId: number): string {
  return (
    windows.value.find((window) => window.windowId === windowId)?.windowName ?? `档口 #${windowId}`
  )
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

/** 读取当前档口评分概览；全平台视图没有单一评分，直接清空。 */
async function loadRating(): Promise<void> {
  if (platformMode.value || !selectedWindowId.value) {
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
  if (!platformMode.value && !selectedWindowId.value) return
  const windowId = selectedWindowId.value
  const token = ++reviewLoadToken
  reviewsLoading.value = true
  reviewsError.value = ''
  discardDiscussions()
  try {
    const page = platformMode.value
      ? await listPlatformWindowReviews({
          score: scoreFilter.value,
          hasImages: hasImagesOnly.value,
        })
      : await listWindowReviews(windowId, {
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
    const page = platformMode.value
      ? await listPlatformWindowReviews({
          cursor: reviewCursor.value,
          score: scoreFilter.value,
          hasImages: hasImagesOnly.value,
        })
      : await listWindowReviews(selectedWindowId.value, {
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
 * 评价页样式：只补本页特有的三块版面——筛选胶囊、评分概览、评价卡片流。
 * 面板、工具栏、表格状态、按钮与表单控件全部复用 operations.css 的公共类，
 * 这里出现的颜色、圆角、阴影与时长一律引用 --ops-* 令牌，不新增色值。
 *
 * 版面顺序：筛选 → 评分概览 → 卡片列表。公共 .ops-page 不带段落间距，
 * 因此块与块之间由本页统一给 16px，否则三块玻璃面板会贴在一起。
 */

/* 筛选面板内边距比列表面板略小：它只有一行控件，留太多会显得空。 */
.reviews-filter-panel {
  padding: 14px 16px;
}

/* 面板内的提示条紧跟在筛选行之后，负外边距会让它贴到控件上。 */
.reviews-filter-panel .ops-inline-note {
  margin: 12px 0 0;
}

.reviews-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 14px 20px;
}

/* 组件库下拉默认撑满一行，这里定宽收在筛选条左端，窄屏再放开。 */
.review-window-select {
  width: 300px;
}

.review-window-select :deep(.el-select__wrapper) {
  min-height: 38px;
}

.reviews-filter__group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  border: 0;
}

/* legend 与 FormField 的 label 保持同一行高，否则两个筛选条件会差半个字的高度。 */
.reviews-filter__group legend {
  margin-bottom: 8px;
  padding: 0;
  color: var(--ops-ink-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}

/*
 * 分段胶囊：label 只负责承载原生输入，视觉全部挂在 span 上。
 * 胶囊高度对齐 .ops-input 的 38px，这样评分组、带图开关与档口下拉的底边在同一条线上。
 */
.review-pill {
  display: inline-flex;
  cursor: pointer;
}

.review-pill span {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  padding: 0 14px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink-secondary);
  background: var(--ops-glass);
  font-size: 13px;
  line-height: 1;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.review-pill:hover span {
  border-color: var(--ops-border-strong);
  background: var(--ops-surface);
}

/* 按下回缩只作用于胶囊本身，不动外层布局，筛选行不会因为点一下而抖宽。 */
.review-pill:active span {
  transform: scale(0.97);
}

/*
 * 选中态用蜂蜜金软底而不是主色实底：它表达的是「当前筛选」而非「主操作」，
 * 用实底会和旁边的检索按钮抢同一种强调等级。
 */
.review-pill input:checked + span {
  border-color: var(--ops-honey-line);
  color: var(--ops-primary);
  background: var(--ops-honey-soft);
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
  font-weight: 500;
}

/* 原生控件已移出视口，键盘焦点必须转移到胶囊上，否则 Tab 过来看不到位置。 */
.review-pill input:focus-visible + span {
  border-color: var(--ops-primary);
  box-shadow: var(--ops-focus-ring-inset);
}

/* 带图开关没有 legend，单独一颗胶囊浮在筛选行右侧；文字不允许折行撑高胶囊。 */
.review-pill--check span {
  white-space: nowrap;
}

/*
 * 评分概览：单块玻璃卡。左侧蜂蜜金图标底只做装饰，分数用墨色等宽数字，
 * 右侧档口名与条数承担标签职责。
 * 结构只有「一个数 + 一句说明」，套 .ops-stat-grid 会撑出空列，所以按统计卡的规格
 * （12px 圆角、白玻璃、蜂蜜金图标底、--ops-ink 数值、--ops-muted 标签）在此单独实现。
 */
.reviews-summary {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 16px;
  padding: 18px 20px;
}

.reviews-summary__icon {
  display: grid;
  width: 44px;
  height: 44px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: var(--ops-radius-card);
  color: var(--ops-honey-strong);
  background: linear-gradient(150deg, var(--ops-surface), var(--ops-honey-soft));
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
}

.reviews-summary__icon svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.reviews-summary__score {
  display: flex;
  align-items: baseline;
  gap: 4px;
  color: var(--ops-ink);
}

.reviews-summary__value {
  font-family: var(--font-mono);
  font-size: 34px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1;
}

.reviews-summary__unit {
  color: var(--ops-muted);
  font-size: 13px;
}

.reviews-summary__body h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 15px;
  font-weight: 600;
}

.reviews-summary__meta {
  margin: 4px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
}

.reviews-list-panel {
  margin-top: 16px;
}

.reviews-toolbar-hint {
  color: var(--ops-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

/*
 * 卡片流：间距由 gap 统一给，卡片之间不再依赖分隔线。
 * 卡片是磨砂白纸，靠内层白色高光与低一档阴影浮起，不用加深边框来分层。
 */
.review-list {
  display: grid;
  gap: 12px;
  padding: 16px;
}

.review-card {
  padding: 18px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-card);
  background: linear-gradient(170deg, var(--ops-glass-strong), var(--ops-glass));
  box-shadow: var(--ops-shadow-panel);
  transition:
    box-shadow var(--ops-dur-base) var(--ops-ease),
    transform var(--ops-dur-base) var(--ops-ease);
}

/* 悬停只上浮 2px 并换一档阴影；卡片内含输入框，位移量刻意控制在 2px 以内。 */
.review-card:hover {
  box-shadow: var(--ops-shadow-hover);
  transform: translateY(-2px);
}

.review-card__head {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 头像底用蜂蜜金渐变为无头像的占位字提供暖底，不再加载任何真实图片兜底。 */
.review-avatar {
  display: inline-flex;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  color: var(--ops-primary);
  background: linear-gradient(150deg, var(--ops-surface), var(--ops-honey-soft));
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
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
  font-variant-numeric: tabular-nums;
}

/* 全平台视图在时间前标出所属档口，用中性信息胶囊，不参与状态语义。 */
.review-card__window {
  margin-right: 6px;
  padding: 1px 7px;
  border-radius: var(--ops-radius-pill);
  color: var(--ops-ink-secondary);
  background: var(--ops-info-soft);
  font-size: 11px;
}

/* 星级属于「数据」语义，亮星走蜂蜜金；未点亮的是分隔线色，整行不会出现第三种强调色。 */
.review-stars {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 2px;
  color: var(--ops-border);
  font-size: 15px;
  letter-spacing: 0.02em;
  line-height: 1;
}

.review-stars .is-on {
  color: var(--ops-honey);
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

.review-images a {
  display: block;
  overflow: hidden;
  border-radius: var(--ops-radius-control);
}

.review-images img {
  display: block;
  width: 84px;
  height: 84px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-control);
  object-fit: cover;
  transition: transform var(--ops-dur-base) var(--ops-ease);
}

/* 缩略图悬停时轻微放大，提示可点开原图；只动 transform，不改变缩略图占位尺寸。 */
.review-images a:hover img,
.review-images a:focus-visible img {
  transform: scale(1.04);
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
  padding: 2px 9px;
  border-radius: var(--ops-radius-pill);
  color: var(--ops-ink-secondary);
  background: var(--ops-info-soft);
  font-size: 11.5px;
  line-height: 1.6;
}

.review-card__foot {
  display: flex;
  justify-content: flex-start;
  margin-top: 10px;
}

/*
 * 讨论区：嵌在评价卡里的下沉面。底色比卡片深半度（sunken），
 * 用 12px 圆角与卡片形成「卡中有块」的层级，而不是再叠一层浮起的阴影。
 */
.review-discussions {
  margin-top: 6px;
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
  font-variant-numeric: tabular-nums;
}

/* 商家标记是身份标签而不是状态：用蜂蜜金软底胶囊，与 .ops-status 的语义色分开。 */
.discussion-badge {
  padding: 1px 8px;
  border-radius: var(--ops-radius-pill);
  color: var(--ops-primary);
  background: var(--ops-honey-soft);
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.6;
}

.discussion-item__content {
  margin: 6px 0 0;
  color: var(--ops-ink);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 楼层回复：白玻璃小卡 + 左侧蜂蜜金细线，表示「属于上一条讨论」而不是并列。 */
.discussion-replies {
  display: grid;
  gap: 6px;
  margin: 10px 0 0;
  padding: 10px 12px;
  border: 1px solid var(--ops-glass-border);
  border-left: 2px solid var(--ops-honey-line);
  border-radius: var(--ops-radius-control);
  background: var(--ops-glass);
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

/*
 * 「加载更多」在两个位置复用：评价流末尾与讨论流末尾。
 * 评价流那处没有卡片底，所以补齐列表左右内边距；讨论流那处在卡片内部，覆盖为无边距。
 */
.review-more {
  display: flex;
  justify-content: center;
  padding: 0 16px 16px;
}

.review-discussions .review-more {
  padding: 12px 0 0;
}

.review-reply {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--ops-border-soft);
}

.review-reply__input {
  min-height: 84px;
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
    font-size: 28px;
  }

  .review-list {
    padding: 12px;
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
    width: 100%;
  }

  .reviews-summary {
    flex-wrap: wrap;
    gap: 12px;
  }
}

/* 减少动态：卡片上浮、胶囊回缩与缩略图放大全部取消，只保留颜色与阴影变化。 */
@media (prefers-reduced-motion: reduce) {
  .review-card {
    transition-property: box-shadow;
  }

  .review-card:hover {
    transform: none;
  }

  .review-pill:active span {
    transform: none;
  }

  .review-images a:hover img,
  .review-images a:focus-visible img {
    transform: none;
  }
}
</style>
