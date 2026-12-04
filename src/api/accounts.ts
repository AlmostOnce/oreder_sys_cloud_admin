import { apiDownload, apiRequest, fetchCursorPage, toQueryString, type CursorPage } from './http.ts'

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
  /** 注销生效时间（ISO 字符串）：仅 72 小时冷静期内非空，用于展示「注销中」和撤销入口。 */
  deletionEffectiveAt: string | null
  /** 脱敏邮箱，历史账号或已注销账号为 null。 */
  email: string | null
  emailVerified: boolean
  createdAt: string
}

/**
 * 管理端开通邀请账号的结果，与后端 AdminAccountCreateResultVO 对齐。
 *
 * 管理员不设定密码：账号创建后处于「启用但邮箱未验证」状态，服务端签发一次性
 * 开通链接并直接返回，由管理员复制转交（不发送邮件）。inviteLink 为 null 表示
 * 账号已创建但链接生成失败，可用 resendAccountActivation 重新生成，不需要重新开通。
 */
export interface AdminAccountCreateResult {
  userUuid: string
  userNo: string
  username: string
  roleCode: string
  email: string
  inviteLink: string | null
}

/**
 * 开通邀请账号（仅系统管理员）。
 *
 * 只允许创建管理角色：学生账号由本人注册，服务端会拒绝 CUSTOMER。
 * 创建与签发链接是两步：链接生成失败不回滚账号，返回 inviteLink=null。
 */
export function createAdminAccount(input: {
  username: string
  email: string
  roleCode: Exclude<AccountRole, 'CUSTOMER'>
}): Promise<AdminAccountCreateResult> {
  return apiRequest('/users/admin/accounts', {
    method: 'POST',
    body: input,
  })
}

/** 重新生成开通链接；新链接生效后旧链接作废，账号已激活或已停用时服务端返回 404。 */
export function resendAccountActivation(userUuid: string): Promise<string> {
  return apiRequest(
    '/users/admin/accounts/' + encodeURIComponent(userUuid) + '/activation/resend',
    { method: 'POST' },
  )
}

/**
 * 单个账号的余额视图，与后端 AdminUserBalanceVO 对齐。
 *
 * 只有余额与支付密码设置状态；流水由 getUserBalanceRecords 单独分页读取，
 * 两者分开是因为余额只是一格数字，而流水可能很长，不适合塞进同一响应。
 * 管理端按账号核对退款与申诉，不做资金台账导出，服务端不提供列表级余额。
 */
export interface UserBalance {
  /** 账号当前余额（元），后端 BigDecimal 按 JSON 数字返回。 */
  balance: number
  /** 是否已设置支付密码；未设置时该账号不能使用余额支付。 */
  payPasswordSet: boolean
}

/**
 * 按账号查询余额（仅系统管理员）。
 *
 * 只读，不留审计；封禁中的账号同样可查——处理申诉时正需要看到这类账号。
 * 已注销账号由服务端返回 404，因此页面用「余额查询」而非「查看余额」表达操作。
 */
export function getUserBalance(userUuid: string, signal?: AbortSignal): Promise<UserBalance> {
  return apiRequest('/users/admin/accounts/' + encodeURIComponent(userUuid) + '/balance', {
    signal,
  })
}

/**
 * 管理端可见的一条余额流水，与后端 AdminBalanceRecordVO 对齐。
 *
 * 金额恒为正数，收/支方向由 changeType 决定：RECHARGE / REFUND 入账，
 * PAY / WRITE_OFF 出账。bizType 与 originalBizRef 是管理端判断
 * 「这笔钱从哪来、退到哪去」的关键，本人端流水契约不包含这两项。
 */
export interface AdminBalanceRecord {
  recordId: number
  /** RECHARGE 充值 / PAY 消费 / REFUND 退款 / WRITE_OFF 注销清零。 */
  changeType: 'RECHARGE' | 'PAY' | 'REFUND' | 'WRITE_OFF' | string
  amount: number
  balanceAfter: number
  /** MOCK_RECHARGE / PAYMENT / PAYMENT_REFUND / ACCOUNT_DELETION。 */
  bizType: string
  bizRef: string
  /** 退款对应的原支付单号；非退款流水为 null。 */
  originalBizRef: string | null
  remark: string
  createdAt: string
}

