<template>
  <div class="operations-theme" @keydown="onNavigationKeydown">
    <button
      v-if="navigationOpen"
      class="ops-mobile-scrim"
      type="button"
      aria-label="关闭导航菜单"
      @click="closeNavigation"
    ></button>

    <aside
      id="admin-navigation"
      ref="sidebarElement"
      class="ops-sidebar"
      :class="{ 'is-open': navigationOpen }"
      aria-label="主导航"
    >
      <RouterLink class="ops-brand" :to="{ name: 'home' }">
        <span class="ops-brand__mark" aria-hidden="true">
          <svg viewBox="0 0 20 20">
            <path d="M3.6 9h12.8a6.4 6.4 0 0 1-12.8 0Z" />
            <path d="M7.4 3.4c-.9 1-.9 1.9 0 2.9M12.6 3.4c-.9 1-.9 1.9 0 2.9" />
          </svg>
        </span>
        <span class="ops-brand__copy">点滴食光<small>运营管理端</small></span>
      </RouterLink>

      <!--
        导航不再按「分组标题 + 子项」铺开：效果图是一列平铺入口，
        分组顺序仍由角色矩阵决定，但标题不进入视觉界面，避免读成若依式菜单树。
      -->
      <nav class="ops-navigation" aria-label="运营管理">
        <RouterLink
          v-for="item in navigationItems"
          :key="item.name"
          class="ops-nav-link"
          :to="{ name: item.name }"
          :class="{
            'is-active':
              item.name === route.name ||
              (route.name === 'window-catalog' && item.name === 'windows'),
          }"
        >
          <svg class="ops-nav-link__icon" viewBox="0 0 20 20" aria-hidden="true">
            <path v-for="path in navIcon(item.name)" :key="path" :d="path" />
          </svg>
          <span>{{ item.label }}</span>
          <span
            v-if="todoBadge(item.name) > 0"
            class="ops-nav-badge"
            :aria-label="`待办 ${todoBadge(item.name)} 条`"
          >
            {{ todoBadge(item.name) > 99 ? '99+' : todoBadge(item.name) }}
          </span>
        </RouterLink>
      </nav>

      <!-- 侧栏底部账号卡：与效果图一致，只做身份提示，注销仍走顶栏账号菜单。 -->
      <div class="ops-sidebar-account">
        <span class="ops-avatar ops-avatar--honey" aria-hidden="true">{{ avatarInitial }}</span>
        <span class="ops-sidebar-account__copy">
          <strong>{{ auth.profile?.username || '管理员' }}</strong>
          <small>{{ roleName }}</small>
        </span>
        <span class="ops-sidebar-account__edition">内部系统</span>
      </div>
    </aside>

    <div class="ops-shell" :inert="navigationOpen">
      <header class="ops-topbar">
        <button
          ref="navigationButton"
          class="ops-menu-trigger"
          type="button"
          :aria-expanded="navigationOpen"
          aria-controls="admin-navigation"
          @click="toggleNavigation"
        >
          <span class="ops-menu-trigger__glyph" aria-hidden="true"><i></i><i></i></span>
          <span class="ops-visually-hidden">{{ navigationOpen ? '关闭导航' : '打开导航' }}</span>
        </button>

        <div class="ops-topbar__context">
          <span v-if="breadcrumbGroup" class="ops-topbar__group">{{ breadcrumbGroup }}</span>
          <span class="ops-topbar__title">{{ title }}</span>
        </div>

        <!--
          全局搜索只检索当前角色可进入的页面，不伪造后端数据检索。
          输入时在下方浮出结果，回车打开第一条，Esc 关闭。
        -->
        <div class="ops-global-search" :class="{ 'is-open': searchOpen }">
          <svg class="ops-global-search__icon" viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="9" cy="9" r="5.2" />
            <path d="m13 13 3.4 3.4" />
          </svg>
          <input
            ref="searchInput"
            v-model="searchKeyword"
            type="search"
            placeholder="搜索功能"
            autocomplete="off"
            aria-label="搜索功能"
            :aria-expanded="searchOpen"
            aria-controls="global-search-results"
            @focus="searchFocused = true"
            @blur="onSearchBlur"
            @keydown.enter.prevent="openFirstSearchResult"
            @keydown.down.prevent="focusFirstSearchResult"
            @keydown.esc.prevent="closeSearch"
          />
          <span v-if="searchKeyword" class="ops-global-search__hint">回车打开</span>

          <div
            v-if="searchOpen"
            id="global-search-results"
            class="ops-search-results"
            role="listbox"
            aria-label="功能搜索结果"
          >
            <button
              v-for="item in searchResults"
              :key="item.name"
              type="button"
              role="option"
              class="ops-search-result"
              @mousedown.prevent="openSearchResult(item)"
            >
              <span class="ops-search-result__icon" aria-hidden="true">
                <svg viewBox="0 0 20 20">
                  <path v-for="path in navIcon(item.name)" :key="path" :d="path" />
                </svg>
              </span>
              <span class="ops-search-result__copy">
                <strong>{{ item.label }}</strong>
                <small>{{ item.description }}</small>
              </span>
              <svg class="ops-search-result__arrow" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" />
              </svg>
            </button>
            <p v-if="searchResults.length === 0" class="ops-search-results__empty">
              没有匹配的功能
            </p>
          </div>
        </div>

        <div class="ops-topbar__actions">
          <!-- 全屏只切换浏览器全屏状态，不改布局尺寸；Esc 退出时由 fullscreenchange 回写图标。 -->
          <button
            class="ops-icon-button"
            type="button"
            :aria-label="isFullscreen ? '退出全屏' : '进入全屏'"
            :title="isFullscreen ? '退出全屏' : '进入全屏'"
            :aria-pressed="isFullscreen"
            @click="toggleFullscreen"
          >
            <svg v-if="isFullscreen" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3.5 7.5h4v-4M16.5 7.5h-4v-4M3.5 12.5h4v4M16.5 12.5h-4v4" />
            </svg>
            <svg v-else viewBox="0 0 20 20" aria-hidden="true">
              <path d="M7.5 3.5h-4v4M12.5 3.5h4v4M7.5 16.5h-4v-4M16.5 12.5v4h-4" />
            </svg>
          </button>

          <div class="ops-theme">
            <button
              class="ops-icon-button"
              type="button"
              :aria-label="`主题：${currentThemeLabel}`"
              :title="`主题：${currentThemeLabel}`"
              :aria-expanded="themeOpen"
              aria-controls="theme-panel"
              @click="themeOpen = !themeOpen"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path
                  d="M10 3.2a6.8 6.8 0 1 0 0 13.6h1.1a1.8 1.8 0 0 0 0-3.6h-.9a1.8 1.8 0 0 1 0-3.6h2.1a4.4 4.4 0 0 0 4.4-4.4 6.8 6.8 0 0 0-6.7-2Z"
                />
                <path d="M6.7 7.7h.01M9.5 6.3h.01M12.5 7.3h.01" />
              </svg>
            </button>
            <div v-if="themeOpen" id="theme-panel" class="ops-theme-panel">
              <span class="ops-theme-panel__title">主题</span>
              <button
                v-for="theme in ADMIN_THEMES"
                :key="theme.id"
                class="ops-theme-option"
                :class="{ 'is-active': currentTheme === theme.id }"
                type="button"
                :aria-pressed="currentTheme === theme.id"
                @click="selectTheme(theme.id)"
              >
                <span
                  class="ops-theme-option__swatch"
                  :style="{ background: theme.swatch }"
                  aria-hidden="true"
                ></span>
                <span>{{ theme.label }}</span>
                <svg
                  v-if="currentTheme === theme.id"
                  class="ops-theme-option__check"
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                >
                  <path d="M4 10.5 8 14.5 16 6" />
                </svg>
              </button>
            </div>
          </div>

          <div class="ops-notice">
            <button
              class="ops-icon-button"
              type="button"
              aria-label="通知中心"
              :aria-expanded="noticeOpen"
              aria-controls="notice-panel"
              @click="toggleNotifications"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M5.5 8a4.5 4.5 0 0 1 9 0v3.2l1.3 2.1H4.2L5.5 11.2Z" />
                <path d="M8.4 16a1.7 1.7 0 0 0 3.2 0" />
              </svg>
              <span v-if="unreadCount > 0" class="ops-notice-badge">
                {{ unreadCount > 99 ? '99+' : unreadCount }}
              </span>
            </button>
            <div v-if="noticeOpen" id="notice-panel" class="ops-notice-panel">
              <div class="ops-notice-panel__head">
                <span class="ops-notice-panel__title">通知中心</span>
                <RouterLink :to="{ name: 'notifications' }" @click="noticeOpen = false">
                  查看全部
                </RouterLink>
              </div>
              <p v-if="notificationLoading" class="ops-notice-panel__empty">正在加载消息…</p>
              <p v-else-if="notificationError" class="ops-notice-panel__empty" role="alert">
                {{ notificationError }}
              </p>
              <template v-else>
                <button
                  v-for="item in recentNotifications"
                  :key="item.notificationId"
                  type="button"
                  class="ops-notice-item"
                  @click="openRecentNotification(item)"
                >
                  <span
                    class="ops-notice-recent__dot"
                    :class="{ 'is-unread': !item.readAt }"
                  ></span>
                  <span class="ops-notice-recent__copy">
                    <strong>{{ item.title }}</strong>
                    <small>{{ item.content }}</small>
                  </span>
                  <time :datetime="item.createdAt">{{ formatShortTime(item.createdAt) }}</time>
                </button>
                <p v-if="recentNotifications.length === 0" class="ops-notice-panel__empty">
                  暂无消息
                </p>
              </template>
            </div>
          </div>

          <!--
            设置入口收纳低频的账号级设置（当前只有通知设置），
            避免每加一类设置就在业务页头多一个按钮。
          -->
          <div class="ops-settings">
            <button
              class="ops-icon-button"
              type="button"
              aria-label="设置"
              title="设置"
              :aria-expanded="settingsOpen"
              aria-controls="settings-panel"
              @click="settingsOpen = !settingsOpen"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3.5 6.5h13M3.5 13.5h13" />
                <circle cx="7.8" cy="6.5" r="1.7" />
                <circle cx="12.2" cy="13.5" r="1.7" />
              </svg>
            </button>
            <div v-if="settingsOpen" id="settings-panel" class="ops-settings-panel">
              <span class="ops-settings-panel__title">设置</span>
              <button type="button" class="ops-settings-item" @click="openPreferenceDialog">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M5.5 8a4.5 4.5 0 0 1 9 0v3.2l1.3 2.1H4.2L5.5 11.2Z" />
                  <path d="M8.4 16a1.7 1.7 0 0 0 3.2 0" />
                </svg>
                <span class="ops-settings-item__copy">
                  <strong>通知设置</strong>
                  <small>选择接收哪些提醒</small>
                </span>
              </button>
            </div>
          </div>

          <div class="ops-account">
            <button
              class="ops-account__trigger"
              type="button"
              :aria-expanded="accountMenuOpen"
              aria-controls="account-menu"
              @click="accountMenuOpen = !accountMenuOpen"
            >
              <span class="ops-avatar ops-avatar--honey" aria-hidden="true">{{
                avatarInitial
              }}</span>
              <span class="ops-account__identity">
                <strong>{{ auth.profile?.username || '管理员' }}</strong>
                <small>{{ roleName }}</small>
              </span>
              <span class="ops-account__chevron" aria-hidden="true"></span>
            </button>
            <div v-if="accountMenuOpen" id="account-menu" class="ops-account-menu">
              <div class="ops-account-menu__identity">
                <strong>{{ auth.profile?.username || '管理员' }}</strong>
                <span>{{ roleName }} · {{ auth.profile?.userNo || '—' }}</span>
              </div>
              <p v-if="auth.errorMessage" class="ops-account-menu__error" role="alert">
                {{ auth.errorMessage }}
              </p>
              <BaseButton variant="quiet" :loading="copyingToken" @click="copyAccessToken">
                复制登录 Token
              </BaseButton>
              <BaseButton variant="quiet" @click="openNicknameDialog">修改昵称</BaseButton>
              <BaseButton variant="quiet" @click="openPasswordDialog">修改密码</BaseButton>
              <BaseButton variant="quiet" :loading="auth.busy" @click="logout">
                退出登录
              </BaseButton>
            </div>
          </div>
        </div>
      </header>

      <RouterView />
    </div>

    <!-- 管理员自助资料：昵称只影响展示，密码修改成功后旧令牌立即失效。 -->
    <dialog ref="nicknameDialog" class="ops-dialog" @cancel="closeNicknameDialog">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitNickname">
        <div class="ops-dialog__header">
          <h2>修改昵称</h2>
          <p>昵称只用于管理端显示，登录仍使用用户号或邮箱。</p>
        </div>

        <p v-if="nicknameError" class="ops-alert ops-alert--error" role="alert">
          {{ nicknameError }}
        </p>

        <FormField id="nickname-input" label="昵称" required>
          <input
            id="nickname-input"
            v-model="nicknameDraft"
            class="ops-input"
            type="text"
            maxlength="64"
            autocomplete="nickname"
            :disabled="nicknameBusy"
          />
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton
            variant="neutral"
            type="button"
            :disabled="nicknameBusy"
            @click="closeNicknameDialog"
          >
            取消
          </BaseButton>
          <BaseButton type="submit" :loading="nicknameBusy" :disabled="nicknameBusy">
            保存
          </BaseButton>
        </div>
      </form>
    </dialog>

    <dialog ref="passwordDialog" class="ops-dialog" @cancel="closePasswordDialog">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitPassword">
        <div class="ops-dialog__header">
          <h2>修改密码</h2>
          <p>修改后所有设备需要重新登录。</p>
        </div>

        <p v-if="passwordError" class="ops-alert ops-alert--error" role="alert">
          {{ passwordError }}
        </p>

        <FormField id="password-current" label="当前密码" required>
          <input
            id="password-current"
            v-model="passwordDraft.current"
            class="ops-input"
            type="password"
            maxlength="64"
            autocomplete="current-password"
            :disabled="passwordBusy"
          />
        </FormField>

        <FormField id="password-new" label="新密码" required>
          <input
            id="password-new"
            v-model="passwordDraft.next"
            class="ops-input"
            type="password"
            maxlength="64"
            autocomplete="new-password"
            :disabled="passwordBusy"
          />
        </FormField>

        <FormField id="password-confirm" label="确认新密码" required>
          <input
            id="password-confirm"
            v-model="passwordDraft.confirm"
            class="ops-input"
            type="password"
            maxlength="64"
            autocomplete="new-password"
            :disabled="passwordBusy"
          />
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton
            variant="neutral"
            type="button"
            :disabled="passwordBusy"
            @click="closePasswordDialog"
          >
            取消
          </BaseButton>
          <BaseButton type="submit" :loading="passwordBusy" :disabled="passwordBusy">
            修改密码
          </BaseButton>
        </div>
      </form>
    </dialog>

    <NotificationPreferenceDialog v-model:open="preferenceOpen" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import {
  navigationGroupsForRole,
  pageTitle,
  type AdminNavigationItem,
} from '../admin/permissions.ts'
import {
  ADMIN_THEMES,
  applyAdminTheme,
  getStoredAdminTheme,
  type AdminTheme,
} from '../admin/theme.ts'
import { notify } from '../admin/feedback.ts'
import { describeApiError } from '../api/http.ts'
import { fetchOrderQueueSummary } from '../api/order-admin.ts'
import { fetchRefundQueueSummary } from '../api/orders.ts'
import { fetchReportSummary } from '../api/contentReports.ts'
import {
  fetchUnreadNotificationCount,
  listNotifications,
  markNotificationRead,
  type NotificationItem,
} from '../api/notifications.ts'
import { roleLabel } from '../auth/policy.ts'
import { authSession } from '../auth/runtime.ts'
import { createNotificationSocketClient } from '../realtime/notificationSocket.ts'
import { useAuthStore } from '../stores/auth.ts'
import { changeOwnPassword, updateOwnNickname } from '../api/profile.ts'
import BaseButton from '../components/BaseButton.vue'
import FormField from '../components/FormField.vue'
import NotificationPreferenceDialog from '../components/NotificationPreferenceDialog.vue'

