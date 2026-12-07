import {
  requestNotificationSocketTicket,
  type NotificationSocketTicket,
} from '../api/notifications.ts'

/**
 * 管理端共享通知连接。
 *
 * <p>服务端只推送「有变化」信号，正文与未读数仍由 HTTP 接口按当前账号读取。
 * 因此这里不缓存消息内容，也不把 WebSocket 当成可靠消息队列：断线期间漏掉的
 * 事件由重连成功后的全量刷新补齐。</p>
 */

/** 浏览器 WebSocket 的最小结构，便于测试注入替身而不依赖真实网络。 */
export interface NotificationWebSocket {
  readyState: number
  onopen: ((event: Event) => void) | null
  onmessage: ((event: MessageEvent) => void) | null
  onclose: ((event: CloseEvent) => void) | null
  onerror: ((event: Event) => void) | null
  send(data: string): void
  close(code?: number, reason?: string): void
}

/** 创建连接的方式；默认使用浏览器原生 WebSocket。 */
export type NotificationWebSocketFactory = (
  url: string,
  protocols: string[],
) => NotificationWebSocket

/** 客户端可注入的依赖，生产环境全部走默认值，测试中用于控制时序与网络。 */
export interface NotificationSocketOptions {
  /** 收到 notification.changed 时触发；调用方负责刷新角标、列表与待办。 */
  onChanged: () => void
  /** 申请票据；默认走统一 API 层，因此会复用登录态刷新与错误处理。 */
  fetchTicket?: () => Promise<NotificationSocketTicket>
  /** 创建 WebSocket；默认使用 window.WebSocket。 */
  createSocket?: NotificationWebSocketFactory
  /** API 基础路径，默认取 VITE_API_BASE_URL；相对路径会经当前站点代理。 */
  baseUrl?: string
  /** 当前站点源，默认取 window.location.origin；测试中显式传入。 */
  origin?: string
}

/** 服务端已建立连接时的 readyState。 */
const OPEN = 1

/** 连接关闭后的重连上限，避免网关长时间不可用时无限高频重试。 */
const MAX_RECONNECT_DELAY = 30_000

/** 心跳间隔；与服务端 30 秒清理周期一致，用于尽早发现半开连接。 */
const HEARTBEAT_INTERVAL = 30_000

/**
 * 把 HTTP API 基础路径转换为 WebSocket 地址。
 *
 * <p>开发环境通常使用相对路径 `/api`，必须补上当前页面的 host 与 ws/wss 协议；
 * 生产环境可能配置绝对地址，则保留其 host，仅替换协议与路径。查询串和片段不参与
 * 握手，统一清空，避免把无关参数带到连接地址里。</p>
 *
 * @param baseUrl API 基础路径，例如 `/api` 或 `https://example.com/api`
 * @param origin  当前站点源，例如 `http://localhost:5173`
 * @returns 指向 `/notifications/ws` 的 ws/wss 地址
 */