/** 管理端余额流水分页；游标为上一页最后一条的 recordId。 */
export interface AdminBalanceRecordPage {
  items: AdminBalanceRecord[]
  nextCursor: number | null
  hasMore: boolean
}

/**
 * 按账号分页查询余额流水（仅系统管理员）。
 *
 * 只读，不留审计；封禁账号同样可查。翻页必须用响应里的 nextCursor 作为
 * beforeId 继续加载，不能用页码偏移——翻页期间新增流水会导致重复或漏项。
 */
export function getUserBalanceRecords(
  userUuid: string,
  query: { type?: string; beforeId?: number | null; limit?: number } = {},
  signal?: AbortSignal,
): Promise<AdminBalanceRecordPage> {
  return apiRequest(
    '/users/admin/accounts/' +
      encodeURIComponent(userUuid) +
      '/balance/records' +
      toQueryString({
        type: query.type,
        beforeId: query.beforeId,
        limit: query.limit ?? 20,
      }),
    { signal },
  )
}

/** 账号目录筛选条件；切换任一筛选后必须丢弃旧游标。 */
export interface AccountDirectoryQuery {
  keyword?: string
  /**
   * 账号对外标识的精确定位，仅用于从举报受理等页面跳转过来时锁定单个账号。
   * 不作为页面上的常规检索维度；服务端按精确值匹配，找不到时返回空页。
   */
  userUuid?: string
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
      userUuid: query.userUuid,
      roleCode: query.roleCode,
      status: query.status,
      cursor: query.cursor,
      size: 20,
    },
    signal,
  )
}

/**
 * 按当前筛选条件导出账号目录 CSV。
 *
 * 条件与列表完全一致，服务端仍输出脱敏邮箱并记录 ACCOUNT_EXPORT；
 * 上限 5000 条，超出返回 409，调用方应提示缩小筛选条件而不是截断文件。
 */
export function exportAccountDirectory(
  query: AccountDirectoryQuery = {},
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string | null }> {
  return apiDownload(
    '/users/admin/directory/export' +
      toQueryString({
        keyword: query.keyword,
        userUuid: query.userUuid,
        roleCode: query.roleCode,
        status: query.status,
      }),
    { signal },
  )
}

/**
 * 按勾选账号导出账号信息 CSV。
 *
 * 与筛选导出共用脱敏规则，邮箱不可还原；账号集合用 POST 请求体传递，
 * 避免几十个 UUID 拼进 URL。服务端按勾选顺序输出，超过 5000 个账号返回 409，
 * 调用方应提示减少选择而不是截断文件。
 */
export function exportSelectedAccounts(
  userUuids: string[],
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string | null }> {
  return apiDownload('/users/admin/directory/export', {
    method: 'POST',
    body: { userUuids },
    signal,
  })
}

/**
 * 流水导出允许勾选的最大账号数。
 *
 * 与服务端业务层保持一致，只用于页面提前提示；最终的账号数、行数上限仍由
 * 服务端校验并以 400/409 返回，前端不得据此认为导出一定成功。
 */
export const LEDGER_EXPORT_ACCOUNT_LIMIT = 200

/**
 * 按勾选账号导出余额流水 CSV。
 *
 * 流水是资金明细，只允许逐个勾选账号后导出，不提供按筛选条件一次性导出；
 * 服务端按账号数（200）与总行数（5000）双重设限，超限直接报错，不截断文件。
 */
export function exportAccountLedger(
  userUuids: string[],
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string | null }> {
  return apiDownload('/users/admin/ledger/export', {
    method: 'POST',
    body: { userUuids },
    signal,
  })
}

/**
 * 批量导入的单行结果，与后端 AccountImportRowVO 对齐。
 *
 * 预览时 `applied` 恒为 false；执行时状态成功而角色失败也会保留 `applied=true`，
 * 由 `errors` 说明哪一步没有完成。
 */
export interface AccountImportRow {
  /** CSV 行号，表头为第 1 行。 */
  line: number
  identifier: string | null
  username: string | null
  currentRoleCode: string | null
  currentStatusLabel: string | null
  targetRoleCode: string | null
  targetStatusLabel: string | null
  /** 是否唯一匹配到账号；已注销或本人账号也会匹配，但会在 errors 中说明原因。 */
  matched: boolean
  /** 是否存在需要执行的变更。 */
  changed: boolean
  /** 是否已实际写入至少一项变更。 */
  applied: boolean
  errors: string[]
}