/**
 * 管理端布局壳：整高米色侧栏 + 顶部搜索/待办/账号。
 *
 * 职责：只负责导航展示、全局功能搜索与移动端开合，不做判权；
 * 入口由 permissions.ts 的角色矩阵派生，服务端仍逐接口校验数据范围。
 * 与上一版的关键差异：不再渲染横向页签栏，侧栏也不按分组标题展开，
 * 结构对齐效果图的「一列导航 + 单一顶栏 + 内容区」。
 */
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

/**
 * 当前账号的共享通知连接。
 *
 * <p>服务端推送的 notification.changed 只代表「通知集合有变化」：这里转成两个
 * 页面事件，一个刷新未读与最近消息，一个刷新订单/退款待办。具体数据仍由各页面
 * 通过 HTTP 读取，WebSocket 断开不会影响主流程。</p>
 */
const notificationSocket = createNotificationSocketClient({
  onChanged: () => {
    window.dispatchEvent(new CustomEvent('admin-notification-pushed'))
    window.dispatchEvent(new CustomEvent('admin-todo-changed'))
  },
})
/** 移动端侧栏是否展开；桌面端常驻显示，不读取该状态。 */
const navigationOpen = ref(false)
/** 顶栏账号下拉是否展开，切换路由时自动收起。 */
const accountMenuOpen = ref(false)
/** 复制登录 Token 进行中；为 true 时禁用按钮，避免并发重复复制。 */
const copyingToken = ref(false)
/** 待办入口浮层是否展开，与账号菜单互不联动。 */
const noticeOpen = ref(false)
/** 主题选择浮层是否展开；选中后立即收起。 */
const themeOpen = ref(false)
/** 顶栏设置浮层是否展开；设置项打开对话框后自动收起。 */
const settingsOpen = ref(false)
/** 通知设置对话框显隐；由顶栏设置入口打开，页面内不再单独放入口。 */
const preferenceOpen = ref(false)
/** 修改昵称对话框及其草稿、提交状态与错误文案。 */
const nicknameDialog = ref<HTMLDialogElement | null>(null)
const nicknameDraft = ref('')
const nicknameBusy = ref(false)
const nicknameError = ref('')
/** 修改密码对话框及三项输入；错误文案只在当前对话框内展示。 */
const passwordDialog = ref<HTMLDialogElement | null>(null)
const passwordDraft = ref({ current: '', next: '', confirm: '' })
const passwordBusy = ref(false)
const passwordError = ref('')
/** 当前主题；启动时已由 main.ts 写到根节点，这里只保留选择器的选中态。 */
const currentTheme = ref<AdminTheme>(getStoredAdminTheme())
/** 当前主题名，用于按钮的无障碍标签与悬停提示。 */
const currentThemeLabel = computed(
  () => ADMIN_THEMES.find((theme) => theme.id === currentTheme.value)?.label ?? '',
)
/** 浏览器是否允许全屏；iframe 或旧浏览器会禁用该能力。 */
const fullscreenSupported = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled)
/** 当前是否处于全屏；由 fullscreenchange 同步，用户按 Esc 退出时也能更新图标。 */
const isFullscreen = ref(false)
/** 全局搜索输入值；空值时结果浮层收起。 */
const searchKeyword = ref('')
/** 搜索框是否持有焦点；失焦后稍作延迟再收起，保证结果按钮可点。 */
const searchFocused = ref(false)
const searchInput = ref<HTMLInputElement | null>(null)
/** 打开导航的按钮引用，关闭侧栏后把焦点交还给它。 */
const navigationButton = ref<HTMLButtonElement | null>(null)
/** 侧栏容器引用，展开后用于定位第一个可聚焦链接。 */
const sidebarElement = ref<HTMLElement | null>(null)
/** 当前角色中文名，仅用于展示，不参与判权。 */
const roleName = computed(() => roleLabel(auth.profile?.roleCode ?? ''))

