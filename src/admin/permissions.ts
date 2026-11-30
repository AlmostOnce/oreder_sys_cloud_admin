/** 管理端导航、页面标题和页面访问名单的唯一配置来源。 */
export type AdminRole = 'STALL_MANAGER' | 'RESTAURANT_MANAGER' | 'GENERAL_MANAGER' | 'SYSTEM_ADMIN'

/** 一个真实可访问的运营页面入口。 */
export interface AdminNavigationItem {
  name: string
  label: string
  description: string
  allowedRoles: readonly AdminRole[]
}

/** 后端餐厅管理 Controller 当前允许的角色。 */
export const RESTAURANT_ALLOWED_ROLES: readonly AdminRole[] = [
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
]

/** 后端档口、分类、菜品管理 Controller 当前允许的角色。 */
export const WINDOW_ALLOWED_ROLES: readonly AdminRole[] = ['STALL_MANAGER', 'RESTAURANT_MANAGER']

/** 取餐核销仅开放给档口负责人与餐厅经理，与订单服务核销接口一致。 */
export const PICKUP_ALLOWED_ROLES: readonly AdminRole[] = ['STALL_MANAGER', 'RESTAURANT_MANAGER']

/**
 * 订单工作台允许档口负责人与餐厅经理访问。
 *
 * 与订单服务 `GET /orders/admin/queue` 及状态推进接口一致；具体看到哪个档口的订单
 * 由服务端按数据范围校验，前端只负责选择自己范围内的档口。
 */
export const ORDER_QUEUE_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
]

/**
 * 经营报表允许三种业务角色访问。
 *
 * 档口负责人看直接授权档口，餐厅经理看本餐厅下属档口，总经理看全平台；
 * 报表数值全部由统计服务聚合，前端不做范围放大或重算。
 */
export const REPORT_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
]

/**
 * 经营统计允许餐厅经理与总经理访问。
 *
 * 该页面以食堂为维度汇总流水，需要读取食堂与档口目录；档口负责人没有食堂管理范围，
 * 继续使用按档口的经营报表。具体可见食堂仍由统计服务按数据范围收敛。
 */
export const STATS_ALLOWED_ROLES: readonly AdminRole[] = [
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
]

/** 退款审批允许档口负责人、餐厅经理与总经理，总经理查看全平台争议。 */
export const REFUND_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
]

/**
 * 首页公告管理允许的角色。
 *
 * 公告是全平台内容，不属于某个餐厅的数据范围，因此只放行总经理与系统管理员；
 * 餐厅经理维护的 restaurants.notice 是餐厅简介，不是首页公告。
 */
export const ANNOUNCEMENT_ALLOWED_ROLES: readonly AdminRole[] = ['GENERAL_MANAGER', 'SYSTEM_ADMIN']

/**
 * 评价管理允许的角色。
 *
 * 档口负责人、餐厅经理与总经理都可以查看并回复评价；具体能管理哪些档口
 * 由评论服务按数据范围校验，系统管理员不参与业务评价管理。
 */
export const REVIEW_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
]

/**
 * 售后工单允许的角色。
 *
 * 与支持管理接口的角色表达式一致：餐厅经理处理本餐厅用餐问题，总经理处理全平台，
 * 系统管理员只处理软件问题；档口负责人不参与工单处理。
 */
export const TICKET_ALLOWED_ROLES: readonly AdminRole[] = [
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
  'SYSTEM_ADMIN',
]

/**
 * 平台优惠券模板仅总经理可管理。
 *
 * 券由平台预算承担并面向全校发放，不属于餐厅或档口的经营范围；
 * 服务端仍会复核平台数据范围，前端只负责隐藏入口。
 */
export const COUPON_ALLOWED_ROLES: readonly AdminRole[] = ['GENERAL_MANAGER']

/**
 * 账号管理仅系统管理员可访问。
 *
 * 角色与账号启停属于技术职责，不涉及餐厅、档口等业务数据；
 * 后端 UserRoleAdministrationController 与 UserStatusAdministrationController 同样限定
 * {@code SYSTEM_ADMIN}，前端隐藏入口不是安全边界。
 */
export const ACCOUNT_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * 数据范围授予开放给餐厅经理与总经理。
 *
 * 经理只能授予本餐厅及其下属档口，总经理可授任意餐厅；服务端会按操作者范围
 * 逐项复核，越权返回 403。系统管理员与档口负责人不参与范围分配。
 */
export const SCOPE_ALLOWED_ROLES: readonly AdminRole[] = ['RESTAURANT_MANAGER', 'GENERAL_MANAGER']

