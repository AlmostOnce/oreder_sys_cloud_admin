import { apiRequest, fetchCursorPage, toQueryString, type CursorPage } from './http.ts'

/**
 * 账号管理与数据范围授予的管理端契约。
 *
 * 职责：集中声明账号目录检索、范围候选检索、改角色、启停账号、强制下线与数据范围读写。
 * 边界：角色与数据范围的服务端唯一事实来源仍是 user-service；前端只做入口展示，
 * 不缓存令牌，也不根据本地角色推断越权结果。账号目录只对系统管理员开放，
 * 范围候选只对餐厅经理与总经理开放，具体可见账号集合由服务端按范围裁剪。
 */

/** 后端 `RoleCode` 的全集；CUSTOMER 也可作为改角色目标，用于撤销管理身份。 */
export type AccountRole =
  'CUSTOMER' | 'STALL_MANAGER' | 'RESTAURANT_MANAGER' | 'GENERAL_MANAGER' | 'SYSTEM_ADMIN'

/** 账号摘要，与后端 AdminUserSummaryVO 对齐；邮箱由服务端脱敏。 */
export interface AdminUserSummary {
  userUuid: string
  userNo: string
  username: string
  roleCode: AccountRole | string
  /** 1 启用，0 封禁。 */
  status: number
  /** 封禁截止时间（ISO 字符串）：仅封禁时可见；null 结合 status 判断是永久封禁或未封禁。 */
  bannedUntil: string | null
  /** 脱敏邮箱，历史账号或已注销账号为 null。 */
  email: string | null
  emailVerified: boolean
  createdAt: string
}

/** 账号目录筛选条件；切换任一筛选后必须丢弃旧游标。 */
export interface AccountDirectoryQuery {
  keyword?: string
  roleCode?: string
  status?: number
  cursor?: string | null
}

/** 范围候选筛选条件；候选集合已由服务端按操作者范围收敛。 */
export interface ScopeCandidateQuery {
  keyword?: string
  cursor?: string | null
}

/** 读取账号目录；仅系统管理员可用。 */
export function listAccountDirectory(
  query: AccountDirectoryQuery = {},
  signal?: AbortSignal,
): Promise<CursorPage<AdminUserSummary>> {
  return fetchCursorPage<AdminUserSummary>(
    '/users/admin/directory',
    {
      keyword: query.keyword,
      roleCode: query.roleCode,
      status: query.status,
      cursor: query.cursor,
      size: 20,
    },
    signal,
  )
}

/**
 * 读取可授予范围的候选账号。
 *
 * 总经理得到全平台账号；餐厅经理只得到已在本餐厅或其档口范围内的账号。
 * 两条路径都只返回可持有数据范围的档口负责人、餐厅经理与总经理，顾客与系统管理员
 * 不会出现在候选中；因此这里不提供“按餐厅筛选”参数，避免前端误以为可以扩大范围。
 */
export function listScopeCandidates(
  query: ScopeCandidateQuery = {},
  signal?: AbortSignal,
): Promise<CursorPage<AdminUserSummary>> {
  return fetchCursorPage<AdminUserSummary>(
    '/users/admin/scope-candidates',
    { keyword: query.keyword, cursor: query.cursor, size: 20 },
    signal,
  )
}

/**
 * 修改账号角色。
 *
 * 服务端会递增凭据版本，使该账号已签发的 Access Token 立即失效；
 * 页面必须提前告知被改角色的账号需要重新登录。
 */
export function updateUserRole(
  userUuid: string,
  roleCode: AccountRole,
): Promise<{ userUuid: string; userNo: string; username: string; roleCode: string }> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/role', {
    method: 'PUT',
    body: { roleCode },
  })
}

/**
 * 封禁或解封账号（违规处置方案 §2）。
 *
 * 封禁可携带截止时间（ISO 字符串），缺省表示永久封禁；解封必须不传。
 * 封禁即时生效（存量令牌下一次请求即失效）；到期由登录惰性解封自动恢复。
 * 封禁最后一个启用的系统管理员会被后端以 409 拒绝。
 */
