import type {
  AdminProfile,
  Captcha,
  LoginCredentials,
  SessionStorage,
  StoredSession,
  TokenPair,
} from './contracts.ts'
import { ApiClient } from './http.ts'
import { ApiError, AuthenticationError } from './errors.ts'
import { canAccessAdmin } from './policy.ts'
import { clearSession, readSession, saveSession } from './storage.ts'
import { notify } from '../admin/feedback.ts'
import { describeApiError } from '../api/error-describe.ts'

/** 认证状态公开快照不包含任何令牌，供 Pinia 与视图安全展示。 */
export interface AuthSnapshot {
  profile: AdminProfile | null
  authenticated: boolean
}

/**
 * 身份恢复结果。
 *
 * authenticated：会话有效并已取回资料；
 * anonymous：服务端明确拒绝（无本地会话、401、角色不符），本地会话已清除；
 * unavailable：网络中断、超时或 5xx 等瞬时故障，无法判断会话是否有效，本地会话必须保留以便重试。
 */
export type RestoreOutcome = 'authenticated' | 'anonymous' | 'unavailable'

/** 管理端登录、身份恢复、令牌轮换与注销的唯一协调入口。 */
export class AuthSession {
  private session: StoredSession | null = null
  private profile: AdminProfile | null = null
  private revision = 0
  private refreshFlight: Promise<string> | null = null
  private restoreFlight: Promise<RestoreOutcome> | null = null
  private readonly listeners = new Set<(snapshot: AuthSnapshot) => void>()

  constructor(
    private readonly api: ApiClient,
    private readonly storage: SessionStorage,
    private readonly now: () => number = Date.now,
  ) {}

  /** 订阅不含令牌的认证快照，并立即收到当前状态。 */
  subscribe(listener: (snapshot: AuthSnapshot) => void): () => void {
    this.listeners.add(listener)
    listener(this.snapshot())
    return () => this.listeners.delete(listener)
  }

  /** 获取新的图片验证码；验证码接口允许匿名访问。 */
  fetchCaptcha(signal?: AbortSignal): Promise<Captcha> {
    return this.api.request<Captcha>('/auth/captcha', { signal })
  }

  /** 使用账号、密码和一次性验证码建立管理端会话。 */
  async signIn(credentials: LoginCredentials): Promise<AdminProfile> {
    const revision = ++this.revision
    this.clearState(false)

    const tokens = await this.api.request<TokenPair>('/auth/login', {
      method: 'POST',
      // 显式构造新契约，避免误传已废弃的 username；密码保持原样，不进行裁剪。
      body: {
        account: credentials.account.trim().toLowerCase(),
        password: credentials.password,
        captchaId: credentials.captchaId,
        captchaCode: credentials.captchaCode.trim(),
      },
    })
    const nextSession = createStoredSession(tokens, this.now())
    this.session = nextSession
    saveSession(this.storage, nextSession)

    try {
      const profile = await this.fetchProfile()
      if (!canAccessAdmin(profile)) {
        await this.revokeCurrentSession(revision)
        throw new AuthenticationError('此账号属于顾客角色，不能登录管理端。')
      }
      if (revision !== this.revision) throw new AuthenticationError('登录状态已改变，请重新登录。')

      this.profile = profile
      this.emit()
      return profile
    } catch (error) {
      if (revision === this.revision) {
        await this.revokeCurrentSession(revision)
      }
      throw error
    }
  }

  /** 检查会话存储、续期临期令牌并从后端重新加载用户身份。 */
  restore(): Promise<RestoreOutcome> {
    if (this.restoreFlight) return this.restoreFlight

    const task = this.restoreSession()
    this.restoreFlight = task
    void task
      .finally(() => {
        if (this.restoreFlight === task) this.restoreFlight = null
      })
      .catch(() => undefined)
    return task
  }

  /** 使用经授权的 JWT 访问业务 API，401 时刷新一次并重放原请求一次。 */
  async request<T>(
    path: string,
    options: {
      method?: string
      body?: unknown
      headers?: Record<string, string>
      signal?: AbortSignal
    } = {},
  ): Promise<T> {
    const revision = this.revision
    const accessToken = await this.getValidAccessToken()

    try {
      return await this.api.request<T>(path, { ...options, accessToken })
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error
      if (revision !== this.revision) throw new AuthenticationError('登录状态已改变，请重试。')

      const renewedToken =
        this.session?.accessToken !== accessToken
          ? this.session?.accessToken
          : await this.refreshAccessToken()
      if (!renewedToken) throw new AuthenticationError('登录已过期，请重新登录。')

      return this.api.request<T>(path, { ...options, accessToken: renewedToken })
    }
  }

