<template>
  <dialog
    ref="dialogElement"
    class="ops-dialog ops-broadcast-dialog"
    aria-labelledby="broadcast-title"
    @cancel="onCancel"
    @close="onClose"
  >
    <div v-if="contentReady" class="ops-dialog__form">
      <div class="ops-dialog__header">
        <span class="ops-dialog__eyebrow">平台运营</span>
        <h2 id="broadcast-title">群发站内信</h2>
        <p>消息以平台通知下发，不受用户提醒偏好影响，收件人可在消息中心长期查看。</p>
      </div>

      <p v-if="error" class="ops-alert ops-alert--error" role="alert">{{ error }}</p>

      <div class="broadcast-scope" role="radiogroup" aria-label="收件人范围">
        <label class="broadcast-scope__option">
          <input v-model="mode" type="radio" value="ROLE" :disabled="sending" />
          <span>按角色</span>
        </label>
        <label class="broadcast-scope__option">
          <input v-model="mode" type="radio" value="USERS" :disabled="sending" />
          <span>指定账号</span>
        </label>
      </div>

      <FormField
        v-if="mode === 'ROLE'"
        id="broadcast-role"
        label="收件角色"
        description="只选择未注销账号；封禁账号仍会收到平台正式告知。"
        :error="errors.role"
        required
      >
        <el-select
          v-model="roleCode"
          class="ops-broadcast-select"
          aria-label="收件角色"
          :disabled="sending"
          append-to=".ops-broadcast-dialog"
        >
          <el-option
            v-for="role in roleOptions"
            :key="role.value"
            :label="role.label"
            :value="role.value"
          />
        </el-select>
      </FormField>

      <FormField
        v-else
        id="broadcast-users"
        label="账号标识"
        description="填写用户 UUID，多个用逗号或换行分隔，最多 200 个。"
        :error="errors.users"
        required
      >
        <textarea
          id="broadcast-users"
          v-model="usersText"
          class="ops-textarea broadcast-users"
          rows="4"
          autocomplete="off"
          placeholder="粘贴一个或多个账号 UUID"
          :disabled="sending"
          :aria-invalid="errors.users ? 'true' : undefined"
        ></textarea>
      </FormField>

      <FormField id="broadcast-title-input" label="标题" :error="errors.title" required>
        <input
          id="broadcast-title-input"
          v-model="title"
          class="ops-input"
          type="text"
          maxlength="120"
          autocomplete="off"
          placeholder="例如：系统维护通知"
          :disabled="sending"
          :aria-invalid="errors.title ? 'true' : undefined"
        />
      </FormField>

      <FormField id="broadcast-content" label="正文" :error="errors.content" required>
        <textarea
          id="broadcast-content"
          v-model="content"
          class="ops-textarea broadcast-content"
          rows="5"
          maxlength="500"
          placeholder="写清楚影响范围与时间，避免造成误解。"
          :disabled="sending"
          :aria-invalid="errors.content ? 'true' : undefined"
        ></textarea>
      </FormField>

      <p class="broadcast-note">
        群发会写审计日志。提交失败时用同一批次重试，已送达的账号不会重复收到。
      </p>

      <div class="ops-dialog__actions">
        <BaseButton variant="neutral" :disabled="sending" @click="closeDialog">取消</BaseButton>
        <BaseButton variant="primary" :loading="sending" :disabled="sending" @click="submit">
          确认群发
        </BaseButton>
      </div>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { broadcastNotification, type NotificationBroadcastRequest } from '../api/notifications.ts'
import type { AccountRole } from '../api/accounts.ts'
import { describeApiError } from '../api/http.ts'
import { notify } from '../admin/feedback.ts'
import BaseButton from './BaseButton.vue'
import FormField from './FormField.vue'

/**
 * 系统管理员群发站内信。
 *
 * 输入：open 由父组件控制；每次打开生成新的批次标识，提交失败后不更换，
 * 重试时服务端按批次 + 收件人幂等，不会给同一账号重复投递。
 * 边界：前端只做格式与数量校验，角色门禁、收件人存在性与最终长度限制由服务端决定。
 */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const dialogElement = ref<HTMLDialogElement | null>(null)
/**
 * 对话框内容延后到页面挂载后再渲染。
 *
 * 下拉浮层在控件挂载时就解析 append-to 选择器，而原生 dialog 的子节点先挂载、
 * 后插入文档：首帧渲染时 .ops-broadcast-dialog 还不在 document 中，Teleport 找不到
 * 目标后会继续读取空目标并抛出 toString 错误。页面 mounted 时对话框已插入文档，
 * 此后渲染内部控件即可命中；此时对话框关闭，延后一个渲染周期不可见。
 */
