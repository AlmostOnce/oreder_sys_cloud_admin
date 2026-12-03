<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">账号治理</h1>
      </div>
      <BaseButton
        variant="neutral"
        :loading="loading || summaryLoading"
        :disabled="loading || summaryLoading"
        @click="refreshAll"
      >
        刷新
      </BaseButton>
    </section>

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <!--
      概览卡只展示服务端可复算的口径：全部、启用、封禁。
      汇总需要逐页拉取账号目录，失败时保留「—」而不是拿部分数据充数。
    -->
    <section class="account-stats" aria-label="账号概览" :aria-busy="summaryLoading">
      <article
        v-for="card in summaryCards"
        :key="card.label"
        class="account-stat"
        :class="`account-stat--${card.tone}`"
      >
        <span class="account-stat__icon" aria-hidden="true">
          <svg viewBox="0 0 20 20">
            <path v-for="path in card.icon" :key="path" :d="path" />
          </svg>
        </span>
        <span class="account-stat__copy">
          <span class="account-stat__label">{{ card.label }}</span>
          <strong class="account-stat__value">{{ card.value }}</strong>
          <span class="account-stat__hint">{{ card.hint }}</span>
        </span>
      </article>
    </section>

    <p v-if="summaryError" class="account-stats__error" role="alert">{{ summaryError }}</p>

    <section class="ops-panel account-filters" aria-label="账号检索">
      <form class="account-filters__form" @submit.prevent="applyFilters">
        <label class="ops-search account-filters__search">
          <span class="ops-visually-hidden">按用户名、邮箱或用户号检索</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="filters.keyword"
            type="search"
            placeholder="搜索用户名、邮箱或用户号"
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
        <select
          v-model="filters.roleCode"
          class="ops-input account-filters__select"
          aria-label="按角色筛选"
        >
          <option value="">全部角色</option>
          <option v-for="role in roleOptions" :key="role.value" :value="role.value">
            {{ role.label }}
          </option>
        </select>
        <select
          v-model="filters.status"
          class="ops-input account-filters__select"
          aria-label="按状态筛选"
        >
          <option value="all">全部状态</option>
          <option value="1">启用</option>
          <option value="0">封禁中</option>
        </select>
        <BaseButton
          class="account-filters__submit"
          type="submit"
          :disabled="loading || loadingMore"
        >
          检索
        </BaseButton>
      </form>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="账号列表">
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
                  <span class="account-cell">
                    <span
                      class="account-avatar"
                      :class="`account-avatar--tone-${avatarTone(account.username)}`"
                      aria-hidden="true"
                      >{{ initial(account.username) }}</span
                    >
                    <span class="account-cell__text">
                      <span class="account-name-line">
                        <span class="ops-table__primary account-name" :title="account.username">{{
                          account.username
                        }}</span>
                        <!-- 处置名最长 81 字，表格只显示省略号；复制按钮用于取到完整昵称。 -->
                        <button
                          type="button"
                          class="account-name-copy"
                          aria-label="复制完整昵称"
                          title="复制完整昵称"
                          @click.stop="copyNickname(account.username)"
                        >
                          复制
                        </button>
                      </span>
                      <span class="ops-table__secondary">
                        用户号 {{ account.userNo
                        }}<template v-if="isSelf(account)"> · 本人</template>
                      </span>
                    </span>
                  </span>
                </th>
                <td>
                  <span class="account-role" :class="`account-role--${roleTone(account.roleCode)}`">
                    {{ roleLabel(account.roleCode) }}
                  </span>
                </td>
                <td>
                  <span
                    class="ops-status"
                    :class="account.status === 1 ? 'ops-status--active' : 'ops-status--danger'"
                  >
                    <i aria-hidden="true"></i>{{ statusLabel(account) }}
                  </span>
                  <span v-if="account.status === 0" class="ops-table__secondary">
                    {{ banDeadlineText(account) }}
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
                <td class="ops-table__actions account-actions">
                  <BaseButton
                    variant="quiet"
                    class="account-menu__trigger"
                    :disabled="rowBusy || isSelf(account)"
                    :aria-expanded="menuOpenFor === account.userUuid"
                    aria-haspopup="menu"
                    aria-label="账号操作"
                    :title="isSelf(account) ? '不能对本人账号执行处置操作' : ''"
                    @click="toggleMenu(account, $event)"
                  >
                    <svg class="account-menu__dots" viewBox="0 0 20 20" aria-hidden="true">
                      <circle cx="4" cy="10" r="1.4" />
                      <circle cx="10" cy="10" r="1.4" />
                      <circle cx="16" cy="10" r="1.4" />
                    </svg>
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
          <h2>{{ roleTarget ? `为 ${roleTarget.username} 分配角色` : '分配角色' }}</h2>
          <p>保存后该账号需要重新登录。</p>
        </div>

        <p v-if="roleError" class="ops-alert ops-alert--error" role="alert">{{ roleError }}</p>

        <FormField id="account-role" label="目标角色" required>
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
          <BaseButton type="submit" :loading="roleBusy" :disabled="roleBusy"> 确认分配 </BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="roleConfirmOpen"
      title="确认分配角色"
      :description="roleConfirmDescription"
      confirm-label="确认分配角色"
      :danger="true"
      :loading="roleBusy"
      :error="roleConfirmError"
      @confirm="confirmRole"
    />

    <!-- 封禁量刑对话框：选快捷档或自定义截止时间，确认后进入二次确认。 -->
    <dialog ref="banDialog" class="ops-dialog account-role-dialog" @cancel="onBanCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="confirmBanPreset">
        <div class="ops-dialog__header">
          <h2>{{ banTarget ? `封禁 ${banTarget.username}` : '封禁账号' }}</h2>
          <p>封禁立即生效，该账号会被踢下线。</p>
        </div>

        <p v-if="banError" class="ops-alert ops-alert--error" role="alert">{{ banError }}</p>

        <FormField id="account-ban-preset" label="封禁时长" description="到期后自动解封。" required>
          <div class="ban-presets" role="radiogroup" aria-label="封禁时长">
            <button
              v-for="preset in banPresets"
              :key="preset.value"
              type="button"
              class="ban-preset"
              :class="{ 'ban-preset--active': banDraft.preset === preset.value }"
              :disabled="banBusy"
              @click="banDraft.preset = preset.value"
            >
              {{ preset.label }}
            </button>
          </div>
        </FormField>

        <FormField
          v-if="banDraft.preset === 'custom'"
          id="account-ban-custom"
          label="截止时间"
          description="必须晚于当前时间；以服务器时间为准判定到期。"
          required
        >
          <input
            id="account-ban-custom"
            v-model="banDraft.customValue"
            type="datetime-local"
            class="ops-input"
            :disabled="banBusy"
          />
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="banBusy" @click="closeBanDialog"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="false" :disabled="banBusy"> 下一步 </BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="banConfirmOpen"
      :title="banConfirmTitle"
      :description="banDescription"
      :confirm-label="banConfirmLabel"
      :danger="true"
      :loading="statusBusy"
      :error="statusError"
      @confirm="submitBan"
    />

    <ConfirmDialog
      v-model:open="unbanConfirmOpen"
      title="确认解封账号"
      :description="unbanDescription"
      confirm-label="确认解封"
      :loading="statusBusy"
      :error="statusError"
      @confirm="submitUnban"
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

    <!--
      会话治理：列表只展示仍可续期的会话，绝不返回刷新令牌。
      单台下线走独立二次确认；全量失效仍由上面的「强制下线」完成。
    -->
    <dialog
      ref="sessionDialog"
      class="ops-dialog account-session-dialog"
      @cancel="onSessionCancel"
    >
      <div class="ops-dialog__header">
        <h2>{{ sessionTarget ? `${sessionTarget.username} 的活动会话` : '活动会话' }}</h2>
        <p>
          只显示当前仍可续期的会话。设备标签来自登录时的 User-Agent，IP 来自请求来源，
          仅供人工辨认；会话标识只展示前缀，不能用于兑换令牌。
        </p>
      </div>

      <p v-if="deviceRevokeError" class="ops-alert ops-alert--error" role="alert">
        {{ deviceRevokeError }}
      </p>

      <TableState
        :loading="sessionLoading"
        :error="sessionError"
        :empty="sessions.length === 0"
        empty-title="没有活动会话"
        empty-description="该账号当前没有可续期的登录会话。"
        @retry="reloadSessions"
      >
        <ul class="account-session-list">
          <li v-for="session in sessions" :key="session.sessionId" class="account-session-item">
            <div class="account-session-item__main">
              <strong class="account-session-item__device">{{ session.deviceLabel }}</strong>
              <span class="account-session-item__meta">
                {{ session.clientIp || '未知来源' }} · 会话 {{ shortSessionId(session.sessionId) }}
              </span>
              <span class="account-session-item__meta">
                首次登录 {{ formatTime(session.issuedAt) }} · 最近活动
                {{ formatTime(session.lastActiveAt) }} · 到期 {{ formatTime(session.expiresAt) }}
              </span>
            </div>
            <!--
              二次确认直接展开在行内：不再开一个嵌套原生 dialog。
              嵌套 modal 会让点击落在 inert 背景上，表现为按钮"点了没反应"。
            -->
            <div v-if="confirmingSessionId === session.sessionId" class="account-session-actions">
              <span class="account-session-actions__hint">确认下线这台设备？</span>
              <BaseButton
                variant="danger"
                :loading="deviceRevokeBusy"
                @click="submitDeviceRevoke(session)"
              >
                确认下线
              </BaseButton>
              <BaseButton
                variant="neutral"
                :disabled="deviceRevokeBusy"
                @click="cancelDeviceRevoke"
              >
                取消
              </BaseButton>
            </div>
            <BaseButton
              v-else
              variant="danger"
              :disabled="sessionLoading || deviceRevokeBusy"
              @click="askDeviceRevoke(session)"
            >
              下线此设备
            </BaseButton>
          </li>
        </ul>
      </TableState>

      <p class="account-session-hint">
        下线单台设备只删除该设备的刷新令牌，其它设备继续可用；要让所有设备立即失效，请关闭本窗口后使用「强制下线」。
      </p>

      <div class="ops-dialog__actions">
        <BaseButton variant="neutral" :disabled="sessionLoading || deviceRevokeBusy" @click="closeSessionDialog">
          关闭
        </BaseButton>
      </div>
    </dialog>

    <ConfirmDialog
      v-model:open="avatarResetDialogOpen"
      title="确认封禁头像"
      :description="avatarResetDescription"
      confirm-label="确认封禁"
      :danger="true"
      :loading="avatarResetBusy"
      :error="avatarResetError"
      @confirm="submitAvatarReset"
    />

    <!--
      封禁昵称：可选指定新昵称，留空由服务端生成「原名#16位标记」。
      后端动作名仍是 nickname/reset，页面用「封禁」表达处置语义；
      三项后果必须写在对话框内：原名入黑名单、所有端重新登录、历史文本不会回溯。
    -->
    <dialog ref="nicknameDialog" class="ops-dialog account-role-dialog" @cancel="onNicknameCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitNicknameReset">
        <div class="ops-dialog__header">
          <h2>{{ nicknameTarget ? `封禁 ${nicknameTarget.username} 的昵称` : '封禁昵称' }}</h2>
          <p>
            原昵称会被封禁并加入黑名单，账号昵称改为「原名#16
            位标记」；该账号所有端需要重新登录。原昵称文本会一直显示在历史评论中，直到用户自行修改。
          </p>
        </div>

        <p v-if="nicknameError" class="ops-alert ops-alert--error" role="alert">
          {{ nicknameError }}
        </p>

        <FormField
          id="account-nickname-replacement"
          label="新昵称（可选）"
          description="留空则使用 原名#标记；填写时需为 2 至 64 个字符。"
        >
          <input
            id="account-nickname-replacement"
            v-model="nicknameDraft"
            type="text"
            class="ops-input"
            maxlength="64"
            autocomplete="off"
            placeholder="留空则使用 原名#标记"
            :disabled="nicknameBusy"
          />
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="nicknameBusy" @click="closeNicknameDialog"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="nicknameBusy" :disabled="nicknameBusy">
            确认封禁
          </BaseButton>
        </div>
      </form>
    </dialog>

    <!--
      行操作菜单：直接放在页面根容器里，不做 Teleport。
      .ops-page 本身没有 overflow 或 transform，fixed 定位不会被表格滚动容器裁剪；
      留在原地还能继承 .operations-theme 上的 --ops-* 设计令牌（挂到 body 会掉色）。
    -->
    <div
      v-if="menuOpenFor"
      ref="menuEl"
      class="account-menu"
      :style="menuStyle"
      role="menu"
      aria-label="账号操作"
    >
      <button
        type="button"
        role="menuitem"
        class="account-menu__item"
        @click="runMenuAction('role')"
      >
        分配角色
      </button>
      <button
        type="button"
        role="menuitem"
        class="account-menu__item"
        @click="runMenuAction('sessions')"
      >
        会话管理
      </button>
      <button
        type="button"
        role="menuitem"
        class="account-menu__item"
        @click="runMenuAction('revoke')"
      >
        强制下线
      </button>
      <button
        type="button"
        role="menuitem"
        class="account-menu__item"
        @click="runMenuAction('avatar')"
      >
        封禁头像
      </button>
      <button
        type="button"
        role="menuitem"
        class="account-menu__item"
        @click="runMenuAction('nickname')"
      >
        封禁昵称
      </button>
      <div class="account-menu__divider" role="separator"></div>
      <button
        type="button"
        role="menuitem"
        class="account-menu__item account-menu__item--danger"
        @click="runMenuAction('ban')"
      >
        {{ menuTarget?.status === 1 ? '封禁账号' : '解除封禁' }}
      </button>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import {
  listAccountDirectory,
  listUserSessions,
  resetUserAvatar,
  resetUserNickname,
  revokeUserSession,
  revokeUserSessions,
  updateUserRole,
  updateUserStatus,
  type AccountRole,
  type AdminUserSummary,
  type UserSession,
} from '../../api/accounts.ts'
import { describeApiError } from '../../api/http.ts'
import {
  fetchAccountDirectorySummary,
  type AccountDirectorySummary,
} from '../../api/account-summary.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 账号治理页（系统管理员）。
 *
 * 职责：按关键词、角色、状态检索账号，分配角色、查看活动会话、按设备或全量下线、
 * 封禁违规头像与封禁或解封账号；页头的概览卡按全量账号目录汇总。
 * 边界：本页不创建账号、不查看订单等业务数据；分配角色与封禁都由服务端做最后校验
 * （禁止修改本人角色、禁止封禁最后一个系统管理员）。写操作成功后重新拉取当前筛选的
 * 第一页，避免本地状态与服务端漂移——会话下线、强制下线与头像封禁是例外：它们不改变
 * 任何列表可见字段。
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