  /**
   * 下载二进制文件（审计导出、账号与流水导出等）。
   *
   * 刷新逻辑与 {@link request} 完全一致：401 时先尝试复用已刷新的令牌，再刷新一次并重放。
   * 不复用 request 是因为它固定按 JSON 解析响应，CSV 会被当成解析失败。
   * 勾选账号数量较多时用 POST 加 JSON 请求体传递账号集合；重放时沿用同一
   * method/body，保证 401 恢复后请求内容不变。
   */
  async download(
    path: string,
    options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
  ): Promise<{ blob: Blob; filename: string | null }> {
    const revision = this.revision
    const accessToken = await this.getValidAccessToken()

    try {
      return await this.api.requestBlob(path, { ...options, accessToken })
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error
      if (revision !== this.revision) throw new AuthenticationError('登录状态已改变，请重试。')

      const renewedToken =
        this.session?.accessToken !== accessToken
          ? this.session?.accessToken
          : await this.refreshAccessToken()
      if (!renewedToken) throw new AuthenticationError('登录已过期，请重新登录。')

      return this.api.requestBlob(path, { ...options, accessToken: renewedToken })
    }
  }

  /** 撤销当前 Refresh Token，只有服务端确认后才清除本地状态。 */
  async signOut(): Promise<void> {
    const session = this.session ?? readSession(this.storage, this.now())
    if (!session) {
      this.clearState(true)
      return
    }

    const revision = this.revision
    const accessToken = await this.getValidAccessToken()
    await this.api.request<null>('/auth/logout', {
      method: 'POST',
      accessToken,
      body: { refreshToken: this.session?.refreshToken ?? session.refreshToken },
    })

    if (revision === this.revision) this.clearState(true)
  }

  /** 当前已登录身份；未初始化或无有效登录态时返回 null。 */
  currentProfile(): AdminProfile | null {
    return this.profile
  }

  /**
   * 取得当前有效的访问令牌，供管理端在明确的用户操作下复制到剪贴板。
   *
   * <p>令牌平时只在会话内部与 sessionStorage 之间流转，Pinia 与视图都拿不到字符串；
   * 这里是唯一一处对外开口，因此只返回 Access Token，不返回 Refresh Token：
   * Refresh Token 具备长期续期能力，把它复制出去等同于交出账号的长期凭据。</p>
   *
   * <p>复用与业务请求相同的有效期判定：Access Token 临近过期时先完成一次共享刷新，
   * 保证复制到剪贴板的是当下可用令牌，而不是即将失效的旧值。刷新由 refreshFlight
   * 去重，与其它并发请求共用同一次轮换，不会重复消耗 Refresh Token。</p>
   *
   * @returns 当前有效的 Access Token。
   * @throws AuthenticationError 无本地会话、Refresh Token 已过期或刷新失败时抛出，调用方据此提示用户。
   */
  async currentAccessToken(): Promise<string> {
    return this.getValidAccessToken()
  }

  /** 从本地和内存中同时移除身份与令牌。 */
  clear(): void {
    this.clearState(true)
  }

  /** 读取并校验服务端身份；只有服务端明确拒绝时才清除会话，瞬时故障保留会话供重试。 */
  private async restoreSession(): Promise<RestoreOutcome> {
    const stored = readSession(this.storage, this.now())
    if (!stored) {
      this.clearState(true)
      return 'anonymous'
    }

    const revision = ++this.revision
    this.session = stored
    try {
      const profile = await this.fetchProfile()
      if (revision !== this.revision) return 'anonymous'
      if (!canAccessAdmin(profile)) throw new AuthenticationError('该账号没有管理端访问权限。')

      this.profile = profile
      this.emit()
      return 'authenticated'
    } catch (error) {
      // 网关未启动、请求超时或服务端 5xx 不能证明会话失效：保留本地令牌与内存状态，
      // 返回 unavailable，让上层不把初始化标记为完成，下次导航时重新尝试恢复。
      // 其余错误（401、角色不符、令牌格式异常）属于明确拒绝，必须清除会话避免反复请求。
      if (isTransientApiFailure(error)) return 'unavailable'
      if (revision === this.revision) this.clearState(true)
      return 'anonymous'
    }
  }

  /** 查询服务端资料，并用资料中的真实角色判定管理端访问资格。 */
  private async fetchProfile(): Promise<AdminProfile> {
    return this.request<AdminProfile>('/users/me/profile')
  }