/**
 * 侧栏线条图标：统一 20 栅格、1.6 描边，路径只用于装饰。
 *
 * 图标按路由名称索引，与 permissions.ts 的页面名一一对应；
 * 新增页面若忘了补图标，navIcon 回退到一个中性方框，导航仍可正常使用。
 */
const NAV_ICONS: Record<string, string[]> = {
  home: ['M3.5 9.5 10 4l6.5 5.5V17h-13Z', 'M8 17v-4h4v4'],
  restaurants: ['M3 8.5 10 3l7 5.5V17H3Z', 'M8 17v-5h4v5'],
  windows: ['M3 5.5h14v9H3Z', 'M7.5 5.5v9M12.5 5.5v9'],
  orders: ['M3.5 5.5h13v9h-13Z', 'M6.5 10h7'],
  pickup: ['M4 10.5 8 14.5 16 6'],
  refunds: ['M4 4h12v12H4Z', 'M7.5 8h5M7.5 12h3'],
  reviews: ['M10 3.2 12 8l5 .4-3.8 3.3 1.2 4.9L10 13.9 5.6 16.6l1.2-4.9L3 8.4 8 8Z'],
  'reviews-platform': [
    'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z',
    'M3 10h14',
    'M10 3c2 2 3 4.5 3 7s-1 5-3 7c-2-2-3-4.5-3-7s1-5 3-7Z',
  ],
  tickets: ['M3.5 5.5h13v9h-13Z', 'M3.5 5.5 10 10l6.5-4.5'],
  coupons: ['M3 8h11l3-3v10l-3-3H3Z'],
  announcements: ['M4 8v4h3l4 3V5L7 8H4Z', 'M14 7.5a3 3 0 0 1 0 5'],
  accounts: ['M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M4.5 17c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5'],
  audit: ['M4 3.5h12v13H4Z', 'M7 8h6M7 11h6M7 14h3'],
  scopes: [
    'M10 3.5 15.5 5.5v4c0 3.4-2.3 5.9-5.5 7-3.2-1.1-5.5-3.6-5.5-7v-4L10 3.5Z',
    'M8 9.8l1.4 1.4 2.8-2.8',
  ],
  stats: ['M3.5 16.5h13', 'M6 16.5V9M10 16.5V4.5M14 16.5v-5'],
  reports: ['M4 3.5h12v13H4Z', 'M7 8h6M7 11h6M7 14h3'],
  notifications: [
    'M5.5 8a4.5 4.5 0 0 1 9 0v3.2l1.3 2.1H4.2L5.5 11.2Z',
    'M8.4 16a1.7 1.7 0 0 0 3.2 0',
  ],
  'report-queue': ['M4 3.5h12v13H4Z', 'M7 8h6M7 11h6', 'M12.5 12.5 15 15l2.5-2.5'],
  'file-governance': ['M4 3.5h8l4 4v9H4Z', 'M12 3.5v4h4', 'M7 11h6M7 14h4'],
  'image-blacklist': [
    'M3.5 4.5h13v11h-13Z',
    'M6 12.5 8.5 10l2 2 1.7-1.7 1.8 1.8',
    'M12.3 8.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4',
  ],
  'ai-knowledge': ['M4 3.5h8l4 4v9H4Z', 'M12 3.5v4h4', 'M7 12h6M7 15h4'],
  'ai-config': ['M4 4h12v4H4Z', 'M4 10h12v4H4Z', 'M7 6h.01M13 12h.01'],
}

