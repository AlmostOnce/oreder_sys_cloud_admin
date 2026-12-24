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
 * 由服务端按管理范围校验，前端只负责选择自己范围内的档口。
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
export const STATS_ALLOWED_ROLES: readonly AdminRole[] = ['RESTAURANT_MANAGER', 'GENERAL_MANAGER']

/** 退款审批允许档口负责人、餐厅经理与总经理，总经理查看全平台争议。 */
export const REFUND_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
]

/**
 * 首页公告管理允许的角色。
 *
 * 公告是全平台内容，不属于某个餐厅的管理范围，因此只放行总经理与系统管理员；
 * 餐厅经理维护的 restaurants.notice 是餐厅简介，不是首页公告。
 */
export const ANNOUNCEMENT_ALLOWED_ROLES: readonly AdminRole[] = ['GENERAL_MANAGER', 'SYSTEM_ADMIN']

/**
 * 评价管理允许的角色。
 *
 * 档口负责人、餐厅经理与总经理都可以查看并回复评价；具体能管理哪些档口
 * 由评论服务按管理范围校验，系统管理员不参与业务评价管理。
 */
export const REVIEW_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
]

/**
 * 全平台评价流仅总经理可见。
 *
 * 这是文档 §7.2 提到的平台舆情入口：按发布时间跨档口查看评价，不替代按档口的
 * 评价管理，也不提供改删能力。后端对应接口同样只放行 GENERAL_MANAGER。
 */
export const PLATFORM_REVIEW_ALLOWED_ROLES: readonly AdminRole[] = ['GENERAL_MANAGER']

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
 * 服务端仍会复核平台管理范围，前端只负责隐藏入口。
 */
export const COUPON_ALLOWED_ROLES: readonly AdminRole[] = ['GENERAL_MANAGER']

/**
 * 账号治理仅系统管理员可访问。
 *
 * 角色与账号启停属于技术职责，不涉及餐厅、档口等业务数据；
 * 后端 UserRoleAdministrationController 与 UserStatusAdministrationController 同样限定
 * {@code SYSTEM_ADMIN}，前端隐藏入口不是安全边界。
 */
export const ACCOUNT_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * 昵称黑名单仅系统管理员可访问。
 *
 * 词库决定所有用户能否使用某个昵称，属于平台级内容治理；后端
 * NicknameBlacklistAdministrationController 使用 {@code hasRole('SYSTEM_ADMIN')}，
 * 前端隐藏入口不是安全边界。
 */
export const NICKNAME_BLACKLIST_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * 系统日志（审计流水）仅系统管理员可访问。
 *
 * 审计含全平台账号变更、范围授予与资金操作，对总经理开放等于给了越权探测地图。
 * 后端 AdminAuditLogController 使用 {@code hasRole('SYSTEM_ADMIN')}，
 * 前端隐藏入口不是安全边界。
 */
export const AUDIT_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * 举报受理仅系统管理员可访问。
 *
 * 举报对象为评论、头像与昵称，属于平台秩序而不是某个餐厅的经营内容；
 * 后端 ContentReportAdministrationController 同样限定 SYSTEM_ADMIN。
 */
export const REPORT_QUEUE_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * 图片黑名单仅系统管理员可访问。
 *
 * 封禁按图片内容在全平台生效，影响所有引用该内容的头像、评论图与经营图片，
 * 属于平台级内容治理；后端 FileBlacklistAdminController 同样限定 SYSTEM_ADMIN。
 */
export const IMAGE_BLACKLIST_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * 文件治理仅系统管理员可访问。
 *
 * 这里是排障兜底入口：按文件键定位并逻辑删除任意文件，属于高风险运维动作。
 * 后端 FileController.delete 已对系统管理员写 FILE_DELETE 审计，前端必须二次确认。
 */
export const FILE_GOVERNANCE_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * AI 知识库管理开放给系统管理员与总经理。
 *
 * 知识文档直接影响帮助中心对所有学生的规则回答，属于平台内容而不是某个餐厅的
 * 经营数据；后端 AiKnowledgeAdminController 使用
 * {@code hasAnyRole('SYSTEM_ADMIN','GENERAL_MANAGER')}，前端隐藏入口不是安全边界。
 */
export const AI_KNOWLEDGE_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN', 'GENERAL_MANAGER']

/**
 * AI 场景与 Prompt 配置仅系统管理员可访问。
 *
 * 场景级超时、并发、每日配额与 Prompt 版本影响所有用户的模型行为与成本上限；
 * 后端 AiAdminConfigController 使用类级 {@code hasRole('SYSTEM_ADMIN')}，
 * 前端隐藏入口不是安全边界。
 */