const contentReady = ref(false)
const mode = ref<'ROLE' | 'USERS'>('ROLE')
const roleCode = ref<AccountRole | ''>('')
const usersText = ref('')
const title = ref('')
const content = ref('')
const batchId = ref('')
const sending = ref(false)
const error = ref('')
const errors = ref({ role: '', users: '', title: '', content: '' })

/** 角色选项与后端 RoleCode 一致，不使用未定义角色。 */
const roleOptions: ReadonlyArray<{ value: AccountRole; label: string }> = [
  { value: 'CUSTOMER', label: '顾客' },
  { value: 'STALL_MANAGER', label: '档口负责人' },
  { value: 'RESTAURANT_MANAGER', label: '餐厅经理' },
  { value: 'GENERAL_MANAGER', label: '总经理' },
  { value: 'SYSTEM_ADMIN', label: '系统管理员' },
]

/** 账号标识格式：与服务端一致的宽松 UUID 形态，只挡空格与异常字符。 */
const UUID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    const dialog = dialogElement.value
    if (!dialog) return
    if (isOpen) {
      if (!dialog.open) dialog.showModal()
      // 每次打开都是一次新的群发动作；失败重试仍沿用同一个 batchId。
      batchId.value = crypto.randomUUID()
      mode.value = 'ROLE'
      roleCode.value = ''
      usersText.value = ''
      title.value = ''
      content.value = ''
      error.value = ''
      errors.value = { role: '', users: '', title: '', content: '' }
    } else if (dialog.open) {
      dialog.close()
    }
  },
  { immediate: true },
)

onMounted(() => {
  // 页面挂载后对话框已进入文档，此时再放开内容，append-to 才能命中目标。
  contentReady.value = true
})

function parseUsers(): string[] {
  const values = usersText.value
    .split(/[,，\s]+/)
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
  return [...new Set(values)]
}

function validate(): boolean {
  const next = { role: '', users: '', title: '', content: '' }
  if (mode.value === 'ROLE' && !roleCode.value) {
    next.role = '请选择收件角色。'
  }
  if (mode.value === 'USERS') {
    const users = parseUsers()
    if (users.length === 0) {
      next.users = '请填写至少一个账号标识。'
    } else if (users.length > 200) {
      next.users = '单次最多选择 200 个账号。'
    } else if (users.some((value) => !UUID_PATTERN.test(value))) {
      next.users = '账号标识只能包含字母、数字、下划线或连字符。'
    }
  }
  if (!title.value.trim()) next.title = '请填写标题。'
  if (!content.value.trim()) next.content = '请填写正文。'
  errors.value = next
  return !Object.values(next).some(Boolean)
}

async function submit(): Promise<void> {
  if (sending.value || !validate()) return
  sending.value = true
  error.value = ''
  const body: NotificationBroadcastRequest = {
    batchId: batchId.value,
    title: title.value.trim(),
    content: content.value.trim(),
    ...(mode.value === 'ROLE' ? { roleCode: roleCode.value } : { userUuids: parseUsers() }),
  }
  try {
    const result = await broadcastNotification(body)
    emit('update:open', false)
    notify(
      `已向 ${result.audience} 个账号群发，新写入 ${result.delivered} 条${
        result.duplicates > 0 ? `，跳过重复 ${result.duplicates} 条` : ''
      }。`,
    )
  } catch (reason) {
    error.value = describeApiError(reason, '群发失败，请稍后重试。')
  } finally {
    sending.value = false
  }
}

function closeDialog(): void {
  if (sending.value) return
  emit('update:open', false)
}

function onCancel(event: Event): void {
  event.preventDefault()
  closeDialog()
}

function onClose(): void {
  if (props.open && !sending.value) emit('update:open', false)
}
</script>

<style scoped>
.ops-broadcast-dialog {
  width: min(560px, calc(100vw - 24px));
}

.broadcast-scope {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.broadcast-scope__option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  background: var(--ops-surface);
  font-size: 13px;
  cursor: pointer;
}

.broadcast-scope__option:has(input:checked) {
  border-color: var(--ops-primary);
  color: var(--ops-primary);
  background: var(--ops-primary-soft);
}

.broadcast-scope__option input {
  width: 14px;
  height: 14px;
  margin: 0;
  accent-color: var(--ops-primary);
  cursor: pointer;
}

.ops-broadcast-select {
  width: 100%;
}

.broadcast-users,
.broadcast-content {
  width: 100%;
  resize: vertical;
}

.broadcast-note {
  margin: 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 520px) {
  .ops-broadcast-dialog .ops-dialog__form {
    padding: 20px;
  }
}
</style>