export function toNotificationSocketUrl(baseUrl: string, origin: string): string {
  const url = new URL(baseUrl, origin || 'http://localhost')
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/notifications/ws`
  url.search = ''
  url.hash = ''
  return url.toString()
}

/** 从任意文本帧中取出 type；非法 JSON 或非对象帧直接忽略。 */
function frameType(payload: unknown): string {
  if (typeof payload !== 'string') return ''
  try {
    const frame: unknown = JSON.parse(payload)
    if (frame === null || typeof frame !== 'object') return ''
    const type = (frame as { type?: unknown }).type
    return typeof type === 'string' ? type : ''
  } catch {
    return ''
  }
}

/** 默认票据读取；服务端按 JWT 识别当前账号，前端不传用户编号。 */
function defaultTicketFetcher(): Promise<NotificationSocketTicket> {
  return requestNotificationSocketTicket()
}

/** 默认 WebSocket 创建；仅在浏览器运行时可用。 */
function defaultSocketFactory(url: string, protocols: string[]): NotificationWebSocket {
  return new WebSocket(url, protocols)
}

/**
 * 创建当前账号的通知连接。
 *
 * <p>生命周期约定：同一账号重复 start 不重复建连；账号切换先关闭旧连接再建新连接；
 * stop 后旧连接上的异步回调不得再触发刷新。连接失败按指数退避重试，重连成功后
 * 主动触发一次 onChanged，补齐断线期间可能漏掉的通知。</p>
 */
export function createNotificationSocketClient(options: NotificationSocketOptions) {
  const fetchTicket = options.fetchTicket ?? defaultTicketFetcher
  const createSocket =
    options.createSocket ??
    ((url: string, protocols: string[]) => defaultSocketFactory(url, protocols))
  const baseUrl = options.baseUrl ?? import.meta.env.VITE_API_BASE_URL ?? '/api'
  const origin =
    options.origin ?? (typeof window === 'undefined' ? '' : window.location.origin)

  let active = false
  let owner = ''
  let generation = 0
  let retry = 0
  let socket: NotificationWebSocket | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null

  /** 清除心跳，避免已关闭连接继续向旧 socket 发送 ping。 */
  function stopHeartbeat(): void {
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
  }

  /** 在连接存活期间定时发送 ping；发送异常交给 onclose 统一重连。 */
  function startHeartbeat(current: NotificationWebSocket): void {
    stopHeartbeat()
    heartbeatTimer = setInterval(() => {
      if (current.readyState !== OPEN) return
      try {
        current.send('{"type":"ping"}')
      } catch {
        // 发送失败不在这里重连，浏览器随后会触发 close，由统一出口处理。
      }
    }, HEARTBEAT_INTERVAL)
  }

  /** 安排下一次重连；同一代连接只允许一个待执行定时器。 */
  function scheduleReconnect(version: number): void {
    if (!active || version !== generation || reconnectTimer !== null) return
    const delay = Math.min(
      MAX_RECONNECT_DELAY,
      1_000 * 2 ** Math.min(retry, 5),
    )
    retry += 1
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      void connect(version)
    }, delay)
  }

  /**
   * 建立一次连接。
   *
   * <p>票据在每次连接前重新申请，不复用旧票据；异步返回后再次校验代次，
   * 防止退出登录或切换账号后旧请求把连接重新建起来。</p>
   */
  async function connect(version: number): Promise<void> {
    if (!active || version !== generation) return

    let ticket: NotificationSocketTicket
    try {
      ticket = await fetchTicket()
    } catch {
      scheduleReconnect(version)
      return
    }
    if (!active || version !== generation) return
    if (!ticket.ticket) {
      scheduleReconnect(version)
      return
    }

    let current: NotificationWebSocket
    try {
      current = createSocket(toNotificationSocketUrl(baseUrl, origin), [
        'notification.v1',
        `ticket.${ticket.ticket}`,
      ])
    } catch {
      scheduleReconnect(version)
      return
    }

    socket = current
    let ended = false
    /** 连接只结束一次；错误与关闭可能先后触发，不能重复安排重连。 */
    const finish = (): void => {
      if (ended) return
      ended = true
      if (version !== generation) return
      if (socket === current) socket = null
      stopHeartbeat()
      scheduleReconnect(version)
    }

    current.onopen = () => {
      if (!active || version !== generation) return
      retry = 0
      startHeartbeat(current)
      // 握手成功即补一次刷新，覆盖断线期间可能错过的 notification.changed。
      options.onChanged()
    }
    current.onmessage = (event) => {
      if (!active || version !== generation) return
      if (frameType(event.data) === 'notification.changed') options.onChanged()
    }
    current.onclose = finish
    current.onerror = () => {
      finish()
      try {
        current.close()
      } catch {
        // 关闭失败不改变已安排的重连。
      }
    }
  }

  /** 启动指定账号的连接；同一账号幂等，账号变化时清理旧连接。 */
  function start(identity: string): void {
    if (!identity) {
      stop(true)
      return
    }
    if (active && owner === identity) return
    stop(owner !== identity)
    owner = identity
    active = true
    generation += 1
    retry = 0
    void connect(generation)
  }

  /**
   * 停止连接。
   *
   * @param clear 是否同时清空账号归属；退出登录时传 true，切换账号时由 start 内部处理
   */
  function stop(clear = false): void {
    active = false
    generation += 1
    retry = 0
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    stopHeartbeat()

    const current = socket
    socket = null
    if (current) {
      // 先摘掉回调再关闭，避免主动 stop 触发 onclose 后又安排重连。
      current.onopen = null
      current.onmessage = null
      current.onclose = null
      current.onerror = null
      try {
        current.close(1000, 'client stop')
      } catch {
        // 关闭异常不影响本地状态清理。
      }
    }
    if (clear) owner = ''
  }

  return { start, stop }
}

/** 管理端布局共享的通知连接类型。 */
export type NotificationSocketClient = ReturnType<typeof createNotificationSocketClient>