export function updateUserStatus(
  userUuid: string,
  status: 0 | 1,
  bannedUntil?: string,
): Promise<null> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/status', {
    method: 'PATCH',
    body: status === 0 ? { status, ...(bannedUntil ? { bannedUntil } : {}) } : { status },
  })
}

/**
 * 一条活动会话。
 *
 * 后端只返回随机 sessionId，不返回 Refresh Token；sessionId 仅用于"踢掉这一台"，
 * 即使出现在浏览器历史或日志里也不能换成访问令牌。
 */
export interface UserSession {
  sessionId: string
  /** 由 User-Agent 推导的设备标签，首次登录前生成的老会话为「未知设备」。 */
  deviceLabel: string
  clientIp: string | null
  /** 会话链首次签发时间。 */
  issuedAt: string | null
  /** 最近活动时间。 */
  lastActiveAt: string | null
  /** 当前令牌过期时间；到期后需重新登录，不算"还开着"。 */
  expiresAt: string
}

/**
 * 查询指定账号仍有效的会话。
 *
 * 只读：会话随刷新不断变化，逐次留痕会淹没真正改变状态的动作。
 */
export function listUserSessions(
  userUuid: string,
  signal?: AbortSignal,
): Promise<UserSession[]> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/sessions', { signal })
}

/**
 * 只下线其中一台设备。
 *
 * 服务端删除这一个 Refresh Token，其它设备继续可用；与 revokeUserSessions 的
 * "全部作废"是两种粒度，不能互相替代。返回 false 表示会话已被刷新淘汰或已过期，
 * 页面应提示刷新列表而不是报失败。
 */
export function revokeUserSession(userUuid: string, sessionId: string): Promise<boolean> {
  return apiRequest(
    '/users/' + encodeURIComponent(userUuid) + '/sessions/' + encodeURIComponent(sessionId),
    { method: 'DELETE' },
  )
}

/**
 * 强制账号下线。
 *
 * 服务端只递增凭据版本，不碰账号状态与角色：该账号手上的 Access Token 与
 * Refresh Token 会一起失效，必须重新登录。与"停用"的区别是账号本身仍可用，
 * 不需要再启用——这也是它不能替代、也不该用启停凑的原因。
 */
export function revokeUserSessions(userUuid: string): Promise<null> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/sessions/revoke', {
    method: 'POST',
  })
}

/**
 * 一键封禁违规头像（台账 B4）。
 *
 * 接口名沿用后端 `/avatar/reset`，语义是「封禁该头像内容并回落默认头像」。
 * 服务端按「内容」封禁：头像的内容哈希进入文件服务黑名单，同一张图换任何文件键、
 * 传到任何业务位都无法再上传；随后删除原文件（直链立即 404）并清空头像引用，
 * 评论/评价读实时头像，全端展示立即回落系统默认头像。目标未设置自定义头像
 * 会被后端以 409 拒绝。
 */
export function resetUserAvatar(userUuid: string): Promise<null> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/avatar/reset', {
    method: 'POST',
  })
}

/** 违规昵称处置结果，与后端 NicknameResetVO 对齐。 */
export interface NicknameResetResult {
  /** 处置后的昵称（原名#16位标记 或 管理员指定名）。 */
  nickname: string
  /** 原昵称是否已进入黑名单。 */
  blacklisted: boolean
  /** 实际执行的处罚：WARN / AUTO_BAN_7D。 */
  violation: 'WARN' | 'AUTO_BAN_7D' | string
}

/**
 * 一键重置违规昵称（台账 B5）。
 *
 * 缺省生成「原名#16位标记」；`replacement` 为管理员指定的新昵称（2-64 字，豁免黑名单）。
 * 处置同时把原昵称收进黑名单并作废目标账号全部令牌（所有端需重新登录），
 * 30 天内再次违规会由服务端自动封禁 7 天。
 */
