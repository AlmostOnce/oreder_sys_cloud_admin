<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">账号与身份</p>
        <h1 id="page-title">账号管理</h1>
        <p class="ops-page-lead">
          检索全平台账号，调整技术角色、强制下线、处置违规头像并启用或禁用账号。角色决定“能做什么”，管理范围决定“能看到哪些数据”，两者分开维护。
        </p>
      </div>
      <BaseButton variant="neutral" :loading="loading" :disabled="loading" @click="reload">
        刷新
      </BaseButton>
    </section>

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <section class="ops-panel ops-list-panel" aria-label="账号检索">
      <form class="ops-list-toolbar account-toolbar" @submit.prevent="applyFilters">
        <label class="ops-search">
          <span class="ops-visually-hidden">按用户名、邮箱或用户号检索</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="filters.keyword"
            type="search"
            placeholder="用户名、邮箱或完整用户号"
            autocomplete="off"
          />
          <button
            v-if="filters.keyword"
            type="button"
            class="ops-search__clear"
            @click="clearKeyword"
          >
            清除
          </button>
        </label>
        <div class="account-toolbar__right">
          <label class="account-filter">
            <span>角色</span>
            <select v-model="filters.roleCode" class="ops-input" @change="applyFilters">
              <option value="">全部角色</option>
              <option v-for="role in roleOptions" :key="role.value" :value="role.value">
                {{ role.label }}
              </option>
            </select>
          </label>
          <label class="account-filter">
            <span>状态</span>
            <select v-model="filters.status" class="ops-input" @change="applyFilters">
              <option value="all">全部状态</option>
              <option value="1">启用</option>
              <option value="0">禁用</option>
            </select>
          </label>
          <BaseButton type="submit" :disabled="loading || loadingMore">检索</BaseButton>
        </div>
      </form>

      <p class="account-search-note">
        检索结果按账号创建顺序倒序分页；切换关键词、角色或状态会从第一页重新读取，旧游标不会继续使用。
      </p>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="accounts.length === 0"
        empty-title="没有匹配的账号"
        empty-description="可以更换关键词或清空筛选条件后重新检索。"
        @retry="reload"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="账号列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">账号</th>
                <th scope="col">角色</th>
                <th scope="col">状态</th>
                <th scope="col">邮箱</th>
                <th scope="col">注册时间</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="account in accounts" :key="account.userUuid">
                <th scope="row">
                  <span class="ops-table__primary">{{ account.username }}</span>
                  <span class="ops-table__secondary">
                    用户号 {{ account.userNo
                    }}<template v-if="isSelf(account)"> · 本人</template>
                  </span>
                </th>
                <td>
                  <span class="ops-status" :class="roleClass(account.roleCode)">
                    <i aria-hidden="true"></i>{{ roleLabel(account.roleCode) }}
                  </span>
                </td>
                <td>
                  <span
                    class="ops-status"
                    :class="account.status === 1 ? 'ops-status--active' : 'ops-status--inactive'"
                  >
                    <i aria-hidden="true"></i>{{ account.status === 1 ? '启用' : '禁用' }}
                  </span>
                </td>
                <td>
                  <span class="ops-table__primary account-email">{{
                    account.email || '未绑定邮箱'
                  }}</span>
                  <span class="ops-table__secondary">
                    {{
                      !account.email
                        ? '未绑定邮箱 · 无法登录管理端'
                        : account.emailVerified
                          ? '已验证'
                          : '未验证 · 无法登录管理端'
                    }}
                  </span>
                </td>
                <td>{{ formatTime(account.createdAt) }}</td>
                <td class="ops-table__actions">
                  <BaseButton
                    variant="quiet"
                    :disabled="rowBusy || isSelf(account)"
                    :title="isSelf(account) ? '不能修改本人角色，避免自我提权或把自己锁死' : ''"
                    @click="openRoleDialog(account)"
                  >
                    改角色
                  </BaseButton>
                  <BaseButton
                    variant="quiet"
                    :disabled="rowBusy || isSelf(account)"
                    :title="
                      isSelf(account)
                        ? '下线自己等同于退出登录，请使用页面右上角的退出'
                        : '作废该账号已签发的全部令牌，账号本身不受影响'
                    "
                    @click="askRevoke(account)"
                  >
                    下线
                  </BaseButton>
                  <BaseButton
                    variant="quiet"
                    :disabled="rowBusy || isSelf(account)"
                    :title="
                      isSelf(account)
                        ? '处置动作不针对本人'
                        : '按内容封禁该头像并回落系统默认头像'
                    "
                    @click="askAvatarReset(account)"
                  >
                    重置头像
                  </BaseButton>
                  <BaseButton
                    :variant="account.status === 1 ? 'danger' : 'neutral'"
                    :disabled="rowBusy"
                    @click="askStatusChange(account)"
                  >
                    {{ account.status === 1 ? '停用' : '启用' }}
                  </BaseButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="hasMore" class="account-more">
          <BaseButton
            variant="neutral"
            :loading="loadingMore"
            :disabled="loadingMore"
            @click="loadMore"
          >
            加载更多
          </BaseButton>
        </div>
      </TableState>
    </section>

    <dialog ref="roleDialog" class="ops-dialog account-role-dialog" @cancel="onRoleCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitRole">
        <div class="ops-dialog__header">
          <span class="ops-dialog__eyebrow">调整技术角色</span>
          <h2>{{ roleTarget ? `修改 ${roleTarget.username} 的角色` : '修改账号角色' }}</h2>
          <p>
            角色决定账号能进入哪些管理端页面。保存后该账号已签发的 Access Token 会立即失效，
            需要关闭全部管理端页面并重新登录。
          </p>
        </div>

        <p v-if="roleError" class="ops-alert ops-alert--error" role="alert">{{ roleError }}</p>

        <FormField
          id="account-role"
          label="目标角色"
          description="顾客只能使用学生端；系统管理员只管理账号，不接触餐厅业务数据。"
          required
        >
          <select id="account-role" v-model="roleDraft" class="ops-input" :disabled="roleBusy">
            <option v-for="role in roleOptions" :key="role.value" :value="role.value">
              {{ role.label }}（{{ role.value }}）
            </option>
          </select>
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="roleBusy" @click="closeRoleDialog"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="roleBusy" :disabled="roleBusy"> 保存角色 </BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="roleConfirmOpen"
      title="确认修改角色"
      :description="roleConfirmDescription"
      confirm-label="确认修改角色"
      :danger="true"
      :loading="roleBusy"
      :error="roleConfirmError"
      @confirm="confirmRole"
    />

    <ConfirmDialog
      v-model:open="statusDialogOpen"
      :title="statusTarget && statusTarget.status === 1 ? '确认停用账号' : '确认启用账号'"
      :description="statusDescription"
      :confirm-label="statusTarget && statusTarget.status === 1 ? '确认停用' : '确认启用'"
      :danger="statusTarget?.status === 1"
      :loading="statusBusy"
      :error="statusError"
      @confirm="submitStatusChange"
    />

    <ConfirmDialog
      v-model:open="revokeDialogOpen"
      title="确认强制下线"
      :description="revokeDescription"
      confirm-label="确认下线"
      :loading="revokeBusy"
      :error="revokeError"
      @confirm="submitRevoke"
    />

    <ConfirmDialog
      v-model:open="avatarResetDialogOpen"
      title="确认重置违规头像"
      :description="avatarResetDescription"
      confirm-label="确认重置"
      :danger="true"
      :loading="avatarResetBusy"
      :error="avatarResetError"
      @confirm="submitAvatarReset"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import {
  listAccountDirectory,
  resetUserAvatar,
  revokeUserSessions,
  updateUserRole,
  updateUserStatus,
  type AccountRole,
  type AdminUserSummary,
} from '../../api/accounts.ts'
import { describeApiError } from '../../api/http.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 账号管理页（系统管理员）。
 *
 * 职责：按关键词、角色、状态检索账号，修改角色、强制下线、处置违规头像
 * 与启用或禁用账号。
 * 边界：本页不创建账号、不查看订单等业务数据；改角色与停用都由服务端做最后校验
 * （禁止修改本人角色、禁止停用最后一个系统管理员）。写操作成功后重新拉取当前筛选的
 * 第一页，避免本地状态与服务端漂移——强制下线与头像重置是例外：它们不改变任何
 * 列表可见字段。
 */
