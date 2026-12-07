<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">通知中心</h1>
      </div>
      <div class="notification-heading-actions">
        <BaseButton
          v-if="auth.profile?.roleCode === 'SYSTEM_ADMIN'"
          variant="neutral"
          @click="broadcastOpen = true"
        >
          群发站内信
        </BaseButton>
        <BaseButton
          variant="neutral"
          :loading="markingAll"
          :disabled="markingAll || items.length === 0"
          @click="markAll"
        >
          全部标为已读
        </BaseButton>
      </div>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="收到的消息">
      <TableState
        :loading="loading"
        :error="error"
        :empty="items.length === 0"
        empty-title="暂无消息"
        empty-description="收到的系统消息会显示在这里。"
        @retry="reload"
      >
        <ul class="notification-list">
          <li
            v-for="item in items"
            :key="item.notificationId"
            class="notification-item"
            :class="{ 'is-unread': !item.readAt }"
          >
            <span class="notification-item__dot" aria-hidden="true"></span>
            <div class="notification-item__body">
              <div class="notification-item__head">
                <strong>{{ item.title }}</strong>
                <time :datetime="item.createdAt">{{ formatTime(item.createdAt) }}</time>
              </div>
              <p>{{ item.content }}</p>
              <div class="notification-item__foot">
                <span class="notification-item__type">{{ typeLabel(item) }}</span>
                <button
                  v-if="canOpen(item)"
                  type="button"
                  class="notification-item__link"
                  @click="openNotification(item)"
                >
                  查看
                </button>
              </div>
            </div>
          </li>
        </ul>

        <div v-if="hasMore" class="notification-more">
          <BaseButton
            variant="neutral"
            :loading="loadingMore"
            :disabled="loadingMore"
            @click="loadMore"
          >
            加载更多
          </BaseButton>
        </div>
      </TableState>
    </section>
    <NotificationBroadcastDialog v-model:open="broadcastOpen" />
  </main>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '../../api/notifications.ts'
import { describeApiError } from '../../api/http.ts'
import {
  ORDER_QUEUE_ALLOWED_ROLES,
  REFUND_ALLOWED_ROLES,
  REPORT_QUEUE_ALLOWED_ROLES,
  REVIEW_ALLOWED_ROLES,
  roleCanAccess,
  TICKET_ALLOWED_ROLES,
  type AdminRole,
} from '../../admin/permissions.ts'
import { useAuthStore } from '../../stores/auth.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import NotificationBroadcastDialog from '../../components/NotificationBroadcastDialog.vue'
import TableState from '../../components/TableState.vue'

/**
 * 通知中心只展示当前账号收到的系统消息。
 *
 * 已读状态直接来自通知服务；点击“查看”时先标记已读再跳转，
 * 跳转目标必须仍在当前角色授权范围内，避免消息里的业务类型变成越权入口。
 */
const router = useRouter()
const auth = useAuthStore()
const items = ref<NotificationItem[]>([])
const error = ref('')
const loading = ref(false)
const loadingMore = ref(false)
const markingAll = ref(false)
/** 群发对话框显隐；入口只对系统管理员展示，服务端仍做角色门禁。 */
const broadcastOpen = ref(false)
const nextCursor = ref<string | null>(null)
const hasMore = ref(false)

/** 业务类型到侧栏路由的映射；没有映射的消息只展示内容。 */
const BIZ_ROUTES: Record<string, string> = {
  CONTENT_REPORT: 'report-queue',
  SUPPORT: 'tickets',
  ORDER: 'orders',
  COMMENT: 'reviews',
  WINDOW_REVIEW: 'reviews',
}

/** 业务类型到页面授权名单的映射；与路由 meta 使用同一组常量。 */
const BIZ_ROLES: Record<string, readonly AdminRole[]> = {
  CONTENT_REPORT: REPORT_QUEUE_ALLOWED_ROLES,
  SUPPORT: TICKET_ALLOWED_ROLES,
  ORDER: ORDER_QUEUE_ALLOWED_ROLES,
  COMMENT: REVIEW_ALLOWED_ROLES,
  WINDOW_REVIEW: REVIEW_ALLOWED_ROLES,
}

const BIZ_LABELS: Record<string, string> = {
  CONTENT_REPORT: '举报受理',
  SUPPORT: '售后工单',
  ORDER: '订单中心',
  COMMENT: '评价管理',
  WINDOW_REVIEW: '评价管理',
  MERCHANT_ORDER: '商家待办',
}

/**
 * 商家待办与顾客订单通知共用 bizType，但跳转目标按通知类型区分：
 * 新单去订单工作台，退款申请去退款审批；两者使用各自的角色矩阵。
 */
