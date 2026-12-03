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

      <nav class="ops-navigation" aria-label="运营管理">
        <RouterLink class="ops-nav-link" :to="{ name: 'home' }" exact-active-class="is-active">
          <span>运营概览</span>
        </RouterLink>
        <div v-for="group in navigationGroups" :key="group.key" class="ops-nav-group">
          <div class="ops-sidebar__caption">{{ group.label }}</div>
          <RouterLink
            v-for="item in group.items"
            :key="item.name"
            class="ops-nav-link"
            :to="{ name: item.name }"
            :class="{
              'is-active':
                item.name === route.name ||
                (route.name === 'window-catalog' && item.name === 'windows'),
            }"
          >
            <span>{{ item.label }}</span>
          </RouterLink>
        </div>
      </nav>

      <div class="ops-sidebar__bottom">
        <span class="ops-sidebar__edition">内部系统</span>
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
        <div class="ops-account">
          <button
            class="ops-account__trigger"
            type="button"
            :aria-expanded="accountMenuOpen"
            aria-controls="account-menu"
            @click="accountMenuOpen = !accountMenuOpen"
          >
            <span class="ops-account__avatar" aria-hidden="true">{{ avatarInitial }}</span>
            <span class="ops-account__identity">
              <strong>{{ auth.profile?.username }}</strong>
              <small>{{ roleName }}</small>
            </span>
            <span class="ops-account__chevron" aria-hidden="true"></span>
          </button>
          <div v-if="accountMenuOpen" id="account-menu" class="ops-account-menu">
            <div class="ops-account-menu__identity">
              <strong>{{ auth.profile?.username }}</strong>
              <span>{{ roleName }}</span>
            </div>
            <p v-if="auth.errorMessage" class="ops-account-menu__error" role="alert">
              {{ auth.errorMessage }}
            </p>
            <BaseButton variant="quiet" :loading="auth.busy" @click="logout"> 退出登录 </BaseButton>
          </div>
        </div>
      </header>

      <nav class="ops-tabs" aria-label="已打开的页面">
        <a
          v-for="tab in openTabs"
          :key="tab.name"
          class="ops-tab"
          :class="{ 'is-active': tab.name === route.name }"
          :href="tab.path"
          @click.prevent="void router.push(tab.path)"
        >
          <span class="ops-tab__dot" aria-hidden="true"></span>
          <span>{{ tab.title }}</span>
          <span
            v-if="tab.closable"
            class="ops-tab__close"
            role="button"
            tabindex="0"
            :aria-label="`关闭 ${tab.title}`"
            @click.prevent.stop="closeTab(tab)"
            @keydown.enter.prevent.stop="closeTab(tab)"
            @keydown.space.prevent.stop="closeTab(tab)"
            >✕</span
          >
        </a>
      </nav>

      <RouterView />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { navigationGroupsForRole, pageTitle } from '../admin/permissions.ts'
import { roleLabel } from '../auth/policy.ts'
import { useAuthStore } from '../stores/auth.ts'
import BaseButton from '../components/BaseButton.vue'

/**
 * 管理端布局壳：侧栏导航 + 顶栏账号菜单 + 子路由出口。
 *
 * 职责：只负责导航展示与移动端开合交互，不做判权；
 * 侧栏条目由 permissions.ts 的角色矩阵派生，管理范围仍由服务端逐个接口校验。
 * 输入：登录资料来自 Pinia，路由名称决定高亮项与顶栏标题。
 */
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
/** 移动端侧栏是否展开；桌面端常驻显示，不读取该状态。 */
const navigationOpen = ref(false)
/** 顶栏账号下拉是否展开，切换路由时自动收起。 */
const accountMenuOpen = ref(false)
/** 打开导航的按钮引用，关闭侧栏后把焦点交还给它，避免键盘用户丢失位置。 */
const navigationButton = ref<HTMLButtonElement | null>(null)
/** 侧栏容器引用，展开后用于定位第一个可聚焦链接。 */
const sidebarElement = ref<HTMLElement | null>(null)
/** 当前角色中文名，仅用于展示，不参与判权。 */
const roleName = computed(() => roleLabel(auth.profile?.roleCode ?? ''))
/** 当前角色可见的导航分组；空数组表示该角色没有任何业务入口。 */
const navigationGroups = computed(() => navigationGroupsForRole(auth.profile?.roleCode))
/** 顶栏标题；未匹配到业务页面时回退为“运营概览”。 */
const title = computed(() => pageTitle(route.name))

