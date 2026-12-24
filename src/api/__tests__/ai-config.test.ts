import { beforeEach, describe, expect, it, vi } from 'vitest'

const { request } = vi.hoisted(() => ({ request: vi.fn() }))

vi.mock('../../auth/runtime.ts', () => ({ authSession: { request } }))

import {
  activateAiPrompt,
  createAiPrompt,
  listAiPrompts,
  listAiScenes,
  updateAiScene,
} from '../ai-config.ts'

/**
 * AI 场景配置与 Prompt 管理接口契约的最小用例。
 *
 * 固定整行更新场景使用 PUT、新建 Prompt 使用 POST 且启用走独立动作路径，
 * 防止前端把启用误接成修改正文或遗漏场景编码查询参数。
 */
describe('ai-config api', () => {
  beforeEach(() => {
    request.mockReset()
    request.mockResolvedValue([])
  })

  it('读取场景列表与 Prompt 列表', async () => {
    await listAiScenes()
    await listAiPrompts()
    await listAiPrompts('assistant')
    expect(request.mock.calls).toEqual([
      ['/ai/admin/scenes', { signal: undefined }],
      ['/ai/admin/prompts', { signal: undefined }],
      ['/ai/admin/prompts?sceneCode=assistant', { signal: undefined }],
    ])
  })

  it('整行更新场景使用 PUT 并保留显式 null', async () => {
    const payload = {
      enabled: true,
      timeoutMs: 15000,
      maxUserConcurrency: null,
      sceneDailyTokens: 8000,
      thinkingEnabled: false,
    }
    request.mockResolvedValue({ sceneCode: 'assistant' })
    await updateAiScene('assistant', payload)
    expect(request).toHaveBeenCalledWith('/ai/admin/scenes/assistant', {
      method: 'PUT',
      body: payload,
    })
  })

  it('新建 Prompt 使用 POST，启用走独立动作路径', async () => {
    request.mockResolvedValue({ id: 3 })
    await createAiPrompt({ sceneCode: 'assistant', content: '新提示词', remark: '调整语气' })
    await activateAiPrompt(3)
    expect(request.mock.calls).toEqual([
      ['/ai/admin/prompts', { method: 'POST', body: { sceneCode: 'assistant', content: '新提示词', remark: '调整语气' } }],
      ['/ai/admin/prompts/3/activate', { method: 'POST' }],
    ])
  })
})