export function resetUserNickname(
  userUuid: string,
  replacement?: string,
): Promise<NicknameResetResult> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/nickname/reset', {
    method: 'POST',
    body: replacement ? { replacement } : {},
  })
}

/** 昵称黑名单词条，与后端 NicknameBlacklistDO 对齐。 */
export interface NicknameBlacklistTerm {
  id: number
  term: string
  /** 匹配键：NFKC + 去空白 + 小写，由服务端生成。 */
  normalized: string
  /** MANUAL 人工录入 / RESET 处置自动收录。 */
  source: 'MANUAL' | 'RESET' | string
  /** 1 生效，0 停用。 */
  enabled: number
  note: string
  createdAt: string
}

/** 读取昵称黑名单词条列表。 */
export function listNicknameBlacklist(
  query: { keyword?: string; enabled?: boolean } = {},
  signal?: AbortSignal,
): Promise<NicknameBlacklistTerm[]> {
  // apiRequest 不带 query 参数，条件用 toQueryString 拼进路径；
  // enabled=false 是合法过滤值，不能用真值判断丢弃。
  const qs = toQueryString({
    keyword: query.keyword || undefined,
    // enabled=false 是合法过滤值，转成字符串交给统一查询串拼接。
    enabled: query.enabled === undefined ? undefined : String(query.enabled),
  })
  return apiRequest('/moderation/nickname-blacklist' + qs, { signal })
}

/** 人工录入昵称黑名单词条；重复词条（含空格/全角变体）返回 409。 */
export function addNicknameBlacklistTerm(
  term: string,
  note?: string,
): Promise<NicknameBlacklistTerm> {
  return apiRequest('/moderation/nickname-blacklist', {
    method: 'POST',
    body: { term, ...(note ? { note } : {}) },
  })
}

/** 启停昵称黑名单词条；停用后该词立即可用，已有昵称不受影响。 */
export function setNicknameBlacklistEnabled(id: number, enabled: boolean): Promise<null> {
  return apiRequest('/moderation/nickname-blacklist/' + id, {
    method: 'PATCH',
    body: { enabled },
  })
}

/** 删除昵称黑名单词条。 */
export function deleteNicknameBlacklistTerm(id: number): Promise<null> {
  return apiRequest('/moderation/nickname-blacklist/' + id, {
    method: 'DELETE',
  })
}

/** 范围类型，与后端 DataScopeType 一致。 */
export type ScopeType = 'WINDOW' | 'RESTAURANT' | 'PLATFORM'

/** 用户数据范围记录，与后端 UserScopeAdminVO 对齐。 */
export interface UserScope {
  scopeId: number
  scopeType: ScopeType | string
  /** WINDOW 为档口 ID，RESTAURANT 为餐厅 ID，PLATFORM 固定为 0。 */
  scopeRef: number
}

/** 覆盖式写入的范围条目。 */
export interface ScopeSaveItem {
  scopeType: ScopeType
  /** PLATFORM 由服务端规范化为 0，可省略。 */
  scopeRef: number | null
}

/** 读取指定用户当前持有的数据范围。 */
export function listUserScopes(userUuid: string, signal?: AbortSignal): Promise<UserScope[]> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/scopes', { signal })
}

/**
 * 覆盖式保存指定用户的数据范围。
 *
 * 请求即该用户最终持有的全部范围，必须包含希望保留的既有范围；
 * 空数组表示清空。服务端会逐项校验是否越出操作者自身范围。
 */
export function replaceUserScopes(userUuid: string, scopes: ScopeSaveItem[]): Promise<UserScope[]> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/scopes', {
    method: 'PUT',
    body: { scopes },
  })
}

/** 撤销指定用户的一条数据范围；范围记录必须属于该用户。 */
export function revokeUserScope(userUuid: string, scopeId: number): Promise<null> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/scopes/' + scopeId, {
    method: 'DELETE',
  })
}