export const AI_CONFIG_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

/**
 * 通知中心开放给全部运营角色。
 *
 * 消息本身由通知服务按 JWT 用户编号收敛到当前账号，前端不按角色过滤内容；
 * 这里只决定侧栏与路由入口是否可见。
 */
export const NOTIFICATION_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
  'GENERAL_MANAGER',
  'SYSTEM_ADMIN',
]

/**
 * 管理范围授予开放给餐厅经理与总经理。
 *
 * 经理只能授予本餐厅及其下属档口，总经理可授任意餐厅；服务端会按操作者范围
 * 逐项复核，越权返回 403。系统管理员与档口负责人不参与范围分配。
 */
export const SCOPE_ALLOWED_ROLES: readonly AdminRole[] = ['RESTAURANT_MANAGER', 'GENERAL_MANAGER']

/**
 * 工作台指标的数据来源权限。
 *
 * 工作台只按该矩阵决定“发起哪些请求、展示哪些待办”，模板里不再写角色判断。
 * 其中 `sales` 只给业务角色，系统管理员不请求销售报表；`accounts` 只给系统管理员，
 * 避免账号治理数据进入业务角色视图。服务端仍会逐接口复核角色与数据范围。
 */
export type WorkbenchMetric =
  | 'sales'
  | 'orderQueue'
  | 'refunds'
  | 'tickets'
  | 'accounts'
  | 'reportQueue'
  | 'coupons'
  | 'announcements'

/**
 * 每个工作台指标允许的角色。
 *
 * 复用页面已有的角色常量，避免新增一套与导航矩阵并行的权限配置；
 * 例如 `orderQueue` 与订单工作台一致，`reportQueue` 与举报受理一致。
 */