/** 批量导入整体结果，与后端 AccountImportResultVO 对齐。 */
export interface AccountImportResult {
  total: number
  validCount: number
  changeCount: number
  errorCount: number
  appliedCount: number
  rows: AccountImportRow[]
}

/**
 * 预览批量导入，不写库。
 *
 * 仅更新已有账号的角色与状态，不创建账号；单次最多 500 行。
 * 表头错误、行数超限等问题由服务端按 400 返回，逐行问题在 `rows[].errors` 中给出。
 */
export function previewAccountImport(csv: string): Promise<AccountImportResult> {
  return apiRequest('/users/admin/directory/import/preview', {
    method: 'POST',
    body: { csv },
  })
}

/**
 * 执行批量导入。
 *
 * 服务端会重新解析与校验；存在错误行时整份不执行并返回 400，
 * 因此调用方必须先预览并把错误行修正到 0。
 */
export function applyAccountImport(csv: string): Promise<AccountImportResult> {
  return apiRequest('/users/admin/directory/import', {
    method: 'POST',
    body: { csv },
  })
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
 * 管理员代为发起注销。
 *
 * 复用学生端的 72 小时冷静期：提交后目标账号全部登录令牌立即失效，冷静期内可撤销，
 * 到期复核后匿名化并清零余额。只能对启用账号操作；封禁账号、本人账号、最后一个
 * 启用的系统管理员，以及仍有未结订单/退款/工单或余额超限的账号会被服务端以 409
 * 拒绝。已有待生效申请时返回原生效时间，不重置冷静期。
 */
export function initiateAccountDeletion(userUuid: string): Promise<{ effectiveAt: string }> {
  return apiRequest('/users/admin/accounts/' + encodeURIComponent(userUuid) + '/deletion', {
    method: 'POST',
  })
}

/**
 * 撤销待生效的注销申请。
 *
 * 没有待生效申请时按成功返回（幂等）；注销已生效返回 409，页面应提示已完成。
 * 撤销不改变账号状态，也不恢复已失效的令牌——目标账号需要用密码重新登录。
 */
export function cancelAccountDeletion(userUuid: string): Promise<null> {
  return apiRequest('/users/admin/accounts/' + encodeURIComponent(userUuid) + '/deletion', {
    method: 'DELETE',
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
  /** 处置后的昵称（固定「违规昵称#16位标记」，由服务端生成）。 */
  nickname: string
  /** 原昵称是否已进入黑名单。 */
  blacklisted: boolean
  /** 实际执行的处罚：WARN / AUTO_BAN_7D。 */
  violation: 'WARN' | 'AUTO_BAN_7D' | string
}

/**
 * 一键重置违规昵称（台账 B5）。
 *
 * 新昵称固定由服务端生成「违规昵称#16位标记」，不保留原昵称，管理员不能指定；请求无请求体。
 * 处置同时把原昵称收进黑名单并作废目标账号全部令牌（所有端需重新登录），
 * 30 天内再次违规会由服务端自动封禁 7 天。
 */
export function resetUserNickname(userUuid: string): Promise<NicknameResetResult> {
  return apiRequest('/users/' + encodeURIComponent(userUuid) + '/nickname/reset', {
    method: 'POST',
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

/**
 * 批量账号摘要，与后端 UserAccountBriefVO 对齐。
 *
 * 只用于把其它管理页面里的用户 ID 解析成可读姓名。已注销账号也会返回，
 * 页面据 deleted 显示「账号已注销」，避免只剩一个无法解释的数字。
 */
export interface AccountBrief {
  userId: number
  userUuid: string
  userNo: string
  username: string
  roleCode: string
  status: number
  deleted: boolean
}

/**
 * 按内部用户主键批量读取账号摘要（仅系统管理员）。
 *
 * 参数用逗号拼接：调用方单次不应超过 100 个 ID，服务端会再次校验。
 * 空数组直接返回空结果，减少一次无意义的请求。
 */
export async function getAccountBriefs(ids: number[], signal?: AbortSignal): Promise<AccountBrief[]> {
  const unique = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))]
  if (unique.length === 0) return []
  const query = toQueryString({ ids: unique.join(',') })
  return apiRequest('/users/admin/accounts/brief' + query, { signal })
}
