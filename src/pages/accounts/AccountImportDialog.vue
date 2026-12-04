<template>
  <dialog
    ref="dialogElement"
    class="ops-dialog account-import-dialog"
    aria-labelledby="account-import-title"
    @cancel="onCancel"
    @close="onClose"
  >
    <div class="ops-dialog__header">
      <h2 id="account-import-title">批量导入账号</h2>
      <p>只更新已有账号的角色与状态，单次最多 500 行。</p>
    </div>

    <div class="account-import__picker">
      <label class="account-import__file" :for="fileInputId">
        <span>{{ fileName || '选择 CSV 文件' }}</span>
        <input
          :id="fileInputId"
          ref="fileInput"
          class="account-import__file-input"
          type="file"
          accept=".csv,text/csv"
          :disabled="busy"
          @change="chooseFile"
        />
      </label>
      <span class="account-import__hint">首行需包含「用户号」「角色编码」「状态」。</span>
    </div>

    <p v-if="error" class="ops-alert ops-alert--error" role="alert">{{ error }}</p>
    <p v-if="previewing" class="account-import__note" role="status">正在校验文件…</p>

    <section v-if="result" class="account-import__summary" aria-label="导入校验结果">
      <span>共 {{ result.total }} 行</span>
      <span>可执行 {{ result.validCount }}</span>
      <span>待变更 {{ result.changeCount }}</span>
      <span :class="{ 'account-import__summary-error': result.errorCount > 0 }">
        错误 {{ result.errorCount }}
      </span>
      <span v-if="appliedVisible">已变更 {{ result.appliedCount }}</span>
    </section>

    <div v-if="result" class="account-import__table-wrap" tabindex="0" aria-label="导入明细">
      <table class="ops-table account-import__table">
        <thead>
          <tr>
            <th scope="col">行</th>
            <th scope="col">用户号</th>
            <th scope="col">账号</th>
            <th scope="col">角色</th>
            <th scope="col">状态</th>
            <th scope="col">结果</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in result.rows"
            :key="row.line"
            :class="{ 'account-import__row--error': row.errors.length > 0 }"
          >
            <td>{{ row.line }}</td>
            <td class="account-import__identifier">{{ row.identifier || '—' }}</td>
            <td>{{ row.username || '—' }}</td>
            <td>{{ roleChangeText(row) }}</td>
            <td>{{ statusChangeText(row) }}</td>
            <td class="account-import__result">{{ rowResultText(row) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="result && result.errorCount > 0" class="account-import__note" role="alert">
      {{
        appliedVisible
          ? '以下行未完成变更，可修正后重新导入。'
          : `修正 ${result.errorCount} 行错误后重新选择文件。`
      }}
    </p>

    <div class="ops-dialog__actions">
      <BaseButton variant="neutral" :disabled="busy" @click="closeDialog">关闭</BaseButton>
      <BaseButton
        :loading="applying"
        :disabled="!canApply"
        @click="applyImport"
      >
        确认导入
      </BaseButton>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  applyAccountImport,
  previewAccountImport,
  type AccountImportResult,
  type AccountImportRow,
} from '../../api/accounts.ts'
import { describeApiError } from '../../api/http.ts'
import BaseButton from '../../components/BaseButton.vue'

/**
 * 账号批量导入对话框。
 *
 * 输入：open 由父组件控制显隐；CSV 由用户在框内选择，前端负责识别编码
 * （UTF-8 失败时回退 GBK）并自动请求预览。
 * 输出：校验与执行结果全部逐行展示；执行成功后发出 done 事件，由父组件
 * 提示并刷新账号目录。存在错误行或没有可执行变更时禁止提交。
 * 边界：服务端会重新解析与校验，前端预览只用于提前暴露问题，不作为安全边界；
 * 预览或提交进行中禁止关闭，避免关闭后无法回收请求结果。
 */
const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  done: [result: AccountImportResult]
}>()