export const WORKBENCH_METRIC_ALLOWED_ROLES: Record<WorkbenchMetric, readonly AdminRole[]> = {
  sales: REPORT_ALLOWED_ROLES,
  orderQueue: ORDER_QUEUE_ALLOWED_ROLES,
  refunds: REFUND_ALLOWED_ROLES,
  tickets: TICKET_ALLOWED_ROLES,
  accounts: ACCOUNT_ALLOWED_ROLES,
  reportQueue: REPORT_QUEUE_ALLOWED_ROLES,
  // 平台经营总览：总经理工作台用优惠券与公告的当前生效数量补充营销视角。
  coupons: COUPON_ALLOWED_ROLES,
  announcements: ANNOUNCEMENT_ALLOWED_ROLES,
}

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
    name: 'reviews-platform',
    label: '全平台评价',
    description: '跨档口查看最新评价与讨论，用于平台舆情巡检；只读，不提供改删入口。',
    allowedRoles: PLATFORM_REVIEW_ALLOWED_ROLES,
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
    label: '账号治理',
    description: '检索账号，分配角色并启用或禁用账号；重新分配角色会使旧登录令牌立即失效。',
    allowedRoles: ACCOUNT_ALLOWED_ROLES,
  },
  {
    name: 'nickname-blacklist',
    label: '昵称黑名单',
    description: '维护违规昵称词条，处置时自动收录的原昵称也在这里补录或纠正。',
    allowedRoles: NICKNAME_BLACKLIST_ALLOWED_ROLES,
  },
  {
    name: 'report-queue',
    label: '举报受理',
    description: '按被举报次数处理评论、头像与昵称举报，更新受理状态。',
    allowedRoles: REPORT_QUEUE_ALLOWED_ROLES,
  },
  {
    name: 'image-blacklist',
    label: '图片黑名单',
    description: '查看被封图片与来源，预览证据、手动拉黑或解封。',
    allowedRoles: IMAGE_BLACKLIST_ALLOWED_ROLES,
  },
  {
    name: 'file-governance',
    label: '文件治理',
    description: '按文件键定位并逻辑删除文件，用于排障兜底；每次删除都会留下审计记录。',
    allowedRoles: FILE_GOVERNANCE_ALLOWED_ROLES,
  },
  {
    name: 'notifications',
    label: '通知中心',
    description: '查看当前账号收到的系统消息，并标记已读。',
    allowedRoles: NOTIFICATION_ALLOWED_ROLES,
  },
  {
    name: 'audit',
    label: '系统日志',
    description: '按时间与关键词检索管理操作审计流水，查看变更前后快照；只读，不可修改或删除。',
    allowedRoles: AUDIT_ALLOWED_ROLES,
  },
  {
    name: 'scopes',
    label: '管理范围',
    description: '为运营账号授予或撤销餐厅、档口管理范围，决定其能看到哪些业务数据。',
    allowedRoles: SCOPE_ALLOWED_ROLES,
  },
  {
    name: 'reports',
    label: '经营报表',
    description: '按管理范围查看销售额、订单数、客单价与菜品份数，支持时间筛选。',
    allowedRoles: REPORT_ALLOWED_ROLES,
  },
  {
    name: 'ai-feedback',
    label: 'AI 反馈统计',
    description: '查看回答反馈数量、模型负面率与高频原因。',
    allowedRoles: ['SYSTEM_ADMIN'],
  },
  {
    name: 'ai-knowledge',
    label: '知识库',
    description: '维护帮助中心知识文档，查看索引状态并重建向量。',
    allowedRoles: AI_KNOWLEDGE_ALLOWED_ROLES,
  },
  {
    name: 'ai-config',
    label: 'AI 场景与 Prompt',
    description: '配置场景启停、超时、并发与每日配额，管理 Prompt 版本并切换启用版本。',
    allowedRoles: AI_CONFIG_ALLOWED_ROLES,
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

/** 侧栏分组：只描述“显示顺序与分组标题”，不复制 allowedRoles 权限。 */
export interface AdminNavigationGroup {
  key: string
  label: string
  items: AdminNavigationItem[]
}

/** 单个角色的分组布局；names 只引用 ADMIN_NAVIGATION 的 name，权限仍由 allowedRoles 决定。 */
interface NavigationLayoutGroup {
  key: string
  label: string
  names: readonly string[]
}

/**
 * 四种运营角色的侧栏分组顺序。
 *
 * 设计原因：不同岗位每天处理的任务不同，平铺清单会让档口负责人先看到“餐厅管理”这类无权项；
 * 这里只调整顺序与标题，能否显示仍由 navigationForRole 按 allowedRoles 过滤，避免权限配置分叉。
 * 未出现在布局里的已授权页面会落到“其他”分组，防止后续新增页面时被静默隐藏。
 */
const ROLE_NAVIGATION_LAYOUT: Record<AdminRole, readonly NavigationLayoutGroup[]> = {
  STALL_MANAGER: [
    { key: 'messages', label: '消息', names: ['notifications'] },
    { key: 'work', label: '今日工作', names: ['orders', 'pickup', 'refunds'] },
    { key: 'catalog', label: '商品', names: ['windows'] },
    { key: 'feedback', label: '反馈', names: ['reviews'] },
    { key: 'data', label: '数据', names: ['reports'] },
  ],
  RESTAURANT_MANAGER: [
    { key: 'messages', label: '消息', names: ['notifications'] },
    { key: 'fulfillment', label: '履约', names: ['orders', 'pickup', 'refunds'] },
    { key: 'store', label: '门店与商品', names: ['restaurants', 'windows'] },
    { key: 'feedback', label: '反馈', names: ['reviews', 'tickets'] },
    { key: 'authorization', label: '授权', names: ['scopes'] },
    { key: 'data', label: '数据', names: ['stats', 'reports'] },
  ],
  GENERAL_MANAGER: [
    { key: 'messages', label: '消息', names: ['notifications'] },
    {
      key: 'governance',
      label: '平台治理',
      names: ['restaurants', 'refunds', 'reviews', 'reviews-platform', 'tickets'],
    },
    { key: 'marketing', label: '营销与内容', names: ['coupons', 'announcements', 'ai-knowledge'] },
    { key: 'authorization', label: '授权', names: ['scopes'] },
    { key: 'data', label: '数据', names: ['stats', 'reports'] },
  ],
  // 系统管理员按职责收口：账号与安全 → 内容治理 → 平台运营，消息是通用入口放最后。
  SYSTEM_ADMIN: [
    {
      key: 'accounts',
      label: '账号与安全',
      names: ['accounts', 'audit'],
    },
    {
      key: 'content',
      label: '内容治理',
      names: ['report-queue', 'image-blacklist', 'nickname-blacklist', 'file-governance', 'ai-knowledge', 'ai-config'],
    },
    { key: 'operations', label: '平台运营', names: ['announcements', 'tickets'] },
    { key: 'messages', label: '消息', names: ['notifications'] },
  ],
}

/**
 * 各角色工作台的“常用任务”优先顺序。
 *
 * 这里只给页面名称，最终仍通过 navigationForRole 过滤，因此不会出现“写了名称但角色无权”的入口；
 * 顺序体现岗位当天优先处理的事：档口先制作与核销，餐厅经理先处理退款与工单，总经理先看争议与反馈。
 */
const HOME_TASK_NAMES: Record<AdminRole, readonly string[]> = {
  STALL_MANAGER: ['orders', 'pickup', 'refunds'],
  RESTAURANT_MANAGER: ['refunds', 'tickets', 'orders'],
  GENERAL_MANAGER: ['refunds', 'reviews', 'tickets'],
  // 举报受理是系统管理员每天第一优先级的入口，侧栏还有待受理角标，工作台不能再被公告挤掉。
  SYSTEM_ADMIN: ['report-queue', 'accounts', 'tickets'],
}

/** 菜单与档口共用同一组角色边界，后端仍会再次校验具体管理范围。 */
export const CATALOG_ALLOWED_ROLES = WINDOW_ALLOWED_ROLES

/**
 * 菜单写权限：新建/编辑/改价/改分类/停用分类/换菜品图只给店主。
 *
 * 餐厅经理可进入菜单页查看，并保留单品紧急下架权；其余写操作由后端 403 拒绝。
 */
export const CATALOG_WRITE_ALLOWED_ROLES: readonly AdminRole[] = ['STALL_MANAGER']

/**
 * 商家待办通知分类的展示范围。
 *
 * 订单服务只向档口负责人与餐厅经理投递新单/退款待办；总经理和系统管理员
 * 不会收到这类站内信，通知设置中也不应出现一个永远没有内容的开关。
 */
export const MERCHANT_NOTIFICATION_ALLOWED_ROLES: readonly AdminRole[] = [
  'STALL_MANAGER',
  'RESTAURANT_MANAGER',
]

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

/** 判断当前角色是否允许加载某个工作台指标；页面据此决定是否发起请求。 */
export function workbenchMetricAllowed(
  roleCode: string | undefined,
  metric: WorkbenchMetric,
): boolean {
  return roleCanAccess(roleCode, WORKBENCH_METRIC_ALLOWED_ROLES[metric])
}

/** 返回角色可以访问的真实导航入口，不提供暂缺后端支持的伪页面。 */
export function navigationForRole(roleCode: string | undefined): AdminNavigationItem[] {
  return ADMIN_NAVIGATION.filter((item) => roleCanAccess(roleCode, item.allowedRoles))
}

/**
 * 按角色返回侧栏分组，空分组直接丢弃。
 *
 * 处理顺序：先用 allowedRoles 过滤出真实可访问页面，再按角色布局排列；
 * 布局里引用了但角色无权、或后端页面已下线的名称会被忽略，不会产生空链接。
 * 兜底“其他”分组保证新增页面即使漏配布局也仍能从侧栏进入，而不是只能手输 URL。
 */
export function navigationGroupsForRole(roleCode: string | undefined): AdminNavigationGroup[] {
  const role = asAdminRole(roleCode)
  if (!role) return []
  // 用 Map 保存待分配项，按名称取出后立即删除，便于最后识别未配置布局的页面。
  const remaining = new Map(navigationForRole(role).map((item) => [item.name, item]))
  const groups: AdminNavigationGroup[] = []
  for (const layout of ROLE_NAVIGATION_LAYOUT[role]) {
    const items: AdminNavigationItem[] = []
    for (const name of layout.names) {
      const item = remaining.get(name)
      if (!item) continue
      items.push(item)
      remaining.delete(name)
    }
    if (items.length > 0) groups.push({ key: layout.key, label: layout.label, items })
  }
  if (remaining.size > 0) {
    groups.push({ key: 'other', label: '其他', items: [...remaining.values()] })
  }
  return groups
}

/**
 * 返回工作台“常用任务”，默认最多三个。
 *
 * 先按角色优先顺序取页面，再按通用导航顺序补齐，保证任何角色都不会出现重复入口；
 * 返回值全部来自已授权导航项，点击后一定落到真实页面，不构造后端尚未支持的快捷操作。
 */
export function primaryTasksForRole(
  roleCode: string | undefined,
  limit = 3,
): AdminNavigationItem[] {
  const role = asAdminRole(roleCode)
  const allowed = navigationForRole(role ?? undefined)
  if (!role || allowed.length === 0) return []
  const byName = new Map(allowed.map((item) => [item.name, item]))
  const ordered: AdminNavigationItem[] = []
  const add = (item: AdminNavigationItem | undefined): void => {
    if (item && !ordered.includes(item)) ordered.push(item)
  }
  for (const name of HOME_TASK_NAMES[role]) {
    if (ordered.length >= limit) break
    add(byName.get(name))
  }
  for (const item of allowed) {
    if (ordered.length >= limit) break
    add(item)
  }
  return ordered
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
