import { createRouter, createWebHistory } from 'vue-router'
import {
  ACCOUNT_ALLOWED_ROLES,
  AI_CONFIG_ALLOWED_ROLES,
  AI_KNOWLEDGE_ALLOWED_ROLES,
  ANNOUNCEMENT_ALLOWED_ROLES,
  AUDIT_ALLOWED_ROLES,
  CATALOG_ALLOWED_ROLES,
  COUPON_ALLOWED_ROLES,
  FILE_GOVERNANCE_ALLOWED_ROLES,
  HOME_ALLOWED_ROLES,
  IMAGE_BLACKLIST_ALLOWED_ROLES,
  NICKNAME_BLACKLIST_ALLOWED_ROLES,
  NOTIFICATION_ALLOWED_ROLES,
  ORDER_QUEUE_ALLOWED_ROLES,
  pageTitle,
  PICKUP_ALLOWED_ROLES,
  PLATFORM_REVIEW_ALLOWED_ROLES,
  REFUND_ALLOWED_ROLES,
  REPORT_ALLOWED_ROLES,
  REPORT_QUEUE_ALLOWED_ROLES,
  RESTAURANT_ALLOWED_ROLES,
  REVIEW_ALLOWED_ROLES,
  SCOPE_ALLOWED_ROLES,
  STATS_ALLOWED_ROLES,
  TICKET_ALLOWED_ROLES,
} from '../admin/permissions.ts'
import { ADMIN_ROLE_CODES } from '../auth/policy.ts'
import { useAuthStore } from '../stores/auth.ts'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/login', name: 'login', component: () => import('../pages/auth/LoginView.vue') },
    {
      // 开通链接落地页：匿名访问，凭据由地址栏 query 携带，不进入登录会话。
      path: '/activate',
      name: 'activate',
      component: () => import('../pages/auth/ActivateAccountView.vue'),
    },
    {
      path: '/',
      component: () => import('../layouts/AdminLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('../pages/home/HomeView.vue'),
          meta: { allowedRoles: HOME_ALLOWED_ROLES },
        },
        {
          path: 'restaurants',
          name: 'restaurants',
          component: () => import('../pages/restaurants/RestaurantsView.vue'),
          meta: { allowedRoles: RESTAURANT_ALLOWED_ROLES },
        },
        {
          path: 'windows',
          name: 'windows',
          component: () => import('../pages/windows/WindowsView.vue'),
          meta: { allowedRoles: CATALOG_ALLOWED_ROLES },
        },
        {
          path: 'windows/:windowId/catalog',
          name: 'window-catalog',
          component: () => import('../pages/windows/WindowCatalogView.vue'),
          meta: { allowedRoles: CATALOG_ALLOWED_ROLES },
        },
        {
          path: 'pickup',
          name: 'pickup',
          component: () => import('../pages/pickup/PickupView.vue'),
          meta: { allowedRoles: PICKUP_ALLOWED_ROLES },
        },
        {
          path: 'orders',
          name: 'orders',
          component: () => import('../pages/orders/OrdersView.vue'),
          meta: { allowedRoles: ORDER_QUEUE_ALLOWED_ROLES },
        },
        {
          path: 'refunds',
          name: 'refunds',
          component: () => import('../pages/refunds/RefundQueueView.vue'),
          meta: { allowedRoles: REFUND_ALLOWED_ROLES },
        },
        {
          path: 'reviews',
          name: 'reviews',
          component: () => import('../pages/reviews/ReviewsView.vue'),
          meta: { allowedRoles: REVIEW_ALLOWED_ROLES },
        },
        {
          // 同一组件以平台模式进入：默认展示跨档口评价流，仍可切回按档口。
          path: 'reviews/platform',
          name: 'reviews-platform',
          component: () => import('../pages/reviews/ReviewsView.vue'),
          props: { platformFirst: true },
          meta: { allowedRoles: PLATFORM_REVIEW_ALLOWED_ROLES },
        },
        {
          path: 'tickets',
          name: 'tickets',
          component: () => import('../pages/tickets/TicketsView.vue'),
          meta: { allowedRoles: TICKET_ALLOWED_ROLES },
        },
        {
          path: 'coupons',
          name: 'coupons',
          component: () => import('../pages/coupons/CouponsView.vue'),
          meta: { allowedRoles: COUPON_ALLOWED_ROLES },
        },
        {
          path: 'accounts',
          name: 'accounts',
          component: () => import('../pages/accounts/AccountsView.vue'),
          meta: { allowedRoles: ACCOUNT_ALLOWED_ROLES },
        },
        {
          path: 'nickname-blacklist',
          name: 'nickname-blacklist',
          component: () => import('../pages/accounts/NicknameBlacklistView.vue'),
          meta: { allowedRoles: NICKNAME_BLACKLIST_ALLOWED_ROLES },
        },
        {
          path: 'report-queue',
          name: 'report-queue',
          component: () => import('../pages/moderation/ReportQueueView.vue'),
          meta: { allowedRoles: REPORT_QUEUE_ALLOWED_ROLES },
        },
        {
          path: 'image-blacklist',
          name: 'image-blacklist',
          component: () => import('../pages/moderation/ImageBlacklistView.vue'),
          meta: { allowedRoles: IMAGE_BLACKLIST_ALLOWED_ROLES },
        },
        {
          path: 'file-governance',
          name: 'file-governance',
          component: () => import('../pages/moderation/FileGovernanceView.vue'),
          meta: { allowedRoles: FILE_GOVERNANCE_ALLOWED_ROLES },
        },
        {
          path: 'notifications',
          name: 'notifications',
          component: () => import('../pages/notifications/NotificationCenterView.vue'),
          meta: { allowedRoles: NOTIFICATION_ALLOWED_ROLES },
        },
        {
          path: 'audit',
          name: 'audit',
          component: () => import('../pages/audit/AuditLogView.vue'),
          meta: { allowedRoles: AUDIT_ALLOWED_ROLES },
        },
        {
          path: 'scopes',
          name: 'scopes',
          component: () => import('../pages/scopes/ScopesView.vue'),
          meta: { allowedRoles: SCOPE_ALLOWED_ROLES },
        },
        {
          path: 'reports',
          name: 'reports',
          component: () => import('../pages/reports/ReportsView.vue'),
          meta: { allowedRoles: REPORT_ALLOWED_ROLES },
        },
        {
          path: 'ai-feedback',
          name: 'ai-feedback',
          component: () => import('../pages/ai/AiFeedbackView.vue'),
          meta: { allowedRoles: ['SYSTEM_ADMIN'] },
        },
        {
          path: 'ai-knowledge',
          name: 'ai-knowledge',
          component: () => import('../pages/ai/KnowledgeBaseView.vue'),
          meta: { allowedRoles: AI_KNOWLEDGE_ALLOWED_ROLES },
        },
        {
          path: 'ai-config',
          name: 'ai-config',
          component: () => import('../pages/ai/AiConfigView.vue'),
          meta: { allowedRoles: AI_CONFIG_ALLOWED_ROLES },
        },
        {
          path: 'stats',
          name: 'stats',
          component: () => import('../pages/stats/StatsView.vue'),
          meta: { allowedRoles: STATS_ALLOWED_ROLES },
        },
        {
          path: 'announcements',
          name: 'announcements',
          component: () => import('../pages/announcements/AnnouncementsView.vue'),
          meta: { allowedRoles: ANNOUNCEMENT_ALLOWED_ROLES },
        },
      ],
    },
    {
      path: '/forbidden',
      name: 'forbidden',
      component: () => import('../pages/error/ForbiddenView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('../pages/error/NotFoundView.vue'),
    },
  ],
})

/** 路由守卫只负责前端导航体验，服务端仍必须校验每个 API 请求。 */
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.initialize()

  if (to.name === 'login') {
    if (auth.isAuthenticated) return { name: 'home', replace: true }
    return true
  }

  if (!to.meta.requiresAuth) return true
  if (!auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath }, replace: true }
  }

  const allowedRoles = to.meta.allowedRoles as readonly string[] | undefined
  if (
    allowedRoles &&
    (!ADMIN_ROLE_CODES.includes(auth.profile?.roleCode as (typeof ADMIN_ROLE_CODES)[number]) ||
      !allowedRoles.includes(auth.profile?.roleCode ?? ''))
  ) {
    return { name: 'forbidden', replace: true }
  }

  return true
})

/** 路由切换后更新浏览器标题；登录页沿用既有认证标题样式。 */
router.afterEach((to) => {
  if (typeof document === 'undefined') return
  if (to.name === 'login') {
    document.title = '登录管理端 · 点滴食光'
    return
  }
  if (to.name === 'activate') {
    document.title = '设置登录密码 · 点滴食光'
    return
  }
  document.title = pageTitle(to.name) + ' — 点滴食光管理端'
})

export default router