/**
 * 全量账号概览。
 *
 * 目录接口是游标分页且不返回总数，概览卡需要总数、启用数与封禁数，
 * 因此由 account-summary 逐页拉取后本地汇总。汇总失败时整组卡片显示「—」，
 * 不使用已拉到的部分数据冒充总数；刷新按钮会同时重试列表与汇总。
 */
const summary = ref<AccountDirectorySummary | null>(null)
const summaryLoading = ref(false)
const summaryError = ref('')

/** 概览卡片的配色语义：金、绿、红分别对应全部、启用、封禁。 */
type SummaryTone = 'honey' | 'success' | 'danger'

interface SummaryCard {
  label: string
  value: string
  hint: string
  tone: SummaryTone
  /** 20 栅格线条图标路径，只用于装饰。 */
  icon: string[]
}

/** 三张卡片的展示值；汇总中或失败时显示占位符，不展示半成品数字。 */
const summaryCards = computed<SummaryCard[]>(() => {
  const data = summary.value
  const weekAdded = data ? data.dailyNew.reduce((sum, day) => sum + day.count, 0) : 0
  const percentOf = (count: number) =>
    data && data.total > 0 ? `${Math.round((count / data.total) * 100)}%` : '0%'
  const pendingHint = summaryLoading.value
    ? '正在汇总'
    : summaryError.value
      ? '刷新重试'
      : '暂无数据'

  const totalValue = data ? formatCount(data.total) : '—'

  return [
    {
      label: '全部账号',
      value: totalValue,
      hint: data ? `近 7 日新增 ${formatCount(weekAdded)}` : pendingHint,
      tone: 'honey',
      icon: [
        'M7.4 9.2a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z',
        'M2.8 16.4c0-2.5 2-4.1 4.6-4.1s4.6 1.6 4.6 4.1',
        'M13.4 9.2a2.4 2.4 0 1 0 0-4.8',
        'M13.8 12.5c2 .3 3.4 1.7 3.4 3.9',
      ],
    },
    {
      label: '启用账号',
      value: data ? formatCount(data.active) : '—',
      hint: data ? `占全部 ${percentOf(data.active)}` : pendingHint,
      tone: 'success',
      icon: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm6.8 10.2 2.1 2.1 4.3-4.5'],
    },
    {
      label: '封禁中',
      value: data ? formatCount(data.banned) : '—',
      hint: data ? `占全部 ${percentOf(data.banned)}` : pendingHint,
      tone: 'danger',
      icon: ['M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm5.4 5.4 9.2 9.2'],
    },
  ]
})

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