function routeFor(item: NotificationItem): string | undefined {
  if (item.bizType === 'MERCHANT_ORDER') {
    return item.type === 'MERCHANT_REFUND_PENDING' ? 'refunds' : 'orders'
  }
  return item.bizType ? BIZ_ROUTES[item.bizType] : undefined
}

/** 返回该消息跳转目标允许的角色；没有业务类型时不允许跳转。 */
function rolesFor(item: NotificationItem): readonly AdminRole[] | undefined {
  if (item.bizType === 'MERCHANT_ORDER') {
    return item.type === 'MERCHANT_REFUND_PENDING'
      ? REFUND_ALLOWED_ROLES
      : ORDER_QUEUE_ALLOWED_ROLES
  }
  return item.bizType ? BIZ_ROLES[item.bizType] : undefined
}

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

function typeLabel(item: NotificationItem): string {
  return (item.bizType && BIZ_LABELS[item.bizType]) || '系统通知'
}

function canOpen(item: NotificationItem): boolean {
  const routeName = routeFor(item)
  const allowedRoles = rolesFor(item)
  return Boolean(routeName && allowedRoles && roleCanAccess(auth.profile?.roleCode, allowedRoles))
}

/** 数据变更后通知布局刷新铃铛未读数，避免页面内已读而顶栏仍显示旧数字。 */
function notifyChanged(): void {
  window.dispatchEvent(new CustomEvent('admin-notifications-changed'))
}

async function load(reset: boolean): Promise<void> {
  if (reset) loading.value = true
  else loadingMore.value = true
  error.value = ''
  try {
    const page = await listNotifications(reset ? '' : nextCursor.value ?? '')
    items.value = reset ? page.items : [...items.value, ...page.items]
    nextCursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (reason) {
    error.value = describeApiError(reason, '消息加载失败，请稍后重试。')
    if (reset) items.value = []
  } finally {
    loading.value = false
    loadingMore.value = false
  }
}

function reload(): void {
  void load(true)
}

function loadMore(): void {
  if (!loading.value && !loadingMore.value) void load(false)
}

async function openNotification(item: NotificationItem): Promise<void> {
  if (!item.readAt) {
    try {
      await markNotificationRead(item.notificationId)
      item.readAt = new Date().toISOString()
      notifyChanged()
    } catch {
      notify('消息已读状态更新失败，请稍后重试。')
      return
    }
  }
  const routeName = routeFor(item)
  if (routeName) await router.push({ name: routeName })
}

async function markAll(): Promise<void> {
  if (markingAll.value) return
  markingAll.value = true
  try {
    await markAllNotificationsRead()
    for (const item of items.value) {
      if (!item.readAt) item.readAt = new Date().toISOString()
    }
    notifyChanged()
    notify('已全部标为已读。')
  } catch (reason) {
    notify(describeApiError(reason, '标记已读失败，请稍后重试。'))
  } finally {
    markingAll.value = false
  }
}

/** 实时推送只表示「有变化」，收到后重新拉第一页，避免把旧游标与新消息混在一起。 */
function onPushed(): void {
  void load(true)
}

onMounted(() => {
  void load(true)
  window.addEventListener('admin-notification-pushed', onPushed)
})

onUnmounted(() => {
  window.removeEventListener('admin-notification-pushed', onPushed)
})
</script>

<style scoped>
.notification-list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.notification-item {
  display: flex;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--ops-border);
  border-radius: 12px;
  background: var(--ops-surface);
}

.notification-item.is-unread {
  border-color: var(--ops-primary-soft);
  background: var(--ops-primary-soft);
}

.notification-item__dot {
  width: 7px;
  height: 7px;
  flex: none;
  margin-top: 8px;
  border-radius: 50%;
  background: transparent;
}

.notification-item.is-unread .notification-item__dot {
  background: var(--ops-danger);
}

.notification-item__body {
  min-width: 0;
  flex: 1;
}

.notification-item__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.notification-item__head strong {
  color: var(--ops-ink);
  font-size: 14px;
}

.notification-item__head time {
  flex: none;
  color: var(--ops-muted);
  font-size: 12px;
}

.notification-item p {
  margin: 6px 0 0;
  color: var(--ops-ink-secondary);
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.notification-item__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
}

.notification-item__type {
  color: var(--ops-muted);
  font-size: 12px;
}

.notification-item__link {
  border: 0;
  padding: 0;
  color: var(--ops-primary);
  background: none;
  cursor: pointer;
  font-size: 12px;
}

.notification-more {
  display: flex;
  justify-content: center;
  padding-top: 12px;
}

.notification-heading-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
