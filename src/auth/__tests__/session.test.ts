import { describe, expect, it, vi } from 'vitest'
import type { AdminProfile, SessionStorage, StoredSession, TokenPair } from '../contracts.ts'
import { AuthSession } from '../session.ts'
import { ApiClient } from '../http.ts'
import { SESSION_STORAGE_KEY, saveSession } from '../storage.ts'

/**
 * AuthSession 最小回归用例。
 *
 * 关注三类高风险行为：401 时共享一次刷新并重放请求、刷新失败或角色不符时清除会话、
 * 网络等瞬时故障时保留本地会话供下次恢复。测试用注入的假 fetch 和内存存储隔离浏览器环境。
 */

/** 固定时钟，避免真实时间影响绝对值到期判断。 */
const NOW = 1_000_000

/** 测试用内存会话存储，行为与浏览器 sessionStorage 一致，便于断言是否被清除。 */
function createStorage(): SessionStorage {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    },
    removeItem: (key) => {
      values.delete(key)
    },
  }
}

/** 构造一份尚未过期的本地双令牌会话。 */
function createStoredSession(overrides: Partial<StoredSession> = {}): StoredSession {
  return {
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    accessExpiresAt: NOW + 60_000,
    refreshExpiresAt: NOW + 600_000,
    ...overrides,
  }
}

/** 构造服务端公开用户资料，默认是允许进入管理端的餐厅经理。 */
function createProfile(roleCode = 'RESTAURANT_MANAGER'): AdminProfile {
  return {
    userUuid: 'uuid-1',
    userNo: '0000000001',
    username: '运营账号',
    roleCode,
    email: null,
    avatarUrl: null,
    createdAt: null,
  }
}

/** 按后端统一响应包构造 JSON 响应，业务成功码固定为 COMMON_000。 */
function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ code: 'COMMON_000', message: '', data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** 构造失败响应，用于模拟服务端明确拒绝。 */
function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ code: `HTTP_${status}`, message, data: null }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** 创建注入了假 fetch、内存存储与固定时钟的认证协调器。 */
function createAuthSession(
  storage: SessionStorage,
  fetcher: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
): AuthSession {
  return new AuthSession(new ApiClient('/api', fetcher), storage, () => NOW)
}