/** 未知页面返回中性方框图标，避免导航行出现空缺。 */
const FALLBACK_NAV_ICON = ['M4 4h12v12H4Z', 'M8 8h4v4H8Z']

/** 按路由名称取图标路径；未配置的页面使用兜底图标。 */
function navIcon(name: string): string[] {
  return NAV_ICONS[name] ?? FALLBACK_NAV_ICON
}

/** 首页不在业务页面矩阵里，单独定义并固定在侧栏首位。 */
const HOME_NAV_ITEM: AdminNavigationItem = {
  name: 'home',
  label: '运营概览',
  description: '查看看板与常用功能入口。',
  allowedRoles: ['STALL_MANAGER', 'RESTAURANT_MANAGER', 'GENERAL_MANAGER', 'SYSTEM_ADMIN'],
}

/** 当前角色可见的导航分组；仍用于取出顺序与面包屑分组名。 */
const navigationGroups = computed(() => navigationGroupsForRole(auth.profile?.roleCode))
/** 平铺后的侧栏入口：首页固定在首位，其余按角色布局顺序展开，不再显示分组标题。 */
const navigationItems = computed<AdminNavigationItem[]>(() => [
  HOME_NAV_ITEM,
  ...navigationGroups.value.flatMap((group) => group.items),
])
/** 顶栏标题；未匹配到业务页面时回退为“运营概览”。 */
const title = computed(() => pageTitle(route.name))

