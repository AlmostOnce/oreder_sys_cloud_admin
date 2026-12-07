<template>
  <dialog
    ref="dialogElement"
    class="ops-dialog ops-preference-dialog"
    aria-labelledby="preference-title"
    @cancel="onCancel"
    @close="onClose"
  >
    <div class="ops-dialog__form">
      <div class="ops-dialog__header">
        <span class="ops-dialog__eyebrow">接收方式</span>
        <h2 id="preference-title">通知设置</h2>
        <p>关闭后消息仍会进入通知中心，只是不再实时提醒，也不计入未读角标。</p>
        <p>平台治理通知（如违规处罚、举报受理）不受此设置影响，始终提醒。</p>
      </div>

      <p v-if="error" class="ops-alert ops-alert--error" role="alert">{{ error }}</p>

      <p v-if="loading" class="preference-state">正在读取通知设置…</p>

      <ul v-else-if="visibleItems.length > 0" class="preference-list">
        <li v-for="item in visibleItems" :key="item.category" class="preference-row">
          <div class="preference-row__copy">
            <span class="preference-row__label">{{ item.label }}</span>
            <span class="preference-row__desc">{{ item.description }}</span>
            <span v-if="saving === item.category" class="preference-row__saving">正在保存…</span>
          </div>
          <button
            type="button"
            class="preference-toggle"
            :class="{ 'is-on': item.enabled }"
            role="switch"
            :aria-checked="item.enabled"
            :aria-label="`${item.label}：${item.enabled ? '已开启' : '已关闭'}`"
            :disabled="saving !== ''"
            @click="toggle(item)"
          >
            <span class="preference-toggle__knob" aria-hidden="true"></span>
          </button>
        </li>
      </ul>

      <p v-else class="preference-state">没有可配置的通知分类。</p>

      <div class="ops-dialog__actions">
        <BaseButton variant="neutral" :disabled="saving !== ''" @click="closeDialog">关闭</BaseButton>
      </div>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { describeApiError } from '../api/http.ts'
import {
  fetchNotificationPreferences,
  updateNotificationPreference,
  type NotificationPreference,
} from '../api/notifications.ts'
import {
  MERCHANT_NOTIFICATION_ALLOWED_ROLES,
  roleCanAccess,
} from '../admin/permissions.ts'
import { useAuthStore } from '../stores/auth.ts'
import BaseButton from './BaseButton.vue'

/**
 * 当前账号的通知分类开关。
 *
 * 输入：open 由父组件控制显隐；每次打开都重新读取，避免多个标签页或学生端
 * 改过设置后展示旧状态。
 * 输出：保存成功后直接采用服务端返回的完整列表，并通知布局刷新未读角标——
 * 关闭分类会改变未读口径，顶栏数字必须跟着变。
 * 边界：同一时间只允许一个保存请求，防止快速连点导致请求乱序覆盖；
 * 平台治理分类（SYSTEM）不在列表中，服务端不接受关闭；MERCHANT 仅对商家角色展示。
 */
const props = defineProps<{ open: boolean }>()

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const auth = useAuthStore()
const dialogElement = ref<HTMLDialogElement | null>(null)
const items = ref<NotificationPreference[]>([])
const loading = ref(false)
const saving = ref('')
const error = ref('')

/**
 * 按当前角色过滤分类。
 *
 * 服务端返回所有可配置分类；MERCHANT 只对实际会收到商家待办的店主与餐厅经理
 * 展示，避免其他角色看到一个永远没有消息的开关。
 */
const visibleItems = computed(() =>
  items.value.filter(
    (item) =>
      item.category !== 'MERCHANT' ||
      roleCanAccess(auth.profile?.roleCode, MERCHANT_NOTIFICATION_ALLOWED_ROLES),
  ),
)

/** 把 Vue 可见状态同步到原生模态对话框；每次打开都重新读取，避免展示旧状态。 */
watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    const dialog = dialogElement.value
    if (!dialog) return
    if (isOpen) {
      if (!dialog.open) dialog.showModal()
      void load()
    } else if (dialog.open) {
      dialog.close()
    }
  },
  { immediate: true },
)

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    items.value = await fetchNotificationPreferences()
  } catch (reason) {
    error.value = describeApiError(reason, '通知设置读取失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}

/** 切换单个分类；成功后用服务端返回的完整列表覆盖本地状态。 */
async function toggle(item: NotificationPreference): Promise<void> {
  if (saving.value !== '') return
  saving.value = item.category
  error.value = ''
  try {
    items.value = await updateNotificationPreference(item.category, !item.enabled)
    // 未读角标按分类开关计算，保存后立即让顶栏重新取数。
    window.dispatchEvent(new CustomEvent('admin-notifications-changed'))
  } catch (reason) {
    error.value = describeApiError(reason, '通知设置保存失败，请稍后重试。')
  } finally {
    saving.value = ''
  }
}

function closeDialog(): void {
  if (saving.value !== '') return
  emit('update:open', false)
}

function onCancel(event: Event): void {
  event.preventDefault()
  closeDialog()
}

function onClose(): void {
  if (props.open && saving.value === '') emit('update:open', false)
}
</script>

<style scoped>
/*
 * 对话框宽度按账号类对话框取 560px（DESIGN.md「对话框」一节），
 * 比通用 600px 略窄，避免两行说明文案行长过宽。
 */
.ops-preference-dialog {
  width: min(560px, calc(100vw - 24px));
}

.preference-state {
  margin: 0;
  padding: 18px 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.7;
  text-align: center;
}

/* 列表沿用面板配方：卡片圆角 + 表面色底，行间用发丝线分隔，不叠阴影。 */
.preference-list {
  display: grid;
  margin: 0;
  padding: 0;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface);
  list-style: none;
}

.preference-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 16px;
}

.preference-row + .preference-row {
  border-top: 1px solid var(--ops-border-soft);
}

.preference-row__copy {
  display: grid;
  gap: 2px;
  min-width: 0;
}

/* 字号沿用表格与菜单的 13px / 12px / 11px 三档，不新增字号。 */
.preference-row__label {
  color: var(--ops-ink);
  font-size: 13px;
  font-weight: 500;
}

.preference-row__desc {
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
}

.preference-row__saving {
  color: var(--ops-primary);
  font-size: 11px;
}

/*
 * 开关是自绘控件：项目没有 Element Plus 开关皮肤，按「控件 8px 圆角 +
 * 胶囊状态标签」的既有语言处理——轨道 36×20，开启态用主色，滑块用表面色，
 * 只过渡背景与位移，时长走 --ops-dur-fast。焦点环由全局 :focus-visible 提供。
 */
.preference-toggle {
  position: relative;
  width: 36px;
  height: 20px;
  flex: none;
  padding: 0;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-pill);
  background: var(--ops-surface-sunken);
  cursor: pointer;
  transition:
    background-color var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease);
}

.preference-toggle.is-on {
  border-color: var(--ops-primary);
  background: var(--ops-primary);
}

.preference-toggle:disabled {
  cursor: progress;
  opacity: 0.6;
}

.preference-toggle__knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--ops-surface);
  transition: transform var(--ops-dur-fast) var(--ops-ease);
}

.preference-toggle.is-on .preference-toggle__knob {
  transform: translateX(16px);
}

@media (max-width: 520px) {
  .ops-preference-dialog .ops-dialog__form {
    padding: 20px;
  }
}
</style>