describe('AuthSession.restore', () => {
  it('恢复成功时返回 authenticated 并暴露不含令牌的资料', async () => {
    const storage = createStorage()
    saveSession(storage, createStoredSession())
    const auth = createAuthSession(storage, async () => jsonResponse(createProfile()))

    await expect(auth.restore()).resolves.toBe('authenticated')
    expect(auth.currentProfile()?.roleCode).toBe('RESTAURANT_MANAGER')
    // 会话仍保留在存储中，供后续业务请求继续使用。
    expect(storage.getItem(SESSION_STORAGE_KEY)).not.toBeNull()
  })

  it('网络故障时返回 unavailable 并保留本地会话', async () => {
    const storage = createStorage()
    saveSession(storage, createStoredSession())
    const auth = createAuthSession(storage, async () => {
      throw new TypeError('fetch failed')
    })

    await expect(auth.restore()).resolves.toBe('unavailable')
    expect(auth.currentProfile()).toBeNull()
    // 瞬时故障不能证明会话失效，令牌必须保留以便下次导航重试。
    expect(storage.getItem(SESSION_STORAGE_KEY)).not.toBeNull()
  })

  it('服务端明确拒绝且刷新失败时清除会话', async () => {
    const storage = createStorage()
    saveSession(storage, createStoredSession())
    const fetcher = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes('/auth/refresh')
        ? errorResponse(401, '登录已过期')
        : errorResponse(401, '登录已过期'),
    )
    const auth = createAuthSession(storage, fetcher)

    await expect(auth.restore()).resolves.toBe('anonymous')
    expect(auth.currentProfile()).toBeNull()
    expect(storage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    // 只有一次刷新尝试，失败后不会继续重试消耗一次性令牌。
    expect(
      fetcher.mock.calls.filter(([input]) => String(input).includes('/auth/refresh')),
    ).toHaveLength(1)
  })

  it('非管理端角色被拒绝并清除会话', async () => {
    const storage = createStorage()
    saveSession(storage, createStoredSession())
    const auth = createAuthSession(storage, async () => jsonResponse(createProfile('CUSTOMER')))

    await expect(auth.restore()).resolves.toBe('anonymous')
    expect(auth.currentProfile()).toBeNull()
    expect(storage.getItem(SESSION_STORAGE_KEY)).toBeNull()
  })

  it('刷新令牌超过绝对期限时直接清除会话', async () => {
    const storage = createStorage()
    saveSession(storage, createStoredSession({ refreshExpiresAt: NOW - 1 }))
    const fetcher = vi.fn(async () => jsonResponse(createProfile()))
    const auth = createAuthSession(storage, fetcher)

    await expect(auth.restore()).resolves.toBe('anonymous')
    expect(storage.getItem(SESSION_STORAGE_KEY)).toBeNull()
    // 已过期时不应再向服务端发起资料请求。
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('AuthSession.currentAccessToken', () => {
  it('会话有效时直接返回当前访问令牌', async () => {
    const storage = createStorage()
    saveSession(storage, createStoredSession())
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('/users/me/profile')) return jsonResponse(createProfile())
      return jsonResponse({ ok: true })
    })
    const auth = createAuthSession(storage, fetcher)

    // 先恢复会话，让 AuthSession 持有双令牌。
    await expect(auth.restore()).resolves.toBe('authenticated')
    await expect(auth.currentAccessToken()).resolves.toBe('access-1')
    // 令牌尚未临近过期，不应为此额外发起任何请求。
    expect(fetcher.mock.calls.filter(([input]) => String(input).includes('/auth/refresh'))).toHaveLength(0)
  })

  it('访问令牌临近过期时先刷新再返回新令牌', async () => {
    const storage = createStorage()
    // 距过期不足 30 秒，触发与业务请求相同的提前刷新判定。
    saveSession(storage, createStoredSession({ accessExpiresAt: NOW + 10_000 }))
    const refreshedTokens: TokenPair = {
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      tokenType: 'Bearer',
      expiresIn: 3600,
      refreshExpiresIn: 7200,
    }
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('/users/me/profile')) return jsonResponse(createProfile())
      if (String(input).includes('/auth/refresh')) return jsonResponse(refreshedTokens)
      return jsonResponse({ ok: true })
    })
    const auth = createAuthSession(storage, fetcher)

    await expect(auth.restore()).resolves.toBe('authenticated')
    await expect(auth.currentAccessToken()).resolves.toBe('access-2')
    expect(
      fetcher.mock.calls.filter(([input]) => String(input).includes('/auth/refresh')),
    ).toHaveLength(1)
  })

  it('无本地会话时拒绝返回令牌', async () => {
    const storage = createStorage()
    const fetcher = vi.fn(async () => jsonResponse(createProfile()))
    const auth = createAuthSession(storage, fetcher)

    await expect(auth.currentAccessToken()).rejects.toThrow('登录已过期')
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('AuthSession.request', () => {
  it('并发请求收到 401 后共享一次刷新并各自重放', async () => {
    const storage = createStorage()
    saveSession(storage, createStoredSession())
    const refreshedTokens: TokenPair = {
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      tokenType: 'Bearer',
      expiresIn: 3600,
      refreshExpiresIn: 7200,
    }
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/users/me/profile')) return jsonResponse(createProfile())
      if (url.includes('/auth/refresh')) return jsonResponse(refreshedTokens)
      // 旧访问令牌被服务端判定失效，两个并发请求都应先收到 401。
      if (new Headers(init?.headers).get('Authorization') === 'Bearer access-1') {
        return errorResponse(401, '登录已过期')
      }
      // 重放时必须携带刷新后的新访问令牌。
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer access-2')
      return jsonResponse({ ok: true })
    })
    const auth = createAuthSession(storage, fetcher)

    // 先恢复会话，让 AuthSession 持有双令牌；随后并发发起业务请求。
    await expect(auth.restore()).resolves.toBe('authenticated')
    const results = await Promise.all([auth.request('/orders'), auth.request('/orders')])

    expect(results).toEqual([{ ok: true }, { ok: true }])
    expect(
      fetcher.mock.calls.filter(([input]) => String(input).includes('/auth/refresh')),
    ).toHaveLength(1)
  })
})