const statusBusy = ref(false)
const statusError = ref('')

/**
 * 封禁交互状态（违规处置方案 §4）。
 *
 * banDialog 承载量刑选择（快捷档 + 自定义时间），确认后转入 banConfirm 二次确认；
 * unbanConfirm 承载解封确认（解封不带时间，立即恢复）。
 */
const banDialog = ref<HTMLDialogElement | null>(null)
const banBusy = ref(false)
const banError = ref('')
const banTarget = ref<AdminUserSummary | null>(null)
const banDraft = reactive<{ preset: BanPreset; customValue: string }>({
  preset: '7d',
  customValue: '',
})
const banConfirmOpen = ref(false)
const unbanConfirmOpen = ref(false)
const unbanTarget = ref<AdminUserSummary | null>(null)

/** 快捷档定义；默认 7 天（升级制自动量刑同款时长，管理员心智一致）。 */
type BanPreset = '1d' | '7d' | '30d' | 'forever' | 'custom'
const banPresets: ReadonlyArray<{ value: BanPreset; label: string }> = [
  { value: '1d', label: '1 天' },
  { value: '7d', label: '7 天' },
  { value: '30d', label: '30 天' },
  { value: 'forever', label: '永久' },
  { value: 'custom', label: '自定义' },
]

const revokeDialogOpen = ref(false)
const revokeBusy = ref(false)
const revokeError = ref('')
const revokeTarget = ref<AdminUserSummary | null>(null)

/**
 * 会话治理状态。
 *
 * 列表接口只读、随时变化，不写审计也不进概览；单次下线走二次确认，
 * 与「强制下线」的全量作废明确分开。会话列表与确认框独立保存错误，
 * 失败后可原地重试，不必从菜单重新进入。
 */
const sessionDialog = ref<HTMLDialogElement | null>(null)
const sessionTarget = ref<AdminUserSummary | null>(null)
const sessions = ref<UserSession[]>([])
const sessionLoading = ref(false)
const sessionError = ref('')