  /** 在令牌临近过期时先执行单次共享刷新。 */
  private async getValidAccessToken(): Promise<string> {
    const session = this.session
    if (!session || session.refreshExpiresAt <= this.now()) {
      this.clearState(true)
      throw new AuthenticationError('登录已过期，请重新登录。')
    }

    if (session.accessExpiresAt - this.now() > 30_000) return session.accessToken
    return this.refreshAccessToken()
  }

  /** 同一时刻所有并发请求共享一次 Refresh Token 轮换。 */
  private refreshAccessToken(): Promise<string> {
    if (this.refreshFlight) return this.refreshFlight

    const task = this.performRefresh()
    this.refreshFlight = task
    void task
      .finally(() => {
        if (this.refreshFlight === task) this.refreshFlight = null
      })
      .catch(() => undefined)
    return task
  }

  /** 调用后端刷新接口并原子替换本地双令牌。 */
  private async performRefresh(): Promise<string> {
    const previous = this.session ?? readSession(this.storage, this.now())
    if (!previous || previous.refreshExpiresAt <= this.now()) {
      this.clearState(true)
      throw new AuthenticationError('登录已过期，请重新登录。')
    }

    const revision = this.revision
    try {
      const tokens = await this.api.request<TokenPair>('/auth/refresh', {
        method: 'POST',
        body: { refreshToken: previous.refreshToken },
      })
      if (revision !== this.revision) throw new AuthenticationError('登录状态已改变，请重新登录。')

      const next = createStoredSession(tokens, this.now())
      this.session = next
      saveSession(this.storage, next)
      return next.accessToken
    } catch (error) {
      // 只有服务端明确拒绝刷新（如 Refresh Token 已失效）才清除会话；
      // 网络中断、超时或 5xx 属于瞬时故障，保留双令牌等待下次重试，避免一次抖动就要求重新登录。
      if (revision === this.revision && !isTransientApiFailure(error)) {
        // 被管理员强制下线时后端文案是「您的账号已被管理员强制下线，请重新登录」，
        // 这里原样 toast 出来，避免管理员只看到页面报错却不知道登录态为什么没了。
        notify(describeApiError(error, '登录已失效，请重新登录。'), 'error')
        this.clearState(true)
      }
      throw error
    }
  }

  /** 注销角色不允许访问管理端的新会话，失败也不留下可用的前端身份。 */
  private async revokeCurrentSession(revision: number): Promise<void> {
    const session = this.session
    try {
      if (session) {
        await this.api.request<null>('/auth/logout', {
          method: 'POST',
          accessToken: session.accessToken,
          body: { refreshToken: session.refreshToken },
        })
      }
    } catch {
      // 角色门禁已在前端拒绝；撤销失败时仍必须清除本地敏感令牌。
    } finally {
      if (revision === this.revision) this.clearState(true)
    }
  }

  /** 发布公开快照；订阅者永远拿不到 Token。 */
  private emit(): void {
    const snapshot = this.snapshot()
    this.listeners.forEach((listener) => listener(snapshot))
  }

  /** 构造无 Token 的视图状态。 */
  private snapshot(): AuthSnapshot {
    return { profile: this.profile, authenticated: this.profile !== null }
  }

  /** 清空内存身份与令牌，并按调用方要求更新会话版本。 */
  private clearState(invalidateRequests: boolean): void {
    if (invalidateRequests) this.revision += 1
    this.session = null
    this.profile = null
    clearSession(this.storage)
    this.emit()
  }
}

/** 校验后端令牌响应并计算绝对有效期。 */
function createStoredSession(tokens: TokenPair, now: number): StoredSession {
  const hasValidTokens =
    typeof tokens.accessToken === 'string' &&
    tokens.accessToken.length > 0 &&
    typeof tokens.refreshToken === 'string' &&
    tokens.refreshToken.length > 0
  const hasValidExpiry =
    Number.isFinite(tokens.expiresIn) &&
    tokens.expiresIn > 0 &&
    Number.isFinite(tokens.refreshExpiresIn) &&
    tokens.refreshExpiresIn > 0

  if (!hasValidTokens || !hasValidExpiry) {
    throw new AuthenticationError('认证服务返回的令牌信息不完整，请稍后重试。')
  }

  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessExpiresAt: now + tokens.expiresIn * 1000,
    refreshExpiresAt: now + tokens.refreshExpiresIn * 1000,
  }
}

/**
 * 判断请求失败是否属于瞬时故障。
 *
 * 网络不可达（status 0）、请求超时（408）和服务端 5xx 都不能证明会话已被服务端拒绝，
 * 因此这些错误既不清除本地会话，也不把初始化标记为完成，留给下次导航重试。
 * 401/403 等明确拒绝不在此列，必须按会话失效处理。
 */
function isTransientApiFailure(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status >= 500)
  )
}