const accounts = ref<AdminUserSummary[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const loadError = ref('')
const actionError = ref('')
const cursor = ref<string | null>(null)
const hasMore = ref(false)
/** 行内写操作进行中，统一禁用全部行按钮，避免并发改同一账号。 */
const rowBusy = ref(false)

/** 当前登录账号；用于在前端就挡住“改自己角色”，而不是等提交后吃 403。 */
const auth = useAuthStore()

const filters = reactive({
  keyword: '',
  roleCode: '',
  status: 'all' as 'all' | '0' | '1',
})

/** 角色选项与后端 RoleCode 一一对应，不使用未定义角色。 */
const roleOptions: ReadonlyArray<{ value: AccountRole; label: string }> = [
  { value: 'CUSTOMER', label: '顾客' },
  { value: 'STALL_MANAGER', label: '档口负责人' },
  { value: 'RESTAURANT_MANAGER', label: '餐厅经理' },
  { value: 'GENERAL_MANAGER', label: '总经理' },
  { value: 'SYSTEM_ADMIN', label: '系统管理员' },
]

const roleDialog = ref<HTMLDialogElement | null>(null)
const roleBusy = ref(false)
const roleError = ref('')
const roleTarget = ref<AdminUserSummary | null>(null)
const roleDraft = ref<AccountRole>('CUSTOMER')

/** 待确认的角色变更：选完角色后先收起编辑框，再走一次二次确认。 */
const rolePending = ref<{ account: AdminUserSummary; nextRole: AccountRole } | null>(null)
const roleConfirmOpen = ref(false)
const roleConfirmError = ref('')

const statusDialogOpen = ref(false)
const statusBusy = ref(false)
const statusError = ref('')
const statusTarget = ref<AdminUserSummary | null>(null)

const revokeDialogOpen = ref(false)
const revokeBusy = ref(false)
const revokeError = ref('')
const revokeTarget = ref<AdminUserSummary | null>(null)

const avatarResetDialogOpen = ref(false)
const avatarResetBusy = ref(false)
const avatarResetError = ref('')
const avatarResetTarget = ref<AdminUserSummary | null>(null)

/** 状态确认文案：停用会阻止登录，启用会恢复登录能力，两者影响不同。 */
const statusDescription = computed(() => {
  const account = statusTarget.value
  if (!account) return ''
  if (account.status === 1) {
    return `停用「${account.username}（${account.userNo}）」后，该账号将无法登录任何端。已签发的令牌会在服务端校验时被拒绝。`
  }
  return `启用「${account.username}（${account.userNo}）」后，该账号可在角色允许的页面重新登录。`
})

/**
 * 下线确认文案。
 *
 * 必须说清三件事：作废的是什么（两类令牌）、对方要做什么（重新登录）、
 * 什么没有变（账号状态与角色）——最后一条最容易被误会成"停用"。
 */
const revokeDescription = computed(() => {
  const account = revokeTarget.value
  if (!account) return ''
  return `让「${account.username}（${account.userNo}）」立即下线：该账号已签发的访问令牌与刷新令牌都会作废，需要用密码重新登录。账号状态与角色不变，也不影响下一次登录。`
})

/**
 * 重置头像确认文案。
 *
 * 三件事必须说清：封的是"内容"（换文件键重传也没用）、连带范围（其他人传过同一张图
 * 也会被一起封）、展示延迟（图片缓存最长 1 小时，之后自动消失）。
 */
const avatarResetDescription = computed(() => {
  const account = avatarResetTarget.value
  if (!account) return ''
  return `重置「${account.username}（${account.userNo}）」的头像：该图片内容会被加入黑名单（同一张图换任何方式重传都会被拒绝），原文件删除后全端展示立即回落系统默认头像。若其他账号曾上传过相同图片，也会被一并封禁。部分浏览器因缓存最长 1 小时内仍显示旧头像，到期后自动消失。`
})

/**
 * 改角色确认文案。
 * 必须把三件事说清楚：旧令牌立即失效、对方要重新登录、原有管理范围不会跟着角色变。
 * 最后一条是文档点明的易误解处——降级成顾客后，餐厅范围记录仍在，只是不再生效。
 */
const roleConfirmDescription = computed(() => {
  const pending = rolePending.value
  if (!pending) return ''
  const { account, nextRole } = pending
  return `将「${account.username}（${account.userNo}）」从「${roleLabel(account.roleCode)}」改为「${roleLabel(nextRole)}」。保存后该账号已签发的令牌立即失效，对方需要关闭全部管理端页面并重新登录。角色变更不调整管理范围，原有范围记录需由总经理另行清理。`
})

onMounted(() => {
  void reload()
})

/** 确认框被关闭（取消或完成）后丢弃待确认变更，避免下次误用。 */
watch(roleConfirmOpen, (open) => {
  if (!open) rolePending.value = null
})

/** 关键词或筛选变化后从第一页重新检索。 */
function applyFilters(): void {
  void reload()
}

/** 清空关键词并立即重新检索。 */
function clearKeyword(): void {
  filters.keyword = ''
  void reload()
}

/** 读取当前筛选的第一页；保留旧列表直到新数据返回，避免表格闪烁。 */
async function reload(): Promise<void> {
  loading.value = true
  loadError.value = ''
  cursor.value = null
  hasMore.value = false
  try {
    const page = await listAccountDirectory(queryParams())
    accounts.value = page.items
    cursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    loadError.value = describeApiError(error, '账号目录加载失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}

/** 按当前游标加载下一页并追加。 */
async function loadMore(): Promise<void> {
  if (!hasMore.value || loadingMore.value || cursor.value === null) return
  loadingMore.value = true
  try {
    const page = await listAccountDirectory({
      ...queryParams(),
      cursor: cursor.value,
    })
    accounts.value = [...accounts.value, ...page.items]
    cursor.value = page.nextCursor
    hasMore.value = page.hasMore
  } catch (error) {
    actionError.value = describeApiError(error, '加载更多账号失败，请重新检索。')
  } finally {
    loadingMore.value = false
  }
}

/** 组装检索参数；空值交给请求层忽略。 */
function queryParams() {
  return {
    keyword: filters.keyword.trim() || undefined,
    roleCode: filters.roleCode || undefined,
    status: filters.status === 'all' ? undefined : Number(filters.status),
  }
}

/** 打开改角色对话框，默认选中当前角色；本人角色在前端直接拦截。 */
async function openRoleDialog(account: AdminUserSummary): Promise<void> {
  if (isSelf(account)) {
    notify('不能修改本人角色，避免自我提权或把自己锁死。', 'info')
    return
  }
  roleTarget.value = account
  roleDraft.value = account.roleCode as AccountRole
  roleError.value = ''
  await nextTick()
  roleDialog.value?.showModal()
}

/** 关闭改角色对话框；提交期间禁止关闭。 */
function closeRoleDialog(): void {
  if (roleBusy.value) return
  roleDialog.value?.close()
}

/** 原生 Escape 统一走关闭逻辑。 */
function onRoleCancel(event: Event): void {
  event.preventDefault()
  closeRoleDialog()
}

/**
 * 校验后收起编辑框，转入二次确认。
 *
 * 改角色是系统管理员风险最高的操作：一次误点就会让对端立刻掉线，且原有管理范围
 * 不会跟着角色变化。所以保存按钮不直接提交，先让操作者确认改的是谁、改成什么。
 */
async function submitRole(): Promise<void> {
  const account = roleTarget.value
  if (!account || roleBusy.value) return
  if (roleDraft.value === account.roleCode) {
    roleError.value = '新角色与当前角色相同，无需保存。'
    return
  }
  rolePending.value = { account, nextRole: roleDraft.value }
  roleConfirmError.value = ''
  roleDialog.value?.close()
  roleConfirmOpen.value = true
}

/** 二次确认后真正提交；失败文案原样展示服务端原因，并留在框内以便重试。 */
async function confirmRole(): Promise<void> {
  const pending = rolePending.value
  if (!pending || roleBusy.value) return
  roleBusy.value = true
  rowBusy.value = true
  roleConfirmError.value = ''
  try {
    await updateUserRole(pending.account.userUuid, pending.nextRole)
    roleConfirmOpen.value = false
    notify(
      `已将 ${pending.account.username} 的角色改为「${roleLabel(pending.nextRole)}」，旧令牌已失效，对方需重新登录管理端。`,
    )
    await reload()
  } catch (error) {
    roleConfirmError.value = describeApiError(error, '角色修改失败，请稍后重试。')
  } finally {
    roleBusy.value = false
    rowBusy.value = false
  }
}

/** 记录目标账号并打开启停二次确认。 */
function askStatusChange(account: AdminUserSummary): void {
  statusTarget.value = account
  statusError.value = ''
  statusDialogOpen.value = true
}

/** 执行启停；禁用最后一个启用的系统管理员会被后端拒绝，错误留在对话框内。 */
async function submitStatusChange(): Promise<void> {
  const account = statusTarget.value
  if (!account || statusBusy.value) return
  const nextStatus = account.status === 1 ? 0 : 1
  statusBusy.value = true
  rowBusy.value = true
  statusError.value = ''
  try {
    await updateUserStatus(account.userUuid, nextStatus)
    statusDialogOpen.value = false
    notify(nextStatus === 1 ? '账号已启用。' : '账号已停用，旧登录将无法继续使用。')
    statusTarget.value = null
    await reload()
  } catch (error) {
    statusError.value = describeApiError(error, '账号状态修改失败，请稍后重试。')
  } finally {
    statusBusy.value = false
    rowBusy.value = false
  }
}

/** 记录目标账号并打开下线确认。 */
function askRevoke(account: AdminUserSummary): void {
  if (isSelf(account)) {
    notify('下线自己等同于退出登录，请使用页面右上角的退出。', 'info')
    return
  }
  revokeTarget.value = account
  revokeError.value = ''
  revokeDialogOpen.value = true
}

/**
 * 执行强制下线。
 *
 * 成功后不重新拉取列表：账号状态与角色都没变，列表不会有任何差别；
 * 刷新反而会让操作者误以为"下线"改了什么可见的东西。
 */
async function submitRevoke(): Promise<void> {
  const account = revokeTarget.value
  if (!account || revokeBusy.value) return
  revokeBusy.value = true
  rowBusy.value = true
  revokeError.value = ''
  try {
    await revokeUserSessions(account.userUuid)
    revokeDialogOpen.value = false
    revokeTarget.value = null
    notify(`已将 ${account.username} 的登录令牌全部作废，对方需要重新登录。`)
  } catch (error) {
    revokeError.value = describeApiError(error, '强制下线失败，请稍后重试。')
  } finally {
    revokeBusy.value = false
    rowBusy.value = false
  }
}

/** 记录目标账号并打开头像重置确认。 */
function askAvatarReset(account: AdminUserSummary): void {
  if (isSelf(account)) {
    notify('处置动作不针对本人，请走个人资料自助修改。', 'info')
    return
  }
  avatarResetTarget.value = account
  avatarResetError.value = ''
  avatarResetDialogOpen.value = true
}

/**
 * 执行头像重置。
 *
 * 成功后不重新拉取列表：头像不是目录字段，列表不会有任何差别。
 * 未设置自定义头像会被后端 409 拒绝，错误文案会展示在确认框里。
 */
async function submitAvatarReset(): Promise<void> {
  const account = avatarResetTarget.value
  if (!account || avatarResetBusy.value) return
  avatarResetBusy.value = true
  rowBusy.value = true
  avatarResetError.value = ''
  try {
    await resetUserAvatar(account.userUuid)
    avatarResetDialogOpen.value = false
    avatarResetTarget.value = null
    notify(`已重置 ${account.username} 的头像，该图片内容已加入黑名单。`)
  } catch (error) {
    avatarResetError.value = describeApiError(error, '头像重置失败，请稍后重试。')
  } finally {
    avatarResetBusy.value = false
    rowBusy.value = false
  }
}

/** 判断是否为当前登录账号本人；本人角色不允许修改。 */
function isSelf(account: AdminUserSummary): boolean {
  return Boolean(account.userUuid) && account.userUuid === auth.profile?.userUuid
}

/** 角色中文名；未知角色原样展示，便于发现后端新增枚举。 */
function roleLabel(roleCode: string): string {
  return roleOptions.find((role) => role.value === roleCode)?.label ?? roleCode
}

/** 角色徽标配色：系统管理员使用主色，业务角色使用中性色。 */
function roleClass(roleCode: string): string {
  return roleCode === 'SYSTEM_ADMIN' ? 'ops-status--open' : 'ops-status--active'
}

/** 表格中的时间展示到分钟。 */
function formatTime(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style scoped>
/*
 * 账号页样式：检索区保持单行工具栏，筛选项与检索按钮靠右；
 * 表格操作列固定放改角色与启停，避免与账号信息混在同一视觉层次。
 */
.account-toolbar {
  flex-wrap: wrap;
}

.account-toolbar__right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.account-filter {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-muted);
  font-size: 12px;
}

.account-filter .ops-input {
  min-width: 130px;
}

.account-search-note {
  margin: 0 0 12px;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
}

.account-email {
  font-family: var(--font-mono);
  font-size: 12px;
}

.account-more {
  display: flex;
  justify-content: center;
  padding: 16px 0 4px;
}

.account-role-dialog {
  width: min(480px, calc(100vw - 24px));
  padding: 24px;
}

@media (max-width: 640px) {
  .account-toolbar__right {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