/** 行内二次确认：只展开当前这一行，避免嵌套 modal 抢点击。 */
const confirmingSessionId = ref<string | null>(null)
const deviceRevokeBusy = ref(false)
const deviceRevokeError = ref('')

const avatarResetDialogOpen = ref(false)
const avatarResetBusy = ref(false)
const avatarResetError = ref('')
const avatarResetTarget = ref<AdminUserSummary | null>(null)

/**
 * 封禁昵称交互状态。
 *
 * 昵称处置会同时改名、踢人、收录词条并可能自动封禁，后果不可撤销，
 * 因此沿用「原生对话框收集参数」而不是单击即执行；失败原因保留在对话框内，
 * 管理员可调整指定名后重试，不必重新打开菜单。
 */
const nicknameDialog = ref<HTMLDialogElement | null>(null)
const nicknameBusy = ref(false)
const nicknameError = ref('')
const nicknameTarget = ref<AdminUserSummary | null>(null)
const nicknameDraft = ref('')

/**
 * 行操作菜单状态。
 *
 * 六个动作聚合成一个入口，避免操作列随功能增加继续横向变宽。同一时刻只允许
 * 展开一行；菜单用 fixed 定位，因此表格横向滚动或容器裁剪都不会截断它，
 * 代价是滚动与缩放时必须主动收起（位置会失效）。
 */
const menuOpenFor = ref<string | null>(null)
const menuTarget = ref<AdminUserSummary | null>(null)
const menuStyle = ref<Record<string, string>>({})
const menuEl = ref<HTMLElement | null>(null)
/** 触发菜单的按钮，收起时把焦点还回去，键盘操作不会丢位置。 */
let menuTrigger: HTMLElement | null = null

/** 菜单尺寸用于选择向上或向下展开；宽度写死便于右对齐触发器。 */
const MENU_WIDTH = 168
/** 六项 + 分隔线 + 内边距的实际高度；向上展开时据此留出间隙。 */
const MENU_HEIGHT = 238
const MENU_GAP = 6

/** 状态列文案：启用 / 封禁中。 */
function statusLabel(account: AdminUserSummary): string {
  return account.status === 1 ? '启用' : '封禁中'
}

/** 封禁行的次要文案：限期封禁显示到期日，永久封禁明确标注。 */
function banDeadlineText(account: AdminUserSummary): string {
  if (!account.bannedUntil) return '永久封禁 · 只能人工解封'
  return `封禁至 ${formatTime(account.bannedUntil)} · 到期自动恢复`
}

/**
 * 把封禁时长换算成后端 LocalDateTime 可解析的本地时间字符串。
 *
 * 后端 bannedUntil 是 LocalDateTime（无时区），必须传 "YYYY-MM-DDTHH:mm:ss"
 * 本地时间格式；ISO 带时区后缀会被反序列化拒绝。
 */
function banDeadlineIso(): string | undefined {
  const preset = banDraft.preset
  if (preset === 'forever') return undefined
  if (preset === 'custom') {
    if (!banDraft.customValue) return undefined
    return banDraft.customValue.length === 16 ? banDraft.customValue + ':00' : banDraft.customValue
  }
  const days = preset === '1d' ? 1 : preset === '7d' ? 7 : 30
  const d = new Date(Date.now() + days * 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
  )
}

/**
 * 封禁二次确认文案。必须说清三件事（方案 §4）：
 * 存量令牌立即失效、到期自动恢复（无需人工解封）、永久封禁只能人工解封。
 */
const banDescription = computed(() => {
  const account = banTarget.value
  if (!account) return ''
  const preset = banDraft.preset
  const durationText =
    preset === 'forever'
      ? '永久'
      : preset === 'custom'
        ? `至 ${banDeadlineIso() ?? '（未选择时间）'}`
        : (banPresets.find((p) => p.value === preset)?.label ?? '')
  const untilText =
    preset === 'forever'
      ? '永久封禁只能由管理员人工解封。'
      : '到期后账号在下次登录时自动解封，无需人工操作。'
  return `封禁「${account.username}（${account.userNo}）」，时长：${durationText}。已签发的令牌立即失效，该账号将无法登录任何端；${untilText}`
})

const banConfirmTitle = computed(() => {
  const account = banTarget.value
  return account ? `确认封禁 ${account.username}` : '确认封禁账号'
})

const banConfirmLabel = computed(() =>
  banDraft.preset === 'forever' ? '确认永久封禁' : '确认封禁',
)

/** 解封确认文案：立即恢复登录，历史截止时间由服务端清空。 */
const unbanDescription = computed(() => {
  const account = unbanTarget.value
  if (!account) return ''
  return `解封「${account.username}（${account.userNo}）」后，该账号可在角色允许的页面立即重新登录，封禁截止时间由服务端清除。`
})

/**
 * 下线确认文案。
 *
 * 必须说清三件事：作废的是什么（两类令牌）、对方要做什么（重新登录）、
 * 什么没有变（账号状态与角色）——最后一条最容易被误会成"封禁"。
 */
const revokeDescription = computed(() => {
  const account = revokeTarget.value
  if (!account) return ''
  return `让「${account.username}（${account.userNo}）」立即下线：该账号已签发的访问令牌与刷新令牌都会作废，需要用密码重新登录。账号状态与角色不变，也不影响下一次登录。`
})

/**
 * 封禁头像确认文案。
 *
 * 三件事必须说清：封的是"内容"（换文件键重传也没用）、连带范围（其他人传过同一张图
 * 也会被一起封）、展示延迟（图片缓存最长 1 小时，之后自动消失）。
 */
const avatarResetDescription = computed(() => {
  const account = avatarResetTarget.value
  if (!account) return ''
  return `封禁「${account.username}（${account.userNo}）」的头像：该图片内容会被加入黑名单（同一张图换任何方式重传都会被拒绝），原文件删除后全端展示立即回落系统默认头像。若其他账号曾上传过相同图片，会一并封禁。部分浏览器因缓存最长 1 小时内仍显示旧头像，到期后自动消失。`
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
  return `将「${account.username}（${account.userNo}）」的角色由「${roleLabel(account.roleCode)}」变更为「${roleLabel(nextRole)}」。提交后该账号已签发的令牌立即失效，对方需关闭全部管理端页面并重新登录。角色分配不改变数据范围，原有范围记录需由总经理另行清理。`
})

onMounted(() => {
  void reload()
  void loadSummary()
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onDocumentKeydown)
  window.addEventListener('scroll', onViewportChange, true)
  window.addEventListener('resize', onViewportChange)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onDocumentKeydown)
  window.removeEventListener('scroll', onViewportChange, true)
  window.removeEventListener('resize', onViewportChange)
})

