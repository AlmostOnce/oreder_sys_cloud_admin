<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">昵称黑名单</h1>
      </div>
      <div class="blacklist-heading-actions">
        <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
          刷新
        </BaseButton>
        <BaseButton :disabled="loading" @click="openAddDialog">新增词条</BaseButton>
      </div>
    </section>

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <section class="ops-panel ops-list-panel" aria-label="昵称黑名单词条">
      <form
        class="ops-list-toolbar blacklist-toolbar"
        role="search"
        aria-label="昵称黑名单筛选"
        @submit.prevent="reload"
      >
        <label class="ops-search">
          <span class="ops-visually-hidden">按词条原文或匹配键检索</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="filters.keyword"
            type="search"
            placeholder="搜索词条"
            autocomplete="off"
          />
        </label>
        <el-select
          v-model="filters.enabled"
          class="blacklist-toolbar__select"
          aria-label="按启停状态筛选"
        >
          <el-option label="全部状态" value="all" />
          <el-option label="生效" value="true" />
          <el-option label="停用" value="false" />
        </el-select>
        <BaseButton type="submit" :disabled="loading">查询</BaseButton>
      </form>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="terms.length === 0"
        empty-title="没有匹配的词条"
        empty-description="可以更换关键词或清空状态筛选后重新查询。"
        @retry="reload"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="昵称黑名单列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">词条</th>
                <th scope="col">来源</th>
                <th scope="col">状态</th>
                <th scope="col">录入时间</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="term in terms" :key="term.id">
                <th scope="row">
                  <span class="ops-table__primary blacklist-term" :title="term.term">{{
                    term.term
                  }}</span>
                  <span class="ops-table__secondary blacklist-normalized">
                    匹配键 {{ term.normalized
                    }}<template v-if="term.note"> · {{ term.note }}</template>
                  </span>
                </th>
                <td>
                  <span
                    class="ops-status"
                    :class="
                      term.source === 'RESET'
                        ? 'blacklist-source--reset'
                        : 'blacklist-source--manual'
                    "
                  >
                    <i aria-hidden="true"></i>{{ sourceLabel(term.source) }}
                  </span>
                </td>
                <td>
                  <label
                    class="blacklist-switch"
                    :class="{ 'blacklist-switch--off': term.enabled !== 1 }"
                  >
                    <input
                      type="checkbox"
                      role="switch"
                      class="blacklist-switch__input"
                      :checked="term.enabled === 1"
                      :disabled="rowBusyId === term.id"
                      :aria-label="term.enabled === 1 ? '停用词条' : '启用词条'"
                      @change="toggleEnabled(term)"
                    />
                    <span class="blacklist-switch__track" aria-hidden="true">
                      <span class="blacklist-switch__thumb"></span>
                    </span>
                    <span class="blacklist-switch__text">{{
                      term.enabled === 1 ? '生效' : '停用'
                    }}</span>
                  </label>
                </td>
                <td>{{ formatTime(term.createdAt) }}</td>
                <td class="ops-table__actions">
                  <BaseButton
                    variant="quiet"
                    :disabled="rowBusyId === term.id"
                    @click="askDelete(term)"
                  >
                    删除
                  </BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>

    <dialog ref="addDialog" class="ops-dialog blacklist-dialog" @cancel="onAddCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitAdd">
        <div class="ops-dialog__header">
          <h2>新增词条</h2>
          <p>生效后，包含该词的昵称不能注册或修改。</p>
        </div>

        <p v-if="addError" class="ops-alert ops-alert--error" role="alert">{{ addError }}</p>

        <FormField id="blacklist-term" label="词条" required>
          <input
            id="blacklist-term"
            v-model="addDraft.term"
            type="text"
            class="ops-input"
            maxlength="64"
            autocomplete="off"
            placeholder="最多 64 个字符"
            :disabled="addBusy"
          />
        </FormField>

        <FormField id="blacklist-note" label="备注">
          <input
            id="blacklist-note"
            v-model="addDraft.note"
            type="text"
            class="ops-input"
            maxlength="255"
            autocomplete="off"
            placeholder="可留空"
            :disabled="addBusy"
          />
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="addBusy" @click="closeAddDialog"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="addBusy" :disabled="addBusy">保存</BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="deleteDialogOpen"
      title="确认删除词条"
      :description="deleteDescription"
      confirm-label="确认删除"
      :danger="true"
      :loading="deleteBusy"
      :error="deleteError"
      @confirm="submitDelete"
    />
  </main>
