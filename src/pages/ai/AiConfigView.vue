<template>
  <main class="ops-page ai-config-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">AI 场景与 Prompt</h1>
        <span class="ops-list-count">{{ scenes.length }} 个场景 · {{ prompts.length }} 个 Prompt 版本</span>
      </div>
      <BaseButton variant="neutral" :loading="loading" @click="loadAll">刷新</BaseButton>
    </section>

    <p v-if="actionError" class="ops-alert ops-alert--error" role="alert">{{ actionError }}</p>

    <section class="ops-panel ops-panel--rise ai-config-panel" aria-label="场景配置">
      <h2>场景配置</h2>
      <p class="ops-inline-note">
        超时、单用户并发与场景每日 token 上限留空表示沿用全局配置；思考开关为预留项，当前仅落库与展示，尚未接入模型调用。
      </p>
      <TableState
        :loading="loading"
        :error="sceneError"
        :empty="scenes.length === 0"
        empty-title="暂无场景配置"
        empty-description="场景由迁移脚本初始化，页面不提供新增或删除入口。"
        @retry="loadScenes"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="场景配置列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">场景</th>
                <th scope="col">启用</th>
                <th scope="col">总超时（毫秒）</th>
                <th scope="col">单用户并发</th>
                <th scope="col">场景每日 token</th>
                <th scope="col">思考开关</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in sceneRows" :key="row.scene.sceneCode">
                <th scope="row">
                  <span class="ops-table__primary">{{ row.scene.sceneCode }}</span>
                  <span class="ops-table__secondary">{{ row.scene.description || '—' }}</span>
                </th>
                <td>
                  <label class="ai-config-check">
                    <input v-model="row.draft.enabled" type="checkbox" />
                    启用
                  </label>
                </td>
                <td>
                  <input
                    v-model="row.draft.timeoutMs"
                    class="ops-input ai-config-number"
                    type="number"
                    min="5000"
                    max="600000"
                    step="1000"
                    placeholder="沿用全局"
                    :aria-label="row.scene.sceneCode + ' 场景总超时'"
                  />
                </td>
                <td>
                  <input
                    v-model="row.draft.maxUserConcurrency"
                    class="ops-input ai-config-number"
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    placeholder="沿用全局"
                    :aria-label="row.scene.sceneCode + ' 场景单用户并发'"
                  />
                </td>
                <td>
                  <input
                    v-model="row.draft.sceneDailyTokens"
                    class="ops-input ai-config-number"
                    type="number"
                    min="1"
                    step="1000"
                    placeholder="沿用全局"
                    :aria-label="row.scene.sceneCode + ' 场景每日 token 上限'"
                  />
                </td>
                <td>
                  <label class="ai-config-check">
                    <input v-model="row.draft.thinkingEnabled" type="checkbox" />
                    开启
                  </label>
                </td>
                <td class="ops-table__actions">
                  <BaseButton
                    :loading="savingScene === row.scene.sceneCode"
                    :disabled="savingScene !== null"
                    @click="saveScene(row)"
                  >
                    保存
                  </BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>

    <section class="ops-panel ops-panel--rise ai-config-panel" aria-label="Prompt 版本">
      <div class="ai-config-panel__head">
        <h2>Prompt 版本</h2>
        <label class="ai-config-filter">
          场景
          <select v-model="promptSceneFilter" class="ops-input" @change="loadPrompts">
            <option value="">全部</option>
            <option v-for="scene in scenes" :key="scene.sceneCode" :value="scene.sceneCode">
              {{ scene.sceneCode }}
            </option>
          </select>
        </label>
      </div>
      <p class="ops-inline-note">
        新建版本固定保存为 DRAFT，启用后同场景旧版本自动归档；Prompt 正文只在管理端查看，不进入日志与审计。
      </p>
      <TableState
        :loading="promptLoading"
        :error="promptError"
        :empty="prompts.length === 0"
        empty-title="暂无 Prompt 版本"
        empty-description="在下方新建草稿后，再在列表里启用目标版本。"
        @retry="loadPrompts"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="Prompt 版本列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">场景</th>
                <th scope="col">版本</th>
                <th scope="col">状态</th>
                <th scope="col">说明</th>
                <th scope="col">创建时间</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="prompt in prompts" :key="prompt.id">
                <tr>
                  <td>{{ prompt.code }}</td>
                  <td>v{{ prompt.version }}</td>
                  <td>
                    <span class="ops-status" :class="promptStatusClass(prompt.status)">
                      <i aria-hidden="true"></i>{{ promptStatusLabel(prompt.status) }}
                    </span>
                  </td>
                  <td>{{ prompt.remark || '—' }}</td>
                  <td>{{ formatTime(prompt.createdAt) }}</td>
                  <td class="ops-table__actions">
                    <BaseButton variant="quiet" @click="togglePreview(prompt.id)">
                      {{ previewId === prompt.id ? '收起正文' : '查看正文' }}
                    </BaseButton>
                    <BaseButton
                      v-if="prompt.status !== 'ACTIVE'"
                      variant="quiet"
                      :loading="activatingId === prompt.id"
                      :disabled="activatingId !== null"
                      @click="askActivate(prompt)"
                    >
                      启用
                    </BaseButton>
                  </td>
                </tr>
                <tr v-if="previewId === prompt.id" class="ai-config-preview-row">
                  <td colspan="6">
                    <pre class="ai-config-prompt">{{ prompt.content }}</pre>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>

    <section class="ops-panel ops-panel--rise ai-config-panel" aria-label="新建 Prompt 草稿">
      <h2>新建 Prompt 草稿</h2>
      <form class="ai-config-form" @submit.prevent="submitPrompt">
        <label class="ai-config-form__field">
          <span>场景</span>
          <select v-model="newPromptScene" class="ops-input" required>
            <option v-for="scene in scenes" :key="scene.sceneCode" :value="scene.sceneCode">
              {{ scene.sceneCode }} · {{ scene.description || '未填写说明' }}
            </option>
          </select>
        </label>
        <label class="ai-config-form__field">
          <span>版本说明</span>
          <input
            v-model="newPromptRemark"
            class="ops-input"
            maxlength="255"
            placeholder="例如：收紧输出格式与语气"
          />
        </label>
        <label class="ai-config-form__field">
          <span>Prompt 正文</span>
          <textarea
            v-model="newPromptContent"
            class="ops-input ai-config-textarea"
            rows="10"
            maxlength="8000"
            required
            placeholder="支持服务端登记的模板变量占位符；保存为草稿后需在列表中启用才会生效。"
          ></textarea>
        </label>
        <div class="ai-config-form__actions">
          <BaseButton type="submit" :loading="creatingPrompt" :disabled="creatingPrompt">
            保存为草稿
          </BaseButton>
        </div>
      </form>
    </section>

    <ConfirmDialog
      :open="activateTarget !== null"
      :title="activateTitle"
      :description="activateDescription"
      confirm-label="启用该版本"
      :loading="activatingId !== null"
      :error="activateError"
      @update:open="onActivateOpen"
      @confirm="confirmActivate"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  activateAiPrompt,
  createAiPrompt,
  listAiPrompts,
  listAiScenes,
  updateAiScene,
  type AiPromptTemplate,
  type AiSceneConfig,
} from '../../api/ai-config.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import TableState from '../../components/TableState.vue'

