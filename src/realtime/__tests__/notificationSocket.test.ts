import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createNotificationSocketClient,
  toNotificationSocketUrl,
  type NotificationWebSocket,
} from '../notificationSocket.ts'

/** 可控的 WebSocket 替身：不访问真实网络，手动触发 open/message/close。 */
class FakeSocket implements NotificationWebSocket {
  readyState = 0
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  readonly sent: string[] = []

  send(data: string): void {
    this.sent.push(data)
  }

  close = vi.fn((_code?: number, _reason?: string): void => {
    this.readyState = 3
    this.onclose?.({} as CloseEvent)
  })

  /** 模拟握手成功。 */
  open(): void {
    this.readyState = 1
    this.onopen?.({} as Event)
  }

  /** 模拟服务端下发文本帧。 */
  receive(data: string): void {
    this.onmessage?.({ data } as MessageEvent)
  }

  /** 模拟服务端主动断开，触发客户端的重连路径。 */
  serverClose(): void {
    this.readyState = 3
    this.onclose?.({} as CloseEvent)
  }
}

/** 让已 resolve 的票据 Promise 完成回调链。 */
async function flush(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

describe('notificationSocket', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('把相对 API 路径转换为当前站点的 ws 地址', () => {
    expect(toNotificationSocketUrl('/api', 'http://localhost:5173')).toBe(
      'ws://localhost:5173/api/notifications/ws',
    )
    expect(toNotificationSocketUrl('https://admin.example.com/api/', 'http://localhost')).toBe(
      'wss://admin.example.com/api/notifications/ws',
    )
  })

  it('使用一次性票据连接，只把 notification.changed 交给页面刷新', async () => {
    const sockets: FakeSocket[] = []
    const fetchTicket = vi.fn().mockResolvedValue({ ticket: 'ticket-1', expiresInSeconds: 30 })
    const createSocket = vi.fn(() => {
      const socket = new FakeSocket()
      sockets.push(socket)
      return socket
    })
    const onChanged = vi.fn()

    const client = createNotificationSocketClient({
      onChanged,
      fetchTicket,
      createSocket,
      baseUrl: '/api',
      origin: 'http://admin.test',
    })
    client.start('user-1')
    await flush()

    expect(fetchTicket).toHaveBeenCalledTimes(1)
    expect(createSocket).toHaveBeenCalledWith('ws://admin.test/api/notifications/ws', [
      'notification.v1',
      'ticket.ticket-1',
    ])

    const socket = sockets[0]
    if (!socket) throw new Error('socket not created')
    socket.open()
    // 握手成功先补一次刷新，覆盖断线期间可能漏掉的事件。
    expect(onChanged).toHaveBeenCalledTimes(1)

    socket.receive('{"type":"notification.changed"}')
    expect(onChanged).toHaveBeenCalledTimes(2)

    socket.receive('{"type":"pong"}')
    expect(onChanged).toHaveBeenCalledTimes(2)

    client.stop(true)
  })

  it('断线后重新申请票据并按退避重连', async () => {
    const sockets: FakeSocket[] = []
    const fetchTicket = vi
      .fn()
      .mockResolvedValueOnce({ ticket: 'ticket-1', expiresInSeconds: 30 })
      .mockResolvedValueOnce({ ticket: 'ticket-2', expiresInSeconds: 30 })
    const createSocket = vi.fn(() => {
      const socket = new FakeSocket()
      sockets.push(socket)
      return socket
    })

    const client = createNotificationSocketClient({
      onChanged: vi.fn(),
      fetchTicket,
      createSocket,
      baseUrl: '/api',
      origin: 'http://admin.test',
    })
    client.start('user-1')
    await flush()
    const first = sockets[0]
    if (!first) throw new Error('first socket not created')
    first.open()

    first.serverClose()
    await vi.advanceTimersByTimeAsync(1_000)

    expect(fetchTicket).toHaveBeenCalledTimes(2)
    expect(createSocket).toHaveBeenLastCalledWith('ws://admin.test/api/notifications/ws', [
      'notification.v1',
      'ticket.ticket-2',
    ])
    client.stop(true)
  })

  it('停止后不再重连，且关闭旧连接', async () => {
    const sockets: FakeSocket[] = []
    const fetchTicket = vi.fn().mockResolvedValue({ ticket: 'ticket-1', expiresInSeconds: 30 })
    const client = createNotificationSocketClient({
      onChanged: vi.fn(),
      fetchTicket,
      createSocket: () => {
        const socket = new FakeSocket()
        sockets.push(socket)
        return socket
      },
      baseUrl: '/api',
      origin: 'http://admin.test',
    })
    client.start('user-1')
    await flush()
    const socket = sockets[0]
    if (!socket) throw new Error('socket not created')
    socket.open()

    client.stop(true)
    expect(socket.close).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)

    expect(fetchTicket).toHaveBeenCalledTimes(1)
  })
})