/** 确认框被关闭（取消或完成）后丢弃待确认变更，避免下次误用。 */
watch(roleConfirmOpen, (open) => {
  if (!open) rolePending.value = null
})

/**
 * 页头刷新：列表与全量汇总一起重试。
 *
 * 两个请求互不依赖，并行发出；任一失败都在各自区域给出提示，
 * 不会因为汇总失败就阻断当前筛选下的账号列表。
 */
async function refreshAll(): Promise<void> {
  await Promise.all([reload(), loadSummary()])
}

/**
 * 读取账号目录汇总。
 *
 * 后端一次聚合返回计数与趋势；刷新期间保持旧数据可见，避免概览卡闪成空值。
 * 失败时清空旧数据并记录错误，防止把过期总数当成当前结果。
 */
async function loadSummary(): Promise<void> {
  if (summaryLoading.value) return
  summaryLoading.value = true
  summaryError.value = ''
  try {
    summary.value = await fetchAccountDirectorySummary()
  } catch (error) {
    summary.value = null
    summaryError.value = describeApiError(error, '账号概览汇总失败，请刷新重试。')
  } finally {
    summaryLoading.value = false
  }
}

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
    await Promise.all([reload(), loadSummary()])
  } catch (error) {
    roleConfirmError.value = describeApiError(error, '角色修改失败，请稍后重试。')
  } finally {
    roleBusy.value = false
    rowBusy.value = false
  }
}

/** 记录目标账号并打开封禁量刑对话框或解封确认。 */
function askBanOrUnban(account: AdminUserSummary): void {
  if (isSelf(account)) {
    notify('不能封禁本人账号。', 'info')
    return
  }
  if (account.status !== 1) {
    // 解封：不带时间，走通用确认框。
    unbanTarget.value = account
    statusError.value = ''
    unbanConfirmOpen.value = true
    return
  }
  // 封禁：先选量刑再二次确认；默认 7 天。
  banTarget.value = account
  banDraft.preset = '7d'
  banDraft.customValue = ''
  banError.value = ''
  banDialog.value?.showModal()
}

/** 原生 Escape 统一走关闭逻辑。 */
function onBanCancel(event: Event): void {
  event.preventDefault()
  closeBanDialog()
}

/** 关闭封禁量刑对话框；提交期间禁止关闭。 */
function closeBanDialog(): void {
  if (banBusy.value) return
  banDialog.value?.close()
}

/**
 * 量刑选择完成，校验后转入二次确认。
 *
 * 自定义时间缺失或不在未来时在前端直接拦截（最终仍以服务器时间校验为准）。
 */
function confirmBanPreset(): void {
  const account = banTarget.value
  if (!account || banBusy.value) return
  if (banDraft.preset === 'custom') {
    const iso = banDeadlineIso()
    if (!iso) {
      banError.value = '请选择封禁截止时间。'
      return
    }
    if (new Date(iso).getTime() <= Date.now()) {
      banError.value = '封禁截止时间必须晚于当前时间。'
      return
    }
  }
  banDialog.value?.close()
  statusError.value = ''
  banConfirmOpen.value = true
}

/** 二次确认后提交封禁；封禁最后一个启用的系统管理员会被后端拒绝。 */
async function submitBan(): Promise<void> {
  const account = banTarget.value
  if (!account || statusBusy.value) return
  statusBusy.value = true
  banBusy.value = true
  rowBusy.value = true
  statusError.value = ''
  try {
    await updateUserStatus(account.userUuid, 0, banDeadlineIso())
    banConfirmOpen.value = false
    notify(
      banDraft.preset === 'forever'
        ? `已永久封禁 ${account.username}，旧令牌已失效；解封需管理员人工操作。`
        : `已封禁 ${account.username}，旧令牌已失效；到期后下次登录自动解封。`,
    )
    banTarget.value = null
    await Promise.all([reload(), loadSummary()])
  } catch (error) {
    statusError.value = describeApiError(error, '封禁失败，请稍后重试。')
  } finally {
    statusBusy.value = false
    banBusy.value = false
    rowBusy.value = false
  }
}

/** 二次确认后提交解封；解封不带截止时间，立即恢复登录能力。 */
async function submitUnban(): Promise<void> {
  const account = unbanTarget.value
  if (!account || statusBusy.value) return
  statusBusy.value = true
  rowBusy.value = true
  statusError.value = ''
  try {
    await updateUserStatus(account.userUuid, 1)
    unbanConfirmOpen.value = false
    notify(`已解封 ${account.username}，该账号可立即重新登录。`)
    unbanTarget.value = null
    await Promise.all([reload(), loadSummary()])
  } catch (error) {
    statusError.value = describeApiError(error, '解封失败，请稍后重试。')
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

/**
 * 打开活动会话列表。
 *
 * 本人账号不在本页做会话治理（菜单触发器已禁用），这里再次防御；
 * 会话列表随刷新不断变化，不写审计，也不触发账号目录重载。
 */
function askSessions(account: AdminUserSummary): void {
  if (isSelf(account)) {
    notify('不能对本人账号执行处置操作，请使用页面右上角的退出。', 'info')
    return
  }
  sessionTarget.value = account
  sessions.value = []
  sessionError.value = ''
  deviceRevokeError.value = ''
  confirmingSessionId.value = null
  void nextTick(() => sessionDialog.value?.showModal())
  void reloadSessions()
}

/** 关闭会话列表；读取或单设备下线进行中不允许关闭，避免状态丢失。 */
function closeSessionDialog(): void {
  if (sessionLoading.value || deviceRevokeBusy.value || confirmingSessionId.value) return
  confirmingSessionId.value = null
  deviceRevokeError.value = ''
  sessionDialog.value?.close()
}

/** 原生 Escape 统一走关闭逻辑；行内确认未收起时先收起确认，不直接关弹窗。 */
function onSessionCancel(event: Event): void {
  event.preventDefault()
  if (confirmingSessionId.value) {
    cancelDeviceRevoke()
    return
  }
  closeSessionDialog()
}

/** 重新拉取目标账号的活动会话；失败时清空旧数据，避免把过期会话当成仍在线。 */
async function reloadSessions(): Promise<void> {
  const account = sessionTarget.value
  if (!account || sessionLoading.value) return
  sessionLoading.value = true
  sessionError.value = ''
  try {
    sessions.value = await listUserSessions(account.userUuid)
  } catch (error) {
    sessions.value = []
    sessionError.value = describeApiError(error, '活动会话加载失败，请稍后重试。')
  } finally {
    sessionLoading.value = false
  }
}

/** 只展示会话标识前缀；完整 sessionId 不进界面，避免被误当成可兑换的令牌。 */
function shortSessionId(sessionId: string): string {
  return sessionId ? sessionId.slice(0, 8) : '—'
}

/** 展开当前行的二次确认；再次点击同一行则收起。 */
function askDeviceRevoke(session: UserSession): void {
  confirmingSessionId.value = confirmingSessionId.value === session.sessionId ? null : session.sessionId
  deviceRevokeError.value = ''
}

/** 收起行内确认，不关闭会话列表。 */
function cancelDeviceRevoke(): void {
  confirmingSessionId.value = null
  deviceRevokeError.value = ''
}

/**
 * 执行单设备下线。
 *
 * 返回 false 表示该会话已被刷新淘汰或过期：这不是失败，但仍需刷新列表，
 * 让管理员看到服务端当前事实。成功后同样只刷新会话列表，不碰账号目录。
 */
async function submitDeviceRevoke(session: UserSession): Promise<void> {
  const account = sessionTarget.value
  if (!account || deviceRevokeBusy.value) return
  deviceRevokeBusy.value = true
  rowBusy.value = true
  deviceRevokeError.value = ''
  try {
    const removed = await revokeUserSession(account.userUuid, session.sessionId)
    confirmingSessionId.value = null
    notify(
      removed
        ? `已下线「${account.username}」的 ${session.deviceLabel}，其它设备不受影响。`
        : '该会话已被刷新淘汰或已过期，活动会话列表已重新加载。',
    )
    await reloadSessions()
  } catch (error) {
    deviceRevokeError.value = describeApiError(error, '下线此设备失败，请稍后重试。')
  } finally {
    deviceRevokeBusy.value = false
    rowBusy.value = false
  }
}

/** 记录目标账号并打开头像封禁确认。 */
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
 * 执行头像封禁。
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
    notify(`已封禁 ${account.username} 的头像，该图片内容已加入黑名单。`)
  } catch (error) {
    avatarResetError.value = describeApiError(error, '头像封禁失败，请稍后重试。')
  } finally {
    avatarResetBusy.value = false
    rowBusy.value = false
  }
}