/**
 * AI 场景配置与 Prompt 版本管理页。
 *
 * 场景参数留空表示沿用全局默认，保存时显式提交 null；Prompt 新建固定为草稿，
 * 启用必须二次确认。页面不提供删除场景或历史 Prompt 版本的能力，避免误删导致无法回滚。
 */
interface SceneDraft {
  enabled: boolean
  timeoutMs: string
  maxUserConcurrency: string
  sceneDailyTokens: string
  thinkingEnabled: boolean
}

interface SceneRow {
  scene: AiSceneConfig
  draft: SceneDraft
}

const scenes = ref<AiSceneConfig[]>([])
const sceneRows = ref<SceneRow[]>([])
const loading = ref(false)
const sceneError = ref('')
const actionError = ref('')
const savingScene = ref<string | null>(null)

const prompts = ref<AiPromptTemplate[]>([])
const promptSceneFilter = ref('')
const promptLoading = ref(false)
const promptError = ref('')
const previewId = ref<number | null>(null)
let promptVersion = 0

const newPromptScene = ref('')
const newPromptContent = ref('')
const newPromptRemark = ref('')
const creatingPrompt = ref(false)

const activateTarget = ref<AiPromptTemplate | null>(null)
const activatingId = ref<number | null>(null)
const activateError = ref('')