/** 当前页所属的侧栏分组，作为顶栏面包屑的上层；首页等无分组页面不显示。 */
const breadcrumbGroup = computed(() => {
  const current = navigationGroups.value.find((group) =>
    group.items.some(
      (item) =>
        item.name === route.name || (route.name === 'window-catalog' && item.name === 'windows'),
    ),
  )
  return current?.label ?? ''
})

/** 账号头像占位字符：取用户名首字母，取不到时用“管”兜底。 */
const avatarInitial = computed(() => auth.profile?.username.trim().charAt(0).toUpperCase() || '管')

/** 搜索浮层只在有焦点且有输入时展开，空输入不遮挡页面。 */
const searchOpen = computed(() => searchFocused.value && searchKeyword.value.trim().length > 0)

/** 搜索命中项：只检索当前角色可进入的页面，最多展示 6 条。 */
const searchResults = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()
  if (!keyword) return []
  return navigationItems.value
    .filter(
      (item) =>
        item.label.toLowerCase().includes(keyword) ||
        item.description.toLowerCase().includes(keyword),
    )
    .slice(0, 6)
})

/**
 * 举报受理侧栏角标：显示按对象去重的待受理数。
 *
 * 只有系统管理员能看到举报入口，也只为该角色请求概览；请求失败时保留旧值，
 * 角标是增强信息，不应让导航不可用。
 */
const reportPending = ref(0)

/** 是否系统管理员；侧栏角标与请求都以此收敛。 */
const isSystemAdmin = computed(() => auth.profile?.roleCode === 'SYSTEM_ADMIN')