/** 记录目标账号并打开昵称封禁对话框。 */
function askNicknameReset(account: AdminUserSummary): void {
  if (isSelf(account)) {
    notify('处置动作不针对本人，请走个人资料自助修改。', 'info')
    return
  }
  nicknameTarget.value = account
  nicknameDraft.value = ''
  nicknameError.value = ''
  void nextTick(() => nicknameDialog.value?.showModal())
}

/** 关闭昵称封禁对话框；提交期间禁止关闭。 */
function closeNicknameDialog(): void {
  if (nicknameBusy.value) return
  nicknameDialog.value?.close()
}

/** 原生 Escape 统一走关闭逻辑。 */
function onNicknameCancel(event: Event): void {
  event.preventDefault()
  closeNicknameDialog()
}

/**
 * 与后端 NicknameRules.clean 对齐的前端清洗：删除空白、全角空格与零宽字符。
 *
 * 只用于长度预校验，避免把「代 刷」按 4 字算进 2-64 区间；
 * 最终以服务端清洗结果为准，前端不自行改写提交内容。
 */
function cleanNicknameInput(value: string): string {
  return value.replace(/[\s\u3000\u200B-\u200D\uFEFF]/gu, '')
}

/**
 * 执行昵称封禁。
 *
 * 成功后必须重新拉取列表与概览：昵称和账号状态（自动封禁）都可能变化。
 * 指定名留空时交给服务端生成处置名；前端只做 2-64 字的长度预校验，
 * 是否与当前相同、是否被占用都由服务端判定并回显在对话框内。
 */
async function submitNicknameReset(): Promise<void> {
  const account = nicknameTarget.value
  if (!account || nicknameBusy.value) return

  const rawReplacement = nicknameDraft.value.trim()
  const replacement = cleanNicknameInput(rawReplacement)
  if (rawReplacement.length > 0) {
    const length = Array.from(replacement).length
    if (length === 0) {
      nicknameError.value = '昵称不能只包含空格。'
      return
    }
    if (length < 2 || length > 64) {
      nicknameError.value = '昵称长度为 2 至 64 个字符。'
      return
    }
  }

  nicknameBusy.value = true
  rowBusy.value = true
  nicknameError.value = ''
  try {
    const result = await resetUserNickname(account.userUuid, replacement || undefined)
    nicknameDialog.value?.close()
    nicknameTarget.value = null
    nicknameDraft.value = ''

    const parts = [`已封禁 ${account.username} 的原昵称，新昵称为「${result.nickname}」`]
    if (result.blacklisted) parts.push('原昵称已加入黑名单')
    if (result.violation === 'AUTO_BAN_7D') {
      parts.push('该账号 30 天内再次违规，已自动封禁 7 天')
    }
    notify(parts.join('；') + '。')
    await Promise.all([reload(), loadSummary()])
  } catch (error) {
    nicknameError.value = describeApiError(error, '封禁昵称失败，请稍后重试。')
  } finally {
    nicknameBusy.value = false
    rowBusy.value = false
  }
}

/** 复制完整昵称；处置名最长 81 字，表格展示会被截断。 */
async function copyNickname(username: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(username)
    notify('已复制完整昵称。')
  } catch {
    notify('复制失败，请手动选中昵称复制。', 'error')
  }
}

/**
 * 展开或收起某行的操作菜单。
 *
 * 位置按触发器矩形计算：下方放不下就向上弹，右侧越界就贴右边收。
 * 展开后把焦点移到第一个可用项，键盘用户不必再 Tab 一遍。
 */
function toggleMenu(account: AdminUserSummary, event: MouseEvent): void {
  if (menuOpenFor.value === account.userUuid) {
    closeMenu(true)
    return
  }
  const trigger = event.currentTarget as HTMLElement | null
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  const openUp = rect.bottom + MENU_GAP + MENU_HEIGHT > window.innerHeight - 8
  const top = openUp ? Math.max(8, rect.top - MENU_GAP - MENU_HEIGHT) : rect.bottom + MENU_GAP
  const left = Math.min(Math.max(8, rect.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - 8)
  menuStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    width: `${MENU_WIDTH}px`,
  }
  menuTrigger = trigger
  menuTarget.value = account
  menuOpenFor.value = account.userUuid
  void nextTick(() => {
    menuEl.value
      ?.querySelector<HTMLButtonElement>('button:not(:disabled)')
      ?.focus({ preventScroll: true })
  })
}