</template>

<script setup lang="ts">
import { nextTick, onMounted, reactive, ref } from 'vue'
import {
  addNicknameBlacklistTerm,
  deleteNicknameBlacklistTerm,
  listNicknameBlacklist,
  setNicknameBlacklistEnabled,
  type NicknameBlacklistTerm,
} from '../../api/accounts.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'

/**
 * 昵称黑名单页（仅系统管理员）。
 *
 * 职责：检索词条、人工补录、启停与删除。词条只影响「之后」的注册与改昵称，
 * 停用或删除不会自动恢复已处置账号的昵称——那些账号仍需本人重新设置。
 * 边界：本页不直接改任何用户昵称；处置入口在账号治理页，原名由服务端自动收录。
 */
const terms = ref<NicknameBlacklistTerm[]>([])
const loading = ref(false)
const loadError = ref('')
const actionError = ref('')
const rowBusyId = ref<number | null>(null)

const filters = reactive<{ keyword: string; enabled: 'all' | 'true' | 'false' }>({
  keyword: '',
  enabled: 'all',
})

const addDialog = ref<HTMLDialogElement | null>(null)
const addBusy = ref(false)
const addError = ref('')
const addDraft = reactive({ term: '', note: '' })

const deleteDialogOpen = ref(false)
const deleteBusy = ref(false)
const deleteError = ref('')
const deleteTarget = ref<NicknameBlacklistTerm | null>(null)

/** 删除确认文案：说清影响范围，避免把「删词条」误解成「恢复被处置的昵称」。 */
const deleteDescription = ref('')

onMounted(() => {
  void reload()
})