/** 读取待受理数；举报受理页处置成功后会派发事件触发刷新。 */
async function loadReportPending(): Promise<void> {
  if (!isSystemAdmin.value) {
    reportPending.value = 0
    return
  }
  try {
    reportPending.value = (await fetchReportSummary()).pending
  } catch {
    // 角标失败不打断导航，保留上一次成功读取的计数。
  }
}

/** 举报受理页处置成功后统一通知布局刷新角标。 */
function onReportSummaryChanged(): void {
  void loadReportPending()
  void loadTodoPending()
}

/**
 * 订单与退款侧栏角标。
 *
 * 角标是增强信息：读取失败时保留上一次成功的值，不打断导航；
 * 角色口径与后端 summary 接口一致，店主看待审批、经理与总经理看争议退款。
 */
const orderPending = ref(0)
const refundPending = ref(0)

/** 按页面名取角标数；未配置的入口返回 0。 */
function todoBadge(name: string): number {
  if (name === 'report-queue') return reportPending.value
  if (name === 'orders') return orderPending.value
  if (name === 'refunds') return refundPending.value
  return 0
}

/** 读取订单/退款待办计数；业务操作成功后由页面派发事件触发刷新。 */
async function loadTodoPending(): Promise<void> {
  const role = auth.profile?.roleCode
  if (role === 'STALL_MANAGER' || role === 'RESTAURANT_MANAGER') {
    try {
      const summary = await fetchOrderQueueSummary()
      orderPending.value = summary.paid + summary.preparing + summary.waitingPickup
    } catch {
      // 角标失败不打断导航，保留上一次成功读取的计数。
    }
  } else {
    orderPending.value = 0
  }

  if (role === 'STALL_MANAGER' || role === 'RESTAURANT_MANAGER' || role === 'GENERAL_MANAGER') {
    try {
      const summary = await fetchRefundQueueSummary()
      refundPending.value = role === 'STALL_MANAGER' ? summary.pendingApproval : summary.escalated
    } catch {
      // 同上，角标失败静默。
    }
  } else {
    refundPending.value = 0
  }
}

/** 订单推进、核销与退款审批成功后统一通知布局刷新角标。 */
function onTodoSummaryChanged(): void {
  void loadTodoPending()
}

/** 顶栏通知快捷入口的未读数与最近消息。 */
const unreadCount = ref(0)
const recentNotifications = ref<NotificationItem[]>([])
const notificationLoading = ref(false)
const notificationError = ref('')

/** 消息列表变更后由通知中心页面派发事件，顶栏同步刷新未读数。 */
function onNotificationsChanged(): void {
  void loadUnreadCount()
  if (noticeOpen.value) void loadRecentNotifications()
}

/** 读取当前账号未读系统消息数；失败时静默保留旧值，不打断导航。 */
async function loadUnreadCount(): Promise<void> {
  try {
    unreadCount.value = await fetchUnreadNotificationCount()
  } catch {
    // 未读数是角标增强信息，请求失败不影响页面主流程。
  }
}

/** 展开快捷入口时读取最近五条收到的消息。 */
async function loadRecentNotifications(): Promise<void> {
  notificationLoading.value = true
  notificationError.value = ''
  try {
    const page = await listNotifications('')
    recentNotifications.value = page.items.slice(0, 5)
  } catch (reason) {
    recentNotifications.value = []
    notificationError.value = describeApiError(reason, '消息加载失败，请稍后重试。')
  } finally {
    notificationLoading.value = false
  }
}

/** 铃铛点击：展开时读取消息，收起时只关闭浮层。 */
function toggleNotifications(): void {
  noticeOpen.value = !noticeOpen.value
  if (noticeOpen.value) void loadRecentNotifications()
}

/** 从设置浮层打开通知设置：先收起浮层，避免浮层压在模态对话框下。 */
function openPreferenceDialog(): void {
  settingsOpen.value = false
  preferenceOpen.value = true
}

/** 快捷消息点击进入完整通知中心；未读消息先落已读状态。 */
async function openRecentNotification(item: NotificationItem): Promise<void> {
  noticeOpen.value = false
  if (!item.readAt) {
    try {
      await markNotificationRead(item.notificationId)
      item.readAt = new Date().toISOString()
      void loadUnreadCount()
    } catch {
      // 跳转不受已读写入失败影响，完整页面仍可重试。
    }
  }
  await router.push({ name: 'notifications' })
}

/** 快捷入口时间只展示月日与时分，完整时间由通知中心页面给出。 */
function formatShortTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

/** 切换主题：写根节点属性并记住选择，无需刷新页面。 */
function selectTheme(theme: AdminTheme): void {
  currentTheme.value = theme
  applyAdminTheme(theme)
  themeOpen.value = false
}

/** 同步全屏状态；浏览器 UI 退出全屏时同样会触发该事件。 */
function syncFullscreenState(): void {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

/** 进入或退出浏览器全屏；权限被拒时给出一次性提示，不改页面布局。 */
async function toggleFullscreen(): Promise<void> {
  if (!fullscreenSupported) {
    notify('当前浏览器不支持全屏。', 'error')
    return
  }
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
    } else {
      await document.documentElement.requestFullscreen()
    }
  } catch {
    notify('全屏切换失败，请重试。', 'error')
  }
}