/** 收起菜单；restoreFocus 只用于键盘关闭，鼠标点击后不抢焦点。 */
function closeMenu(restoreFocus = false): void {
  if (!menuOpenFor.value) return
  menuOpenFor.value = null
  menuTarget.value = null
  if (restoreFocus) menuTrigger?.focus()
  menuTrigger = null
}

/** 菜单项统一出口：先收菜单再开对话框，避免 z-index 与焦点互相干扰。 */
function runMenuAction(
  action: 'role' | 'sessions' | 'revoke' | 'avatar' | 'nickname' | 'ban',
): void {
  const account = menuTarget.value
  closeMenu()
  if (!account) return
  if (action === 'role') {
    void openRoleDialog(account)
  } else if (action === 'sessions') {
    askSessions(account)
  } else if (action === 'revoke') {
    askRevoke(account)
  } else if (action === 'avatar') {
    askAvatarReset(account)
  } else if (action === 'nickname') {
    askNicknameReset(account)
  } else {
    askBanOrUnban(account)
  }
}

/** 点击菜单与触发器之外的任何位置都收起。 */
function onDocumentPointerDown(event: PointerEvent): void {
  if (!menuOpenFor.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('.account-menu, .account-menu__trigger')) return
  closeMenu()
}

/** Esc 收起菜单并归还焦点，与原生 dialog 的取消键保持一致。 */
function onDocumentKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  closeMenu(true)
}

/** 滚动或缩放后 fixed 坐标不再对应触发器，直接收起。 */
function onViewportChange(): void {
  closeMenu()
}

/** 判断是否为当前登录账号本人；本人角色不允许修改。 */
function isSelf(account: AdminUserSummary): boolean {
  return Boolean(account.userUuid) && account.userUuid === auth.profile?.userUuid
}

/** 角色中文名；未知角色原样展示，便于发现后端新增枚举。 */
function roleLabel(roleCode: string): string {
  return roleOptions.find((role) => role.value === roleCode)?.label ?? roleCode
}

/**
 * 账号头像占位字符：取用户名的第一个字符。
 *
 * 账号目录不返回头像地址，这里只用首字做视觉锚点，不展示任何真实照片，
 * 避免把用户上传内容带进管理列表；取不到时用「账」兜底。
 */
function initial(username: string): string {
  return username.trim().charAt(0).toUpperCase() || '账'
}

/**
 * 头像粉彩色号：按用户名稳定散列到 1–5。
 *
 * 同一账号每次进入页面都得到同一色号，名单扫读时不会因刷新而整列变色；
 * 色号只承担身份区分，不表达角色或状态语义。
 */
function avatarTone(username: string): number {
  let hash = 0
  for (const char of username) hash = (hash + char.codePointAt(0)!) % 5
  return hash + 1
}

/** 角色胶囊色号：系统管理员用主色，其余角色按管理层级分配粉彩。 */
function roleTone(roleCode: string): string {
  switch (roleCode) {
    case 'SYSTEM_ADMIN':
      return 'admin'
    case 'GENERAL_MANAGER':
      return 'general'
    case 'RESTAURANT_MANAGER':
      return 'restaurant'
    case 'STALL_MANAGER':
      return 'stall'
    default:
      return 'customer'
  }
}

/** 概览数字加千分位，账号量级变大后仍能一眼读出位数。 */
function formatCount(value: number): string {
  return value.toLocaleString('zh-CN')
}

/** 表格中的时间展示到分钟。 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
</script>

<style scoped>
/*
 * 账号治理布局：概览卡 → 检索卡 → 列表卡。
 * 三块之间用 16px 间距形成稳定的阅读节奏，概览与筛选各自独立，
 * 不让筛选控件挤进概览卡，也不让列表首行直接贴着检索框。
 */
.account-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

/* 概览卡与列表共用磨砂白纸，图标只做色相区分，不额外加深边框。 */
.account-stat {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 14px;
  padding: 18px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-panel);
  background: linear-gradient(170deg, rgb(255 255 255 / 96%), var(--ops-glass));
  box-shadow: var(--ops-shadow-panel);
  backdrop-filter: blur(18px) saturate(135%);
  -webkit-backdrop-filter: blur(18px) saturate(135%);
  transition:
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.account-stat:hover {
  transform: translateY(-1px);
  box-shadow: var(--ops-shadow-hover);
}

.account-stat__icon {
  display: grid;
  width: 46px;
  height: 46px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 14px;
}

.account-stat__icon svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.account-stat--honey .account-stat__icon {
  color: var(--ops-avatar-1-ink);
  background: var(--ops-avatar-1);
}

.account-stat--success .account-stat__icon {
  color: var(--ops-avatar-2-ink);
  background: var(--ops-avatar-2);
}

.account-stat--danger .account-stat__icon {
  color: var(--ops-avatar-4-ink);
  background: var(--ops-avatar-4);
}