/** 页签栏条目；只描述「本次会话打开过哪些页面」，不参与判权。 */
interface NavigationTab {
  name: string
  path: string
  title: string
  closable: boolean
}

/** 首页固定在页签最左且不可关闭，保证任何时候都有回到导航根的入口。 */
const HOME_TAB: NavigationTab = { name: 'home', path: '/', title: '运营概览', closable: false }
const TAB_STORAGE_KEY = 'admin:open-tabs'
/** 最多保留 8 个页签，超出时先挤掉最早打开的那个，避免页签栏无限增长。 */
const MAX_TABS = 8
const openTabs = ref<NavigationTab[]>([HOME_TAB])

/** 从会话存储恢复页签；数据损坏或不可用时静默回退到只有首页。 */
function restoreOpenTabs(): void {
  try {
    const raw = sessionStorage.getItem(TAB_STORAGE_KEY)
    if (!raw) return
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return
    const restored = parsed.filter((item): item is NavigationTab => {
      if (typeof item !== 'object' || item === null) return false
      const candidate = item as Partial<NavigationTab>
      return (
        typeof candidate.name === 'string' &&
        candidate.name !== HOME_TAB.name &&
        typeof candidate.path === 'string' &&
        typeof candidate.title === 'string'
      )
    })
    if (restored.length) {
      openTabs.value = [
        HOME_TAB,
        ...restored.slice(0, MAX_TABS - 1).map((tab) => ({ ...tab, closable: true })),
      ]
    }
  } catch {
    // 会话数据不可解析时保持默认首页页签。
  }
}

/** 页签变化后写回会话存储；隐私模式下写入失败不影响导航。 */
function persistOpenTabs(): void {
  try {
    sessionStorage.setItem(TAB_STORAGE_KEY, JSON.stringify(openTabs.value))
  } catch {
    // 存储不可用时仅丢失刷新后的页签记忆。
  }
}

restoreOpenTabs()

/** 进入新页面时追加页签；同页面换查询参数只更新路径，不新增页签。 */
watch(
  () => route.name,
  () => {
    if (!route.name || route.name === 'login') return
    const name = String(route.name)
    const existing = openTabs.value.find((tab) => tab.name === name)
    if (existing) {
      existing.path = route.fullPath
      return
    }
    const next = [
      ...openTabs.value,
      { name, path: route.fullPath, title: pageTitle(route.name), closable: true },
    ]
    while (next.length > MAX_TABS) {
      const removable = next.findIndex((tab) => tab.closable)
      if (removable < 0) break
      next.splice(removable, 1)
    }
    openTabs.value = next
  },
  { immediate: true },
)

watch(openTabs, persistOpenTabs, { deep: true })

/** 关闭页签；关掉当前页时先跳右邻再跳左邻，都没有则回首页。 */
function closeTab(tab: NavigationTab): void {
  if (!tab.closable) return
  const index = openTabs.value.findIndex((item) => item.name === tab.name)
  if (index < 0) return
  const next = openTabs.value.filter((item) => item.name !== tab.name)
  openTabs.value = next
  if (tab.name !== route.name) return
  const fallback = next[Math.min(index, next.length - 1)] ?? HOME_TAB
  void router.push(fallback.path)
}

/** 当前页所属的侧栏分组，作为顶栏面包屑的上层；首页等无分组页面不显示。 */
const breadcrumbGroup = computed(() => {
  const current = navigationGroups.value.find((group) =>
    group.items.some(
      (item) =>
        item.name === route.name ||
        (route.name === 'window-catalog' && item.name === 'windows'),
    ),
  )
  return current?.label ?? ''
})
/** 账号头像占位字符：取用户名首字母，取不到时用“管”兜底。 */
const avatarInitial = computed(() => auth.profile?.username.trim().charAt(0).toUpperCase() || '管')

/** 切换页面后收起移动端导航和账号菜单，避免遮挡新页面内容。 */
watch(
  () => route.fullPath,
  () => {
    const shouldReturnFocus = navigationOpen.value
    navigationOpen.value = false
    accountMenuOpen.value = false
    if (shouldReturnFocus) {
      void nextTick(() => navigationButton.value?.focus())
    }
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

/** 按 Escape 关闭移动导航并将键盘焦点交还给打开按钮。 */
function onNavigationKeydown(event: KeyboardEvent): void {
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