const activateTitle = computed(() =>
  activateTarget.value ? `启用 ${activateTarget.value.code} v${activateTarget.value.version}` : '',
)
const activateDescription = computed(() => {
  const target = activateTarget.value
  if (!target) return ''
  return `启用后，场景 ${target.code} 的后续请求将使用该版本；同场景当前 ACTIVE 版本会自动归档，可在历史版本中查看，但不会自动回滚。`
})

/** 服务端场景配置转可编辑草稿；空值显示为空串，保存时还原为 null。 */
function draftOf(scene: AiSceneConfig): SceneDraft {
  return {
    enabled: scene.enabled,
    timeoutMs: scene.timeoutMs === null ? '' : String(scene.timeoutMs),
    maxUserConcurrency:
      scene.maxUserConcurrency === null ? '' : String(scene.maxUserConcurrency),
    sceneDailyTokens: scene.sceneDailyTokens === null ? '' : String(scene.sceneDailyTokens),
    thinkingEnabled: scene.thinkingEnabled,
  }
}

/** 用服务端场景列表重建可编辑行，避免保留上一次未保存的输入。 */
function syncDrafts(list: AiSceneConfig[]): void {
  sceneRows.value = list.map((scene) => ({ scene, draft: draftOf(scene) }))
}

/** 读取场景配置。 */
async function loadScenes(): Promise<void> {
  sceneError.value = ''
  try {
    const result = await listAiScenes()
    syncDrafts(result)
    scenes.value = result
    const first = result[0]
    if (!newPromptScene.value && first) {
      newPromptScene.value = first.sceneCode
    }
  } catch (error) {
    sceneError.value = describeApiError(error, '场景配置加载失败，请重试')
  }
}

/** 读取 Prompt 版本列表；只接受最新一次请求结果，避免筛选切换时旧响应覆盖。 */
async function loadPrompts(): Promise<void> {
  const version = ++promptVersion
  promptLoading.value = true
  promptError.value = ''
  try {
    const result = await listAiPrompts(promptSceneFilter.value || undefined)
    if (version === promptVersion) {
      prompts.value = result
      if (previewId.value !== null && !result.some((item) => item.id === previewId.value)) {
        previewId.value = null
      }
    }
  } catch (error) {
    if (version === promptVersion) {
      promptError.value = describeApiError(error, 'Prompt 版本加载失败，请重试')
    }
  } finally {
    if (version === promptVersion) promptLoading.value = false
  }
}

/** 首次加载与手动刷新：场景与 Prompt 并行拉取。 */
async function loadAll(): Promise<void> {
  loading.value = true
  actionError.value = ''
  try {
    await Promise.all([loadScenes(), loadPrompts()])
  } finally {
    loading.value = false
  }
}

/**
 * 解析可空非负整数输入。
 *
 * @param value 输入框文本
 * @returns 空串为 null；非法内容返回 undefined，由调用方提示
 */