onMounted(() => {
  void loadUnreadCount()
  void loadReportPending()
  void loadTodoPending()
  // 登录态恢复后才有 userUuid；没有账号时 start 会立即清理连接。
  notificationSocket.start(auth.profile?.userUuid ?? '')
  window.addEventListener('admin-notifications-changed', onNotificationsChanged)
  window.addEventListener('admin-notification-pushed', onNotificationsChanged)
  window.addEventListener('admin-report-summary-changed', onReportSummaryChanged)
  window.addEventListener('admin-todo-changed', onTodoSummaryChanged)
  document.addEventListener('fullscreenchange', syncFullscreenState)
  syncFullscreenState()
})

onUnmounted(() => {
  notificationSocket.stop(true)
  window.removeEventListener('admin-notifications-changed', onNotificationsChanged)
  window.removeEventListener('admin-notification-pushed', onNotificationsChanged)
  window.removeEventListener('admin-report-summary-changed', onReportSummaryChanged)
  window.removeEventListener('admin-todo-changed', onTodoSummaryChanged)
  document.removeEventListener('fullscreenchange', syncFullscreenState)
})

/** 收起搜索：清空输入并释放焦点，避免结果浮层在切页后残留。 */
function closeSearch(): void {
  searchKeyword.value = ''
  searchFocused.value = false
  searchInput.value?.blur()
}

/** 输入框失焦时延迟收起，让结果按钮的 mousedown 先完成跳转。 */
function onSearchBlur(): void {
  window.setTimeout(() => {
    searchFocused.value = false
  }, 120)
}

/** 打开指定搜索结果；跳转后收起浮层。 */
function openSearchResult(item: AdminNavigationItem): void {
  void router.push({ name: item.name })
  closeSearch()
}

/** 回车打开第一条命中项；没有结果时保持当前页。 */
function openFirstSearchResult(): void {
  const first = searchResults.value[0]
  if (first) openSearchResult(first)
}

/** 下方向键把焦点移到第一条结果，键盘用户不必再按 Tab。 */
function focusFirstSearchResult(): void {
  const first = document.querySelector<HTMLButtonElement>('.ops-search-result')
  first?.focus()
}

/** 切换页面后收起移动端导航、账号菜单、待办浮层与搜索结果。 */
watch(
  () => route.fullPath,
  () => {
    const shouldReturnFocus = navigationOpen.value
    navigationOpen.value = false
    accountMenuOpen.value = false
    noticeOpen.value = false
    themeOpen.value = false
    settingsOpen.value = false
    void loadUnreadCount()
    void loadReportPending()
    searchKeyword.value = ''
    searchFocused.value = false
    if (shouldReturnFocus) {
      void nextTick(() => navigationButton.value?.focus())
    }
  },
)

/** 角色切换（刷新登录态或注销）后重新判断需要哪些角标。 */
watch(
  () => auth.profile?.roleCode,
  () => {
    void loadReportPending()
    void loadTodoPending()
  },
)

/**
 * 账号切换后重建连接。
 *
 * 旧连接绑定的是上一个账号的票据与身份，不能继续复用；注销后 userUuid 变为空，
 * 这里立即停止重连并清空账号归属。
 */
watch(
  () => auth.profile?.userUuid,
  (userUuid) => {
    if (userUuid) notificationSocket.start(userUuid)
    else notificationSocket.stop(true)
  },
)

/** 会话因刷新失败或主动注销而清除时，及时回到登录页并保留当前站内地址。 */
watch(
  () => auth.isAuthenticated,
  (authenticated) => {
    if (!authenticated && auth.initialized && route.name !== 'login') {
      void router.replace({ name: 'login', query: { redirect: route.fullPath } })
    }
  },
)

/** 注销只有在后端确认后才清理会话；失败信息继续留在顶部菜单中。 */
async function logout(): Promise<void> {
  try {
    await auth.signOut()
    await router.replace({ name: 'login' })
  } catch {
    // 认证 Store 保留服务端错误说明，当前用户仍可重试。
  }
}

/**
 * 把当前登录 Token 复制到剪贴板。
 *
 * <p>令牌经 AuthSession 的受控出口取得，必要时先完成一次共享刷新，
 * 保证复制到剪贴板的是当下可用的 Access Token，而不是即将失效的旧值。</p>
 *
 * <p>失败分两类：取令牌失败说明会话已不可用，提示重新登录；写入剪贴板失败
 * 说明浏览器拒绝了复制操作，提示手动复制。两者都不抛异常，避免打断账号菜单的其它操作。</p>
 */
async function copyAccessToken(): Promise<void> {
  copyingToken.value = true
  try {
    const token = await authSession.currentAccessToken()
    if (await writeClipboard(token)) {
      notify('登录 Token 已复制到剪贴板')
    } else {
      notify('复制失败，请手动复制', 'error')
    }
  } catch {
    notify('登录已过期，请重新登录', 'error')
  } finally {
    copyingToken.value = false
  }
}

/**
 * 写入剪贴板并返回是否成功。
 *
 * <p>优先走 navigator.clipboard；该接口只在安全上下文可用，权限被拒或页面
 * 运行在非安全上下文时不可用，此时回退到临时 textarea + execCommand 方案。</p>
 */
async function writeClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // 权限被拒或非安全上下文，继续尝试回退方案。
    }
  }
  return copyByExecCommand(text)
}