/** 按当前筛选读取词条；列表量级为几十到几百条，一次拉取即可。 */
async function reload(): Promise<void> {
  loading.value = true
  loadError.value = ''
  actionError.value = ''
  try {
    terms.value = await listNicknameBlacklist({
      keyword: filters.keyword.trim() || undefined,
      enabled: filters.enabled === 'all' ? undefined : filters.enabled === 'true',
    })
  } catch (error) {
    loadError.value = describeApiError(error, '昵称黑名单加载失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}

/** 词条来源中文名；未知来源原样展示，便于发现后端新增枚举。 */
function sourceLabel(source: string): string {
  return source === 'RESET' ? '处置收录' : source === 'MANUAL' ? '人工录入' : source
}

/** 启停词条；失败时回滚勾选状态并提示。 */
async function toggleEnabled(term: NicknameBlacklistTerm): Promise<void> {
  if (rowBusyId.value !== null) return
  rowBusyId.value = term.id
  actionError.value = ''
  const nextEnabled = term.enabled !== 1
  try {
    await setNicknameBlacklistEnabled(term.id, nextEnabled)
    term.enabled = nextEnabled ? 1 : 0
    notify(nextEnabled ? '词条已启用。' : '词条已停用。')
  } catch (error) {
    actionError.value = describeApiError(error, '词条状态更新失败，请重试。')
    // 失败时重新拉取，保证开关与服务端一致。
    await reload()
  } finally {
    rowBusyId.value = null
  }
}

/** 打开新增对话框并清空上次输入。 */
function openAddDialog(): void {
  addDraft.term = ''
  addDraft.note = ''
  addError.value = ''
  void nextTick(() => addDialog.value?.showModal())
}

/** 关闭新增对话框；提交期间禁止关闭。 */
function closeAddDialog(): void {
  if (addBusy.value) return
  addDialog.value?.close()
}

/** 原生 Escape 统一走关闭逻辑。 */
function onAddCancel(event: Event): void {
  event.preventDefault()
  closeAddDialog()
}

/** 人工录入词条；重复词条（含空格/全角变体）由服务端 409 拒绝。 */
async function submitAdd(): Promise<void> {
  if (addBusy.value) return
  const term = addDraft.term.trim()
  if (!term) {
    addError.value = '请输入词条。'
    return
  }
  addBusy.value = true
  addError.value = ''
  try {
    await addNicknameBlacklistTerm(term, addDraft.note.trim() || undefined)
    addDialog.value?.close()
    notify(`已新增词条「${term}」。`)
    await reload()
  } catch (error) {
    addError.value = describeApiError(error, '词条保存失败，请稍后重试。')
  } finally {
    addBusy.value = false
  }
}

/** 记录待删除词条并打开确认框。 */
function askDelete(term: NicknameBlacklistTerm): void {
  deleteTarget.value = term
  deleteError.value = ''
  deleteDescription.value = `删除词条「${term.term}」后，新昵称不再被它拦截。已处置账号的昵称不会自动恢复。`
  deleteDialogOpen.value = true
}

/** 删除词条；成功后重新拉取当前筛选结果。 */
async function submitDelete(): Promise<void> {
  const term = deleteTarget.value
  if (!term || deleteBusy.value) return
  deleteBusy.value = true
  deleteError.value = ''
  try {
    await deleteNicknameBlacklistTerm(term.id)
    deleteDialogOpen.value = false
    deleteTarget.value = null
    notify(`已删除词条「${term.term}」。`)
    await reload()
  } catch (error) {
    deleteError.value = describeApiError(error, '词条删除失败，请稍后重试。')
  } finally {
    deleteBusy.value = false
  }
}

/** 表格时间展示到分钟。 */
function formatTime(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style scoped>
.blacklist-heading-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.blacklist-toolbar {
  align-items: center;
}

.blacklist-toolbar__select {
  width: auto;
  min-width: 126px;
  flex: 0 0 auto;
  cursor: pointer;
}

/* 词条最长 64 字：表格单行省略，完整值放在 title。 */
.blacklist-term {
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.blacklist-normalized {
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 来源标签复用状态胶囊底座，只替换色相区分自动收录与人工录入。 */
.blacklist-source--reset {
  color: var(--ops-avatar-1-ink);
  background: var(--ops-avatar-1);
}

.blacklist-source--manual {
  color: var(--ops-avatar-3-ink);
  background: var(--ops-avatar-3);
}

/* 启停开关：隐藏原生控件但保留焦点，轨道与滑块走 transform，不触发布局。 */
.blacklist-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.blacklist-switch__input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
}

.blacklist-switch__track {
  position: relative;
  width: 34px;
  height: 20px;
  flex: 0 0 auto;
  border-radius: var(--ops-radius-pill);
  background: var(--ops-primary);
  transition: background-color var(--ops-dur-fast) var(--ops-ease);
}

.blacklist-switch__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 18%);
  transition: transform var(--ops-dur-fast) var(--ops-ease);
}

.blacklist-switch__input:checked + .blacklist-switch__track .blacklist-switch__thumb {
  transform: translateX(14px);
}

.blacklist-switch--off .blacklist-switch__track {
  background: var(--ops-border);
}

.blacklist-switch__input:focus-visible + .blacklist-switch__track {
  box-shadow: var(--ops-focus-ring-inset);
}

.blacklist-switch__input:disabled + .blacklist-switch__track {
  opacity: 0.6;
  cursor: not-allowed;
}

.blacklist-switch__text {
  color: var(--ops-muted);
  font-size: 12px;
}

.blacklist-dialog {
  width: min(480px, calc(100vw - 24px));
  padding: 24px;
}

@media (max-width: 640px) {
  .blacklist-heading-actions {
    width: 100%;
    justify-content: flex-end;
  }
}

@media (prefers-reduced-motion: reduce) {
  .blacklist-switch__track,
  .blacklist-switch__thumb {
    transition: none;
  }
}
</style>