.account-stat__copy {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.account-stat__label {
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.4;
}

.account-stat__value {
  color: var(--ops-ink);
  font-size: 26px;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.account-stat__hint {
  overflow: hidden;
  color: var(--ops-muted);
  font-size: 11px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-stats__error {
  margin: -6px 0 16px;
  color: var(--ops-danger);
  font-size: 12px;
  line-height: 1.5;
}

/* 检索卡：搜索框吃掉剩余宽度，两个筛选与按钮保持自身尺寸。 */
.account-filters {
  margin-bottom: 16px;
  padding: 14px 16px;
}

.account-filters__form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.account-filters__search {
  max-width: none;
}

.account-filters__select {
  width: auto;
  min-width: 126px;
  flex: 0 0 auto;
  cursor: pointer;
}

.account-filters__submit {
  min-width: 84px;
  flex: 0 0 auto;
}

/*
 * 账号列：首字头像 + 两行文字。
 * 头像只做视觉锚点，让同一屏多行账号更容易扫读；不加载任何真实头像。
 */
.account-cell {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.account-cell__text {
  display: grid;
  min-width: 0;
  max-width: 240px;
  gap: 2px;
}

/* 处置名最长 81 字：单行省略，悬停看完整名，复制按钮取到原文。 */
.account-name-line {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.account-name {
  min-width: 0;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-name-copy {
  flex: 0 0 auto;
  padding: 2px 0;
  border: 0;
  color: var(--ops-muted);
  background: transparent;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
  opacity: 0.7;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    opacity var(--ops-dur-fast) var(--ops-ease);
}

.account-name-copy:hover {
  color: var(--ops-primary);
  opacity: 1;
}

.account-name-copy:focus-visible {
  outline: none;
  border-radius: 4px;
  opacity: 1;
  box-shadow: var(--ops-focus-ring-inset);
}

.account-avatar {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  font-size: 12.5px;
  font-weight: 600;
}

/* 五档粉彩只区分账号，不承载角色或状态含义。 */
.account-avatar--tone-1 {
  color: var(--ops-avatar-1-ink);
  background: var(--ops-avatar-1);
}

.account-avatar--tone-2 {
  color: var(--ops-avatar-2-ink);
  background: var(--ops-avatar-2);
}

.account-avatar--tone-3 {
  color: var(--ops-avatar-3-ink);
  background: var(--ops-avatar-3);
}

.account-avatar--tone-4 {
  color: var(--ops-avatar-4-ink);
  background: var(--ops-avatar-4);
}

.account-avatar--tone-5 {
  color: var(--ops-avatar-5-ink);
  background: var(--ops-avatar-5);
}

/* 角色胶囊与头像共用粉彩令牌，同一角色在整张表里保持同一色。 */
.account-role {
  display: inline-flex;
  min-height: 22px;
  align-items: center;
  padding: 0 9px;
  border: 1px solid transparent;
  border-radius: var(--ops-radius-pill);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
}

.account-role--admin {
  border-color: color-mix(in srgb, var(--ops-avatar-1-ink) 18%, transparent);
  color: var(--ops-avatar-1-ink);
  background: var(--ops-avatar-1);
}

.account-role--general {
  border-color: color-mix(in srgb, var(--ops-avatar-5-ink) 18%, transparent);
  color: var(--ops-avatar-5-ink);
  background: var(--ops-avatar-5);
}

.account-role--restaurant {
  border-color: color-mix(in srgb, var(--ops-avatar-3-ink) 18%, transparent);
  color: var(--ops-avatar-3-ink);
  background: var(--ops-avatar-3);
}

.account-role--stall {
  border-color: color-mix(in srgb, var(--ops-avatar-2-ink) 18%, transparent);
  color: var(--ops-avatar-2-ink);
  background: var(--ops-avatar-2);
}

.account-role--customer {
  border-color: var(--ops-border);
  color: var(--ops-muted);
  background: var(--ops-surface-sunken);
}

.account-email {
  font-size: 12.5px;
  font-weight: 500;
}

.account-more {
  display: flex;
  justify-content: center;
  padding: 16px 0 4px;
}

/* 会话治理弹窗：列表可滚动，避免设备多时把整页顶出视口。 */
.account-session-dialog {
  width: min(720px, calc(100vw - 24px));
  max-height: min(80vh, 720px);
  padding: 24px;
  overflow: auto;
}

.account-session-list {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.account-session-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface-sunken);
}

.account-session-item__main {
  display: grid;
  min-width: 0;
  gap: 4px;
}

.account-session-item__device {
  color: var(--ops-ink);
  font-size: 14px;
}

.account-session-item__meta {
  overflow-wrap: anywhere;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.5;
}

/* 行内二次确认：不新开 modal，点击/焦点都留在当前弹窗里。 */
.account-session-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
}

.account-session-actions__hint {
  color: var(--ops-danger);
  font-size: 12px;
  white-space: nowrap;
}

.account-session-hint {
  margin: 14px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
}

.account-role-dialog {
  width: min(480px, calc(100vw - 24px));
  padding: 24px;
}

/* 封禁时长快捷档：横向排列的可选胶囊，选中态用主色描边强调。 */
.ban-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ban-preset {
  border: 1px solid var(--ops-border);
  background: transparent;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 13px;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.ban-preset:hover {
  border-color: var(--ops-primary);
}

.ban-preset--active {
  border-color: var(--ops-primary);
  background: color-mix(in srgb, var(--ops-primary) 10%, transparent);
  color: var(--ops-primary);
  font-weight: 600;
}

.ban-preset:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

@media (max-width: 900px) {
  .account-stats {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .account-filters__search {
    flex-basis: 100%;
  }

  .account-filters__select {
    flex: 1 1 120px;
  }

  .account-filters__submit {
    flex: 1 0 100%;
  }
}

/* 操作列入口：只放一个省略号图标，避免按钮文字把操作列撑宽。 */
.account-menu__trigger {
  width: 34px;
  min-width: 34px;
  height: 34px;
  padding: 0;
}

.account-menu__dots {
  width: 18px;
  height: 18px;
  fill: currentcolor;
}

/*
 * 760px 以下全局把操作列改为左对齐（原先有多个按钮时避免贴边）；
 * 这里只剩一个入口，保持右对齐才与表头一致。右侧留 6px 是因为按钮自带
 * 10px 内边距：列右 - 6 - 10 正好与表头文字距边 16px 对齐。
 */
.account-actions {
  justify-content: flex-end;
  padding-right: 6px;
}

/*
 * 行操作菜单：fixed 定位在触发器附近，玻璃底 + 浮层阴影。
 * 坐标由触发器矩形算出（见 toggleMenu），滚动或缩放时主动收起。
 */
.account-menu {
  position: fixed;
  z-index: 70;
  padding: 5px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass-strong);
  box-shadow: var(--ops-shadow-float);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  animation: account-menu-in var(--ops-dur-fast) var(--ops-ease);
}

.account-menu__item {
  display: flex;
  width: 100%;
  min-height: 36px;
  align-items: center;
  padding: 0 11px;
  border: 0;
  border-radius: 8px;
  color: var(--ops-ink);
  background: transparent;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease);
}

.account-menu__item:not(:disabled):hover {
  color: var(--ops-primary);
  background: var(--ops-honey-soft);
}

.account-menu__item:focus-visible {
  outline: none;
  box-shadow: var(--ops-focus-ring-inset);
}

.account-menu__item--danger {
  color: var(--ops-danger);
}

.account-menu__item--danger:not(:disabled):hover {
  color: var(--ops-danger);
  background: var(--ops-danger-soft);
}

.account-menu__divider {
  height: 1px;
  margin: 4px 6px;
  background: var(--ops-border-soft);
}

@keyframes account-menu-in {
  from {
    opacity: 0;
    transform: translateY(-2px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* 减少动态：概览卡悬停不再上浮，只保留阴影变化。 */
@media (prefers-reduced-motion: reduce) {
  .account-stat:hover {
    transform: none;
  }
}

/* 减少动态：下拉只保留透明度切换，不再从上方位移。 */
@media (prefers-reduced-motion: reduce) {
  .account-menu {
    animation: none;
  }
}
</style>