function parseOptionalInt(value: string): number | null | undefined {
  const text = value.trim()
  if (text === '') return null
  if (!/^\d+$/.test(text)) return undefined
  const parsed = Number(text)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

/** 保存单个场景的整行配置。 */
async function saveScene(row: SceneRow): Promise<void> {
  const { scene, draft } = row
  const timeoutMs = parseOptionalInt(draft.timeoutMs)
  const maxUserConcurrency = parseOptionalInt(draft.maxUserConcurrency)
  const sceneDailyTokens = parseOptionalInt(draft.sceneDailyTokens)
  if (timeoutMs === undefined || maxUserConcurrency === undefined || sceneDailyTokens === undefined) {
    actionError.value = '超时、单用户并发与场景每日 token 上限必须是非负整数，留空表示沿用全局默认'
    return
  }
  savingScene.value = scene.sceneCode
  actionError.value = ''
  try {
    const updated = await updateAiScene(scene.sceneCode, {
      enabled: draft.enabled,
      timeoutMs,
      maxUserConcurrency,
      sceneDailyTokens,
      thinkingEnabled: draft.thinkingEnabled,
    })
    const index = scenes.value.findIndex((item) => item.sceneCode === updated.sceneCode)
    if (index >= 0) scenes.value[index] = updated
    row.scene = updated
    row.draft = draftOf(updated)
    notify(`场景 ${updated.sceneCode} 配置已保存`)
  } catch (error) {
    actionError.value = describeApiError(error, '场景配置保存失败，请重试')
  } finally {
    savingScene.value = null
  }
}

/** 展开或收起某个版本的正文预览。 */
function togglePreview(id: number): void {
  previewId.value = previewId.value === id ? null : id
}

/** 新建 DRAFT 版本；成功后保留筛选并清空正文，便于连续录入。 */
async function submitPrompt(): Promise<void> {
  const sceneCode = newPromptScene.value
  const content = newPromptContent.value.trim()
  if (!sceneCode) {
    notify('请选择场景', 'error')
    return
  }
  if (!content) {
    notify('Prompt 正文不能为空', 'error')
    return
  }
  creatingPrompt.value = true
  actionError.value = ''
  try {
    const created = await createAiPrompt({
      sceneCode,
      content,
      remark: newPromptRemark.value.trim() || undefined,
    })
    newPromptContent.value = ''
    newPromptRemark.value = ''
    await loadPrompts()
    previewId.value = created.id
    notify(`已保存 ${created.code} v${created.version} 草稿，启用后才会生效`)
  } catch (error) {
    actionError.value = describeApiError(error, 'Prompt 草稿创建失败，请重试')
  } finally {
    creatingPrompt.value = false
  }
}

/** 打开启用确认框。 */
function askActivate(prompt: AiPromptTemplate): void {
  activateError.value = ''
  activateTarget.value = prompt
}

/** 关闭确认框；请求进行中不允许关闭，避免丢失结果。 */
function onActivateOpen(open: boolean): void {
  if (!open && activatingId.value === null) {
    activateTarget.value = null
    activateError.value = ''
  }
}

/** 确认启用：成功后刷新列表并关闭确认框，失败保留确认框展示原因。 */
async function confirmActivate(): Promise<void> {
  const target = activateTarget.value
  if (!target || activatingId.value !== null) return
  activatingId.value = target.id
  activateError.value = ''
  try {
    const activated = await activateAiPrompt(target.id)
    await loadPrompts()
    activateTarget.value = null
    notify(`已启用 ${activated.code} v${activated.version}`)
  } catch (error) {
    activateError.value = describeApiError(error, 'Prompt 版本启用失败，请重试')
  } finally {
    activatingId.value = null
  }
}

/** Prompt 状态中文名；未知状态按原文展示。 */
function promptStatusLabel(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return '启用中'
    case 'DRAFT':
      return '草稿'
    case 'ARCHIVED':
      return '已归档'
    default:
      return status
  }
}

/** Prompt 状态徽章配色：启用为正常，草稿为待处理，归档为中性。 */
function promptStatusClass(status: string): string {
  if (status === 'ACTIVE') return 'ops-status--active'
  if (status === 'DRAFT') return 'ops-status--open'
  return 'ops-status--inactive'
}

/** 时间格式化；空值或非法时间显示占位符。 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

onMounted(loadAll)
</script>

<style scoped>
.ai-config-panel {
  padding: 20px;
  margin-top: 16px;
  overflow-x: auto;
}

.ai-config-panel h2 {
  margin: 0 0 8px;
  font-size: 18px;
}

.ai-config-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.ai-config-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.ai-config-number {
  width: 120px;
}

.ai-config-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  white-space: nowrap;
}

.ai-config-preview-row td {
  background: rgba(0, 0, 0, 0.03);
}

.ai-config-prompt {
  margin: 0;
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
}

.ai-config-form {
  display: grid;
  gap: 12px;
  margin-top: 12px;
}

.ai-config-form__field {
  display: grid;
  gap: 6px;
  font-size: 13px;
}

.ai-config-textarea {
  resize: vertical;
  min-height: 180px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  line-height: 1.6;
}

.ai-config-form__actions {
  display: flex;
  justify-content: flex-end;
}

@media (prefers-reduced-motion: reduce) {
  .ai-config-page * {
    transition: none;
  }
}
</style>