/** 页面角色矩阵；路由和侧栏都从该配置派生，避免权限文案分叉。 */
export const ADMIN_NAVIGATION: readonly AdminNavigationItem[] = [
  {
    name: 'restaurants',
    label: '餐厅管理',
    description: '维护当前账号范围内的餐厅资料。',
    allowedRoles: RESTAURANT_ALLOWED_ROLES,
  },
  {
    name: 'windows',
    label: '档口管理',
    description: '维护档口资料、启停状态与营业状态，并从档口进入菜单维护。',
    allowedRoles: WINDOW_ALLOWED_ROLES,
  },
  {
    name: 'pickup',
    label: '取餐核销',
    description: '输入学生出示的六位取餐码，完成取餐履约。',
    allowedRoles: PICKUP_ALLOWED_ROLES,
  },
  {
    name: 'orders',
    label: '订单工作台',
    description: '按档口查看已支付订单，推进制作与出餐；取餐完成仍走取餐核销。',
    allowedRoles: ORDER_QUEUE_ALLOWED_ROLES,
  },
  {
    name: 'refunds',
    label: '退款审批',
    description: '处理待审批退款与学生升级的争议退款。',
    allowedRoles: REFUND_ALLOWED_ROLES,
  },
  {
    name: 'reviews',
    label: '评价管理',
    description: '按档口查看学生评价与讨论，回复官方说明并隐藏违规内容。',
    allowedRoles: REVIEW_ALLOWED_ROLES,
  },
  {
    name: 'tickets',
    label: '售后工单',
    description: '受理学生反馈，公开回复、记录内部备注并在处理完成后关闭工单。',
    allowedRoles: TICKET_ALLOWED_ROLES,
  },
  {
    name: 'coupons',
    label: '优惠券模板',
    description: '创建平台满减券草稿，发布活动并控制停止领取或停止使用。',
    allowedRoles: COUPON_ALLOWED_ROLES,
  },
  {
    name: 'accounts',
    label: '账号管理',
    description: '检索账号，调整角色并启用或禁用账号；改角色会使旧登录令牌立即失效。',
    allowedRoles: ACCOUNT_ALLOWED_ROLES,
  },
  {
    name: 'scopes',
    label: '数据范围',
    description: '为运营账号授予或撤销餐厅、档口范围，决定其能看到哪些业务数据。',
    allowedRoles: SCOPE_ALLOWED_ROLES,
  },
  {
    name: 'reports',
    label: '经营报表',
    description: '按数据范围查看销售额、订单数、客单价与菜品份数，支持时间筛选。',
    allowedRoles: REPORT_ALLOWED_ROLES,
  },
  {
    name: 'stats',
    label: '经营统计',
    description: '按食堂查看今日、本周、本月流水与趋势，支持自定义区间和单食堂下钻。',
    allowedRoles: STATS_ALLOWED_ROLES,
  },
  {
    name: 'announcements',
    label: '公告管理',
    description: '发布、编辑与下线学生端首页公告。',
    allowedRoles: ANNOUNCEMENT_ALLOWED_ROLES,
  },
]

/** 菜单与档口共用同一组角色边界，后端仍会再次校验具体数据范围。 */
export const CATALOG_ALLOWED_ROLES = WINDOW_ALLOWED_ROLES

/** 所有运营人员可以进入首页，具体业务操作由业务服务授权。 */
export const HOME_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
  'SYSTEM_ADMIN',
]

/** 将后端角色编码限制为当前管理端已知角色。 */
export function asAdminRole(roleCode: string | undefined): AdminRole | null {
  if (
    roleCode === 'STALL_MANAGER' ||
    roleCode === 'RESTAURANT_MANAGER' ||
    roleCode === 'GENERAL_MANAGER' ||
    roleCode === 'SYSTEM_ADMIN'
  ) {
    return roleCode
  }
  return null
}

/** 判断角色是否出现在指定页面授权矩阵中。 */
export function roleCanAccess(
  roleCode: string | undefined,
  allowedRoles: readonly AdminRole[],
): boolean {
  const role = asAdminRole(roleCode)
  return role !== null && allowedRoles.includes(role)
}

/** 返回角色可以访问的真实导航入口，不提供暂缺后端支持的伪页面。 */
export function navigationForRole(roleCode: string | undefined): AdminNavigationItem[] {
  return ADMIN_NAVIGATION.filter((item) => roleCanAccess(roleCode, item.allowedRoles))
}

/** 将页面路由名称转换为运营端标题。 */
export function pageTitle(routeName: unknown): string {
  const item = ADMIN_NAVIGATION.find((entry) => entry.name === routeName)
  if (item) return item.label
  if (routeName === 'window-catalog') return '菜单管理'
  if (routeName === 'forbidden') return '无权访问'
  if (routeName === 'not-found') return '页面不存在'
  return '运营概览'
}