/** 文件大小上限：服务端按 256000 字符限制，2 MB 是能提前拦截的保守边界。 */
const MAX_FILE_BYTES = 2 * 1024 * 1024

const fileInputId = 'account-import-file'
const dialogElement = ref<HTMLDialogElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

const fileName = ref('')
const csvText = ref('')
const error = ref('')
const result = ref<AccountImportResult | null>(null)
const previewing = ref(false)
const applying = ref(false)
/** 已执行过导入时，汇总里额外显示「已变更」；预览阶段不显示。 */
const appliedVisible = ref(false)
/** 预览请求序号：重新选文件后旧响应到达时直接丢弃。 */
let previewToken = 0

const busy = computed(() => previewing.value || applying.value)
const canApply = computed(
  () =>
    !busy.value &&
    result.value !== null &&
    result.value.errorCount === 0 &&
    result.value.changeCount > 0 &&
    !appliedVisible.value,
)

/** 角色中文名；未知角色原样展示。 */
const roleLabels: Record<string, string> = {
  CUSTOMER: '顾客',
  STALL_MANAGER: '档口负责人',
  RESTAURANT_MANAGER: '餐厅经理',
  GENERAL_MANAGER: '总经理',
  SYSTEM_ADMIN: '系统管理员',
}

/** 将 Vue 可见状态同步到原生模态对话框。 */
watch(
  () => props.open,
  async (isOpen) => {
    await nextTick()
    const dialog = dialogElement.value
    if (!dialog) return
    if (isOpen && !dialog.open) {
      reset()
      dialog.showModal()
    }
    if (!isOpen && dialog.open) dialog.close()
  },
  { immediate: true },
)

/** 清空上一次的选择与结果，保证每次打开都是从零开始。 */
function reset(): void {
  fileName.value = ''
  csvText.value = ''
  error.value = ''
  result.value = null
  appliedVisible.value = false
  previewToken += 1
  if (fileInput.value) fileInput.value.value = ''
}

/** 选择文件后读取文本并立即预览。 */
async function chooseFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  // 同一路径的文件不会再次触发 change，读取后清空；File 已保存在内存中。
  input.value = ''
  if (!file || busy.value) return
  if (file.size > MAX_FILE_BYTES) {
    error.value = '文件不能超过 2 MB。'
    return
  }

  error.value = ''
  result.value = null
  appliedVisible.value = false
  fileName.value = file.name
  try {
    csvText.value = await decodeCsv(await file.arrayBuffer())
  } catch {
    error.value = '无法读取文件，请重新选择。'
    return
  }
  void preview()
}

/**
 * 识别 CSV 编码。
 *
 * 导出模板是 UTF-8；管理员用 Excel 另存后，中文 Windows 默认写 GBK。
 * 先按严格 UTF-8 解码，失败再回退 GBK，避免中文用户名在预览里变成乱码。
 */
function decodeCsv(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    try {
      return new TextDecoder('gbk').decode(buffer)
    } catch {
      return new TextDecoder().decode(buffer)
    }
  }
}

/** 请求服务端预览；旧请求的响应按序号丢弃。 */
async function preview(): Promise<void> {
  if (!csvText.value || busy.value) return
  const token = ++previewToken
  previewing.value = true
  error.value = ''
  try {
    const data = await previewAccountImport(csvText.value)
    if (token !== previewToken) return
    result.value = data
  } catch (failure) {
    if (token !== previewToken) return
    result.value = null
    error.value = describeApiError(failure, '导入校验失败，请检查文件内容。')
  } finally {
    if (token === previewToken) previewing.value = false
  }
}

/** 执行导入；成功后由父组件负责提示与刷新。 */
async function applyImport(): Promise<void> {
  if (!canApply.value || !csvText.value) return
  applying.value = true
  error.value = ''
  try {
    const data = await applyAccountImport(csvText.value)
    result.value = data
    appliedVisible.value = true
    // 无论是否有行失败都先让父组件刷新；全部成功才关闭，存在失败行时保留明细供排查。
    emit('done', data)
    if (data.errorCount === 0) closeDialog()
  } catch (failure) {
    error.value = describeApiError(failure, '导入失败，请稍后重试。')
  } finally {
    applying.value = false
  }
}