/** 用隐藏 textarea + execCommand 复制，作为 Clipboard API 不可用时的兜底。 */
function copyByExecCommand(text: string): boolean {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '0'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  try {
    textarea.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}

/** 打开修改昵称对话框：收起账号菜单并回填当前昵称，避免用户重新输入。 */
async function openNicknameDialog(): Promise<void> {
  accountMenuOpen.value = false
  nicknameDraft.value = auth.profile?.username ?? ''
  nicknameError.value = ''
  // 原生对话框必须先进入文档再调用 showModal，否则弹层无法拦截页面焦点。
  await nextTick()
  nicknameDialog.value?.showModal()
}

/** 昵称请求在途时禁止取消，避免对话框已关闭而请求仍在提交。 */
function closeNicknameDialog(event?: Event): void {
  if (nicknameBusy.value) {
    event?.preventDefault()
    return
  }
  nicknameDialog.value?.close()
}

/** 提交昵称：服务端返回落库后的资料，成功后就地刷新顶栏与侧栏显示。 */
async function submitNickname(): Promise<void> {
  if (nicknameBusy.value) return
  const username = nicknameDraft.value.trim()
  if (username.length < 2 || username.length > 64) {
    nicknameError.value = '昵称长度为 2 至 64 个字符。'
    return
  }
  nicknameBusy.value = true
  nicknameError.value = ''
  try {
    const profile = await updateOwnNickname(username)
    // 令牌与角色未变，不需要重新登录；只同步 profile，页面各处立即读到新昵称。
    auth.updateProfile({ username: profile.username })
    nicknameDialog.value?.close()
    notify('昵称已更新。')
  } catch (reason) {
    nicknameError.value = describeApiError(reason, '昵称修改失败，请稍后重试。')
  } finally {
    nicknameBusy.value = false
  }
}

/** 打开修改密码对话框：每次打开都清空输入，避免残留上一次的密码。 */
async function openPasswordDialog(): Promise<void> {
  accountMenuOpen.value = false
  passwordDraft.value = { current: '', next: '', confirm: '' }
  passwordError.value = ''
  await nextTick()
  passwordDialog.value?.showModal()
}

/** 改密请求在途时禁止关闭，防止旧令牌已失效却仍停留在当前页面。 */
function closePasswordDialog(event?: Event): void {
  if (passwordBusy.value) {
    event?.preventDefault()
    return
  }
  passwordDialog.value?.close()
}

/**
 * 提交修改密码。
 *
 * 仅做与后端一致的格式校验，当前密码是否正确由服务端判断；
 * 成功后服务端已递增凭据版本，旧访问令牌与刷新令牌立即失效，
 * 因此必须清理本地会话并回登录页，不能再调用注销接口（会得到 401）。
 */
async function submitPassword(): Promise<void> {
  if (passwordBusy.value) return
  // 密码可能包含首尾空格，不能像昵称那样 trim，否则会与用户实际输入不一致。
  const { current, next, confirm } = passwordDraft.value
  if (!current) {
    passwordError.value = '请输入当前密码。'
    return
  }
  if (next.length < 6 || next.length > 64) {
    passwordError.value = '新密码长度为 6 至 64 个字符。'
    return
  }
  if (next !== confirm) {
    passwordError.value = '两次输入的新密码不一致。'
    return
  }
  if (next === current) {
    passwordError.value = '新密码不能与当前密码相同。'
    return
  }
  passwordBusy.value = true
  passwordError.value = ''
  try {
    await changeOwnPassword({ currentPassword: current, newPassword: next })
    passwordDialog.value?.close()
    auth.clearLocalSession()
    notify('密码已修改，请使用新密码重新登录。')
    await router.replace({ name: 'login' })
  } catch (reason) {
    passwordError.value = describeApiError(reason, '密码修改失败，请稍后重试。')
  } finally {
    passwordBusy.value = false
  }
}

/** 按 Escape 关闭移动导航并将键盘焦点交还给打开按钮。 */
function onNavigationKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && settingsOpen.value) {
    settingsOpen.value = false
    return
  }
  if (event.key === 'Escape' && themeOpen.value) {
    themeOpen.value = false
    return
  }
  if (event.key === 'Escape' && navigationOpen.value) {
    closeNavigation()
    return
  }
  if (event.key === 'Tab' && navigationOpen.value) {
    const focusableItems = sidebarElement.value?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled])',
    )
    if (!focusableItems?.length) return
    const firstItem = focusableItems.item(0)
    const lastItem = focusableItems.item(focusableItems.length - 1)
    if (!firstItem || !lastItem) return
    if (event.shiftKey && document.activeElement === firstItem) {
      event.preventDefault()
      lastItem.focus()
    } else if (!event.shiftKey && document.activeElement === lastItem) {
      event.preventDefault()
      firstItem.focus()
    }
  }
}

/** 打开移动导航时将焦点移入菜单，关闭时交还给菜单按钮。 */
async function toggleNavigation(): Promise<void> {
  navigationOpen.value = !navigationOpen.value
  if (navigationOpen.value) {
    await nextTick()
    sidebarElement.value?.querySelector<HTMLElement>('a[href]')?.focus()
  } else {
    await nextTick()
    navigationButton.value?.focus()
  }
}

/** 从遮罩或 Escape 关闭移动导航并恢复焦点。 */
function closeNavigation(): void {
  navigationOpen.value = false
  void nextTick(() => navigationButton.value?.focus())
}
</script>