/** 关闭对话框；预览或提交进行中禁止关闭。 */
function closeDialog(): void {
  if (busy.value) return
  emit('update:open', false)
}

/** 浏览器 Escape 统一走关闭逻辑。 */
function onCancel(event: Event): void {
  event.preventDefault()
  closeDialog()
}

/** 保持 Vue 状态与原生对话框一致。 */
function onClose(): void {
  if (props.open && !busy.value) emit('update:open', false)
}

/** 角色列：有目标时展示「当前 → 目标」。 */
function roleChangeText(row: AccountImportRow): string {
  const current = row.currentRoleCode ? (roleLabels[row.currentRoleCode] ?? row.currentRoleCode) : '—'
  if (!row.targetRoleCode) return current
  return `${current} → ${roleLabels[row.targetRoleCode] ?? row.targetRoleCode}`
}

/** 状态列：有目标时展示「当前 → 目标」。 */
function statusChangeText(row: AccountImportRow): string {
  const current = row.currentStatusLabel || '—'
  if (!row.targetStatusLabel) return current
  return `${current} → ${row.targetStatusLabel}`
}

/** 结果列：错误优先，其次区分已变更、待变更与无变化。 */
function rowResultText(row: AccountImportRow): string {
  if (row.errors.length > 0) return row.errors.join('；')
  if (row.applied) return '已变更'
  if (row.changed) return '待变更'
  return '无变化'
}
</script>

<style scoped>
/* 导入弹窗：宽表 + 汇总条，高度限制在视口内，明细区单独滚动。 */
.account-import-dialog {
  width: min(980px, calc(100vw - 24px));
  max-height: min(86vh, 860px);
  padding: 24px;
}

/*
 * 只给打开状态设 flex。原生 <dialog> 未打开时靠浏览器默认的 display:none 隐藏，
 * 若在类上无条件写 display，会覆盖这条默认样式，使关闭状态的弹窗按普通流排在
 * 页面末尾、看起来常驻在底部。
 */
.account-import-dialog[open] {
  display: flex;
  flex-direction: column;
}

.account-import__picker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.account-import__file {
  position: relative;
  display: inline-flex;
  min-height: 36px;
  align-items: center;
  padding: 0 14px;
  border: 1px dashed var(--ops-border-strong);
  border-radius: var(--ops-radius-control);
  color: var(--ops-primary);
  background: rgb(255 255 255 / 82%);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease);
}

.account-import__file:hover {
  border-color: var(--ops-primary);
  background: var(--ops-primary-soft);
}

.account-import__file:focus-within {
  outline: 2px solid var(--ops-primary);
  outline-offset: 2px;
}

.account-import__file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.account-import__hint {
  color: var(--ops-muted);
  font-size: 12px;
}

.account-import__summary {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin: 16px 0 10px;
  color: var(--ops-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.account-import__summary-error {
  color: var(--ops-danger);
  font-weight: 600;
}

.account-import__table-wrap {
  min-height: 0;
  max-height: min(48vh, 460px);
  overflow: auto;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
}

.account-import__table {
  min-width: 720px;
}

.account-import__table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--ops-surface);
}

.account-import__identifier {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.account-import__result {
  min-width: 180px;
  overflow-wrap: anywhere;
}

.account-import__row--error {
  background: var(--ops-danger-soft);
}

.account-import__row--error .account-import__result {
  color: var(--ops-danger);
}

.account-import__note {
  margin: 10px 0 0;
  color: var(--ops-danger);
  font-size: 12px;
}

.account-import-dialog .ops-dialog__actions {
  margin-top: 16px;
}

@media (max-width: 640px) {
  .account-import-dialog {
    padding: 20px;
  }
}
</style>
