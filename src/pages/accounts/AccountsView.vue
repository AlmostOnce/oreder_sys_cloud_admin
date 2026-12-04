<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">账号治理</h1>
      </div>
      <div class="account-heading-actions">
        <BaseButton variant="neutral" @click="openCreateDialog">开通账号</BaseButton>
        <BaseButton variant="neutral" @click="openExportDialog">导出</BaseButton>
        <BaseButton variant="neutral" @click="importOpen = true">批量导入</BaseButton>
        <BaseButton
          variant="neutral"
          :loading="loading || summaryLoading"
          :disabled="loading || summaryLoading"
          @click="refreshAll"
        >
          刷新
        </BaseButton>
      </div>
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
        <!--
          角色与状态筛选改用 Element Plus 下拉（视觉皮肤在 element-plus.css）。
          角色用 all 作为「全部」哨兵：组件把空串视为未选择并显示占位符，
          直接绑空串会让已选中的「全部角色」看起来像没选。提交前由
          roleFilterModel 还原为空串，查询参数保持不变。
        -->
        <el-select
          v-model="roleFilterModel"
          class="account-filters__select"
          aria-label="按角色筛选"
        >
          <el-option label="全部角色" value="all" />
          <el-option
            v-for="role in roleOptions"
            :key="role.value"
            :label="role.label"
            :value="role.value"
          />
        </el-select>
        <el-select
          v-model="filters.status"
          class="account-filters__select"
          aria-label="按状态筛选"
        >
          <el-option label="全部状态" value="all" />
          <el-option label="启用" value="1" />
          <el-option label="封禁中" value="0" />
        </el-select>
        <BaseButton
          class="account-filters__submit"
          type="submit"
          :disabled="loading || loadingMore"
        >
          检索
        </BaseButton>
      </form>
      <!--
        从举报受理等页面「去处置」跳进来时只查一个账号，必须给出可见的提示和退出方式，
        否则管理员会误以为账号目录只剩一条记录。清除定位会同时去掉 URL 参数。
      -->
      <div v-if="locatedUuid" class="account-located" role="status">
        <span>已按其它页面带入的账号标识定位，列表只显示该账号。</span>
        <BaseButton variant="quiet" @click="clearLocated">清除定位</BaseButton>
      </div>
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
        <!-- 勾选结果条：只统计当前已加载的勾选项，清空只作用于勾选，不影响筛选。 -->
        <div v-if="selectedCount > 0" class="account-selection" role="status">
          <span>已选 {{ selectedCount }} 个账号</span>
          <BaseButton variant="quiet" @click="clearSelection">清空选择</BaseButton>
        </div>

        <div class="ops-table-scroll" tabindex="0" aria-label="账号列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col" class="account-select-cell">
                  <input
                    ref="selectAllBox"
                    type="checkbox"
                    aria-label="选择当前已加载的全部账号"
                    :checked="allLoadedSelected"
                    :disabled="accounts.length === 0"
                    @change="toggleSelectAll"
                  />
                </th>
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
                <td class="account-select-cell">
                  <input
                    type="checkbox"
                    :aria-label="`选择 ${account.username}`"
                    :checked="selectedUuids.has(account.userUuid)"
                    @change="toggleSelection(account.userUuid)"
                  />
                </td>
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
                  <!-- 冷静期优先于封禁展示：注销中才是当前真正影响账号的状态。 -->
                  <template v-if="account.deletionEffectiveAt">
                    <span class="ops-status ops-status--open">
                      <i aria-hidden="true"></i>注销中
                    </span>
                    <span class="ops-table__secondary">
                      {{ deletionDeadlineText(account) }}
                    </span>
                  </template>
                  <template v-else>
                    <span
                      class="ops-status"
                      :class="account.status === 1 ? 'ops-status--active' : 'ops-status--danger'"
                    >
                      <i aria-hidden="true"></i>{{ statusLabel(account) }}
                    </span>
                    <span v-if="account.status === 0" class="ops-table__secondary">
                      {{ banDeadlineText(account) }}
                    </span>
                  </template>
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

    <!--
      导出选择框：先确定导出内容，再按是否勾选决定范围。
      账号信息在未勾选时沿用当前筛选的整份结果；流水必须逐个勾选账号，
      避免一次操作把全平台资金明细带出系统。
    -->
    <dialog ref="exportDialog" class="ops-dialog account-export-dialog" @cancel="onExportCancel">
      <form class="ops-dialog__form" @submit.prevent="submitExport">
        <div class="ops-dialog__header">
          <h2>导出数据</h2>
        </div>

        <p v-if="exportError" class="ops-alert ops-alert--error" role="alert">{{ exportError }}</p>

        <div class="account-export-options" role="radiogroup" aria-labelledby="account-export-legend">
          <span id="account-export-legend" class="account-export-options__legend">导出内容</span>
          <label class="account-export-option">
            <input v-model="exportKind" type="radio" value="PROFILE" :disabled="exporting" />
            <span class="account-export-option__body">
              <strong>账号信息</strong>
              <span class="account-export-option__hint">
                {{ selectedCount > 0 ? `已选 ${selectedCount} 个账号` : '未选择账号时导出当前筛选的全部账号' }}
              </span>
            </span>
          </label>
          <label class="account-export-option">
            <input v-model="exportKind" type="radio" value="LEDGER" :disabled="exporting" />
            <span class="account-export-option__body">
              <strong>余额流水</strong>
              <span class="account-export-option__hint">{{ ledgerSelectionHint }}</span>
            </span>
          </label>
        </div>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="exporting" @click="closeExportDialog"
            >取消</BaseButton
          >
          <BaseButton
            type="submit"
            :loading="exporting"
            :disabled="
              exporting ||
              (exportKind === 'LEDGER' &&
                (selectedCount === 0 || selectedCount > LEDGER_EXPORT_ACCOUNT_LIMIT))
            "
          >
            导出
          </BaseButton>
        </div>
      </form>
    </dialog>

    <dialog
      id="account-role-dialog"
      ref="roleDialog"
      class="ops-dialog account-role-dialog ops-dialog--float-host"
      @cancel="onRoleCancel"
    >
      <form
        v-if="dialogsReady"
        class="ops-dialog__form"
        novalidate
        @submit.prevent="submitRole"
      >
        <div class="ops-dialog__header">
          <h2>{{ roleTarget ? `为 ${roleTarget.username} 分配角色` : '分配角色' }}</h2>
          <p>保存后该账号需要重新登录。</p>
        </div>

        <p v-if="roleError" class="ops-alert ops-alert--error" role="alert">{{ roleError }}</p>

        <FormField id="account-role" label="目标角色" required>
          <!--
            append-to 指向对话框本身：原生 dialog 以 showModal 打开时位于浏览器顶层，
            默认挂到 body 的下拉浮层会被对话框遮住。
          -->
          <el-select
            id="account-role"
            v-model="roleDraftModel"
            class="account-dialog-select"
            append-to="#account-role-dialog"
            aria-label="目标角色"
            :disabled="roleBusy"
          >
            <el-option
              v-for="role in roleOptions"
              :key="role.value"
              :label="`${role.label}（${role.value}）`"
              :value="role.value"
            />
          </el-select>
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
    <dialog
      id="account-ban-dialog"
      ref="banDialog"
      class="ops-dialog account-role-dialog ops-dialog--float-host"
      @cancel="onBanCancel"
    >
      <form
        v-if="dialogsReady"
        class="ops-dialog__form"
        novalidate
        @submit.prevent="confirmBanPreset"
      >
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
          <!--
            日期时间改用组件库面板。value-format 固定为 YYYY-MM-DDTHH:mm
            字符串，提交侧补秒的既有逻辑不变。
          -->
          <el-date-picker
            id="account-ban-custom"
            v-model="banDraft.customValue"
            append-to="#account-ban-dialog"
            type="datetime"
            class="account-ban-date"
            value-format="YYYY-MM-DDTHH:mm"
            format="YYYY-MM-DD HH:mm"
            placeholder="选择截止时间"
            aria-label="截止时间"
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

    <!-- 注销与撤销都会改变账号可用状态，各用独立确认框，错误提示不会互相覆盖。 -->
    <ConfirmDialog
      v-model:open="deletionConfirmOpen"
      title="确认注销账号"
      :description="deletionDescription"
      confirm-label="确认注销"
      :danger="true"
      :loading="deletionBusy"
      :error="deletionError"
      @confirm="submitDeletion"
    />

    <ConfirmDialog
      v-model:open="deletionCancelConfirmOpen"
      title="确认撤销注销"
      :description="deletionCancelDescription"
      confirm-label="确认撤销"
      :loading="deletionCancelBusy"
      :error="deletionCancelError"
      @confirm="submitDeletionCancel"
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
      封禁昵称：新昵称固定由服务端生成「违规昵称#16位标记」，不保留原昵称，管理员不能指定。
      后端动作名仍是 nickname/reset，页面用「封禁」表达处置语义；
      确认前写明四项后果（原名入黑名单、所有端重新登录、历史不回溯、30 天内再犯自动封 7 天），
      成功后不立刻关框，在框内回显新昵称、黑名单收录与处罚结果，便于核对和复制。
    -->
    <dialog ref="nicknameDialog" class="ops-dialog account-role-dialog" @cancel="onNicknameCancel">
      <div class="ops-dialog__form">
        <div class="ops-dialog__header">
          <h2>
            {{ nicknameTarget ? `封禁 ${nicknameTarget.username} 的昵称` : '封禁昵称' }}
          </h2>
          <p v-if="nicknameResult">处置已生效。</p>
          <p v-else>{{ nicknameDescription }}</p>
        </div>

        <p v-if="nicknameError" class="ops-alert ops-alert--error" role="alert">
          {{ nicknameError }}
        </p>

        <template v-if="nicknameResult">
          <div class="account-nickname-result">
            <p class="account-nickname-result__label">新昵称</p>
            <p class="account-nickname-result__value">{{ nicknameResult.nickname }}</p>
            <p class="account-nickname-result__meta">{{ nicknameBlacklistText }}</p>
            <p class="account-nickname-result__meta">{{ nicknameViolationText }}</p>
            <p class="account-nickname-result__meta">该账号所有端已下线，需重新登录。</p>
          </div>
          <div class="ops-dialog__actions">
            <BaseButton variant="neutral" @click="copyNickname(nicknameResult.nickname)">
              复制新昵称
            </BaseButton>
            <BaseButton @click="closeNicknameDialog">完成</BaseButton>
          </div>
        </template>

        <template v-else>
          <dl class="account-nickname-facts">
            <div>
              <dt>当前昵称</dt>
              <dd>{{ nicknameTarget?.username }}</dd>
            </div>
            <div>
              <dt>改为</dt>
              <dd>违规昵称#16位标记（系统生成）</dd>
            </div>
          </dl>
          <div class="ops-dialog__actions">
            <BaseButton variant="neutral" :disabled="nicknameBusy" @click="closeNicknameDialog"
              >取消</BaseButton
            >
            <BaseButton
              variant="danger"
              :loading="nicknameBusy"
              :disabled="nicknameBusy"
              @click="submitNicknameReset"
            >
              确认封禁
            </BaseButton>
          </div>
        </template>
      </div>
    </dialog>

    <!--
      余额查询：只读，不留审计。展示当前余额、支付密码设置状态与该账号的完整
      余额流水（充值、消费、退款、注销清零），流水按游标继续加载。
      查询范围限于当前打开的这一行账号，不提供全平台流水检索。
    -->
    <dialog
      ref="balanceDialog"
      class="ops-dialog account-role-dialog account-balance-dialog"
      @cancel="onBalanceCancel"
    >
      <div class="ops-dialog__form">
        <div class="ops-dialog__header">
          <h2>{{ balanceTarget ? `${balanceTarget.username} 的余额` : '余额查询' }}</h2>
        </div>

        <p v-if="balanceError" class="ops-alert ops-alert--error" role="alert">{{ balanceError }}</p>

        <p v-if="balanceBusy" class="account-balance__hint" role="status">正在读取…</p>
        <div v-else-if="balanceValue" class="account-balance">
          <p class="account-balance__amount">
            <span class="account-balance__symbol">¥</span>{{ formatBalance(balanceValue.balance) }}
          </p>
          <p class="account-balance__meta">
            支付密码{{ balanceValue.payPasswordSet ? '已设置' : '未设置' }}
          </p>
        </div>

        <section class="account-ledger">
          <h3 class="account-ledger__title">余额流水</h3>

          <p v-if="recordsError" class="ops-alert ops-alert--error" role="alert">
            {{ recordsError }}
          </p>
          <p
            v-if="recordsBusy && !balanceBusy && !balanceRecords.length"
            class="account-balance__hint"
            role="status"
          >
            正在读取…
          </p>
          <p
            v-else-if="!balanceBusy && !balanceRecords.length && !recordsError"
            class="account-ledger__empty"
          >
            暂无流水
          </p>
          <ul v-else-if="balanceRecords.length" class="account-ledger__list">
            <li
              v-for="record in balanceRecords"
              :key="record.recordId"
              class="account-ledger__row"
            >
              <div class="account-ledger__main">
                <span class="account-ledger__type">{{ balanceTypeLabel(record.changeType) }}</span>
                <span
                  class="account-ledger__amount"
                  :class="
                    BALANCE_IN_TYPES.has(record.changeType)
                      ? 'account-ledger__amount--in'
                      : 'account-ledger__amount--out'
                  "
                >
                  {{ formatRecordAmount(record) }}
                </span>
              </div>
              <div class="account-ledger__meta">
                <span>{{ formatRecordTime(record.createdAt) }}</span>
                <span>余额 ¥{{ formatBalance(record.balanceAfter) }}</span>
              </div>
              <p v-if="record.remark" class="account-ledger__remark">{{ record.remark }}</p>
              <p class="account-ledger__remark">
                单号 {{ record.bizRef
                }}<template v-if="record.originalBizRef">
                  · 原支付 {{ record.originalBizRef }}</template
                >
              </p>
            </li>
          </ul>

          <div v-if="balanceRecordsHasMore" class="account-ledger__more">
            <BaseButton
              variant="neutral"
              :loading="recordsBusy"
              :disabled="recordsBusy"
              @click="loadMoreBalanceRecords"
            >
              加载更多
            </BaseButton>
          </div>
        </section>

        <div class="ops-dialog__actions">
          <BaseButton
            v-if="balanceError || recordsError"
            variant="neutral"
            :disabled="balanceBusy || recordsBusy"
            @click="reloadBalance"
          >
            重试
          </BaseButton>
          <BaseButton
            variant="neutral"
            :disabled="balanceBusy || recordsBusy"
            @click="closeBalanceDialog"
          >
            关闭
          </BaseButton>
        </div>
      </div>
    </dialog>

    <!--
      批量导入：只更新已有账号的角色与状态，不创建账号；预览通过后才允许执行。
    -->
    <AccountImportDialog v-model:open="importOpen" @done="onImportDone" />

    <!--
      开通账号：管理员只填用户名、邮箱与角色，不设定密码。
      账号创建后启用但邮箱未验证，系统生成一次性开通链接（72 小时、仅可使用一次），
      链接直接返回给管理员复制转交，不发送邮件；生成失败不回滚账号，因此在结果态提供「重新生成链接」。
    -->
    <dialog
      id="account-create-dialog"
      ref="createDialog"
      class="ops-dialog account-role-dialog ops-dialog--float-host"
      @cancel="onCreateCancel"
    >
      <form
        v-if="dialogsReady && !createdAccount"
        class="ops-dialog__form"
        novalidate
        @submit.prevent="submitCreate"
      >
        <div class="ops-dialog__header">
          <h2>开通账号</h2>
          <p>账号创建后生成开通链接，复制转交后由被邀请人设置密码。</p>
        </div>

        <p v-if="createError" class="ops-alert ops-alert--error" role="alert">{{ createError }}</p>

        <FormField id="create-username" label="用户名" required>
          <input
            id="create-username"
            v-model="createDraft.username"
            class="ops-input"
            type="text"
            maxlength="64"
            autocomplete="off"
            :disabled="createBusy"
          />
        </FormField>

        <FormField id="create-email" label="邮箱" required>
          <input
            id="create-email"
            v-model="createDraft.email"
            class="ops-input"
            type="email"
            maxlength="254"
            autocomplete="off"
            :spellcheck="false"
            :disabled="createBusy"
          />
        </FormField>

        <FormField id="create-role" label="角色" required>
          <el-select
            id="create-role"
            v-model="createRoleModel"
            class="account-dialog-select"
            append-to="#account-create-dialog"
            placeholder="请选择角色"
            aria-label="角色"
            :disabled="createBusy"
          >
            <el-option
              v-for="role in assignableRoleOptions"
              :key="role.value"
              :label="`${role.label}（${role.value}）`"
              :value="role.value"
            />
          </el-select>
        </FormField>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="createBusy" @click="closeCreateDialog"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="createBusy" :disabled="createBusy"> 开通 </BaseButton>
        </div>
      </form>

      <div v-else-if="dialogsReady && createdAccount" class="ops-dialog__form">
        <div class="ops-dialog__header">
          <h2>账号已开通</h2>
          <p>{{ createdAccount.username }}（{{ createdAccount.userNo }}）的开通链接：</p>
        </div>

        <p v-if="createError" class="ops-alert ops-alert--error" role="alert">{{ createError }}</p>

        <template v-if="createdAccount.inviteLink">
          <p class="account-invite-link">{{ createdAccount.inviteLink }}</p>
          <p class="account-invite-hint">72 小时内有效，仅可使用一次。</p>
        </template>
        <p v-else class="ops-alert ops-alert--error" role="alert">链接生成失败，请重新生成。</p>

        <div class="ops-dialog__actions">
          <BaseButton
            v-if="createdAccount.inviteLink"
            variant="neutral"
            :disabled="createBusy"
            @click="copyInviteLink(createdAccount.inviteLink)"
          >
            复制链接
          </BaseButton>
          <BaseButton
            v-else
            variant="neutral"
            :loading="createBusy"
            :disabled="createBusy"
            @click="resendActivation"
          >
            重新生成链接
          </BaseButton>
          <BaseButton :disabled="createBusy" @click="closeCreateDialog">完成</BaseButton>
        </div>
      </div>
    </dialog>

    <!--
      开通链接：只为尚未激活的账号生成，用于找回或重新生成开通链接。
      生成后展示完整链接供复制，不发送邮件；重新生成会作废上一条链接。
    -->
    <dialog ref="inviteDialog" class="ops-dialog account-role-dialog" @cancel="onInviteCancel">
      <div class="ops-dialog__form">
        <div class="ops-dialog__header">
          <h2>开通链接</h2>
          <p v-if="inviteTarget">{{ inviteTarget.username }}（{{ inviteTarget.userNo }}）</p>
        </div>

        <p v-if="inviteError" class="ops-alert ops-alert--error" role="alert">{{ inviteError }}</p>

        <p v-if="inviteBusy" class="account-invite-hint">正在生成…</p>
        <template v-else-if="inviteLinkValue">
          <p class="account-invite-link">{{ inviteLinkValue }}</p>
          <p class="account-invite-hint">72 小时内有效，仅可使用一次；重新生成后旧链接作废。</p>
        </template>

        <div class="ops-dialog__actions">
          <BaseButton
            v-if="inviteLinkValue"
            variant="neutral"
            :disabled="inviteBusy"
            @click="copyInviteLink(inviteLinkValue)"
          >
            复制链接
          </BaseButton>
          <BaseButton
            v-else
            variant="neutral"
            :loading="inviteBusy"
            :disabled="inviteBusy"
            @click="inviteTarget && generateInviteLink(inviteTarget)"
          >
            重新生成
          </BaseButton>
          <BaseButton :disabled="inviteBusy" @click="closeInviteDialog">完成</BaseButton>
        </div>
      </div>
    </dialog>

    <!--
      行操作菜单：直接放在页面根容器里，不做 Teleport。
      .ops-page 本身没有 overflow 或 transform，fixed 定位不会被表格滚动容器裁剪；
      留在原地还能继承 .operations-theme 上的 --ops-* 设计令牌（挂到 body 会掉色）。
      用 Transition 包住，展开时以触发器一侧为原点缩放入场，收起时先淡出再移出文档。
    -->
    <Transition name="account-menu">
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
          @click="runMenuAction('balance')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="6" width="18" height="13" rx="2.5" />
            <path d="M3 10h18" />
            <path d="M16.5 14.5H18" />
          </svg>
          <span class="account-menu__label">余额查询</span>
        </button>
        <button
          type="button"
          role="menuitem"
          class="account-menu__item"
          @click="runMenuAction('role')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="8" r="4" />
            <path d="M3.5 20a6.5 6.5 0 0 1 10.2-5.4" />
            <path d="m15.5 18.6 1.4 1.4 2.6-2.8" />
          </svg>
          <span class="account-menu__label">分配角色</span>
        </button>
        <button
          type="button"
          role="menuitem"
          class="account-menu__item"
          @click="runMenuAction('sessions')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="2.5" y="4.5" width="13" height="9.5" rx="1.5" />
            <path d="M6.5 18h5" />
            <path d="M9 14v4" />
            <rect x="16.5" y="10.5" width="5" height="9" rx="1.2" />
          </svg>
          <span class="account-menu__label">会话管理</span>
        </button>
        <button
          type="button"
          role="menuitem"
          class="account-menu__item"
          @click="runMenuAction('revoke')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v7" />
            <path d="M7.2 6.4a7.5 7.5 0 1 0 9.6 0" />
          </svg>
          <span class="account-menu__label">强制下线</span>
        </button>
        <button
          type="button"
          role="menuitem"
          class="account-menu__item"
          @click="runMenuAction('avatar')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="8.5" cy="10" r="1.5" />
            <path d="m4.5 16.5 4-3.5 2.7 2.2 2.8-2.7 4.5 4" />
            <path d="M4 4l16 16" />
          </svg>
          <span class="account-menu__label">封禁头像</span>
        </button>
        <button
          type="button"
          role="menuitem"
          class="account-menu__item"
          @click="runMenuAction('nickname')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 4h7l9 9-7 7-9-9V4Z" />
            <circle cx="8" cy="8" r="1.3" />
          </svg>
          <span class="account-menu__label">封禁昵称</span>
        </button>
        <button
          v-if="menuTarget && !menuTarget.emailVerified && !menuTarget.deletionEffectiveAt"
          type="button"
          role="menuitem"
          class="account-menu__item"
          @click="runMenuAction('invite')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 14a4.2 4.2 0 0 0 6 0l2.5-2.5a4.2 4.2 0 1 0-6-6L11 7" />
            <path d="M14 10a4.2 4.2 0 0 0-6 0l-2.5 2.5a4.2 4.2 0 1 0 6 6L13 17" />
          </svg>
          <span class="account-menu__label">开通链接</span>
        </button>
        <div class="account-menu__divider" role="separator"></div>
        <!--
          冷静期内只保留「撤销注销」：封禁会让账号停在 status=0，到期扫描无法匿名化，
          注销将永远停在待生效；需要封禁时先撤销注销。
        -->
        <button
          v-if="menuTarget?.deletionEffectiveAt"
          type="button"
          role="menuitem"
          class="account-menu__item"
          @click="runMenuAction('cancel-deletion')"
        >
          <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 10h10a5 5 0 0 1 0 10H8" />
            <path d="m8 6-4 4 4 4" />
          </svg>
          <span class="account-menu__label">撤销注销</span>
        </button>
        <template v-else>
          <button
            type="button"
            role="menuitem"
            class="account-menu__item account-menu__item--danger"
            @click="runMenuAction('ban')"
          >
            <svg
              v-if="menuTarget?.status === 1"
              class="account-menu__icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="8.5" />
              <path d="m6 18 12-12" />
            </svg>
            <svg v-else class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" />
              <path d="m8 12.5 2.7 2.7L16.5 9" />
            </svg>
            <span class="account-menu__label">{{
              menuTarget?.status === 1 ? '封禁账号' : '解除封禁'
            }}</span>
          </button>
          <!-- 注销只对启用账号开放；封禁账号需先解封，保证到期处理能正常匿名化。 -->
          <button
            v-if="menuTarget && menuTarget.status === 1"
            type="button"
            role="menuitem"
            class="account-menu__item account-menu__item--danger"
            @click="runMenuAction('delete')"
          >
            <svg class="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16" />
              <path d="M9 7V5h6v2" />
              <path d="m6 7 1 13h10l1-13" />
              <path d="M10 11v6M14 11v6" />
            </svg>
            <span class="account-menu__label">注销账号</span>
          </button>
        </template>
      </div>
    </Transition>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  cancelAccountDeletion,
  createAdminAccount,
  exportAccountDirectory,
  exportAccountLedger,
  exportSelectedAccounts,
  getUserBalance,
  getUserBalanceRecords,
  initiateAccountDeletion,
  LEDGER_EXPORT_ACCOUNT_LIMIT,
  listAccountDirectory,
  listUserSessions,
  resendAccountActivation,
  resetUserAvatar,
  resetUserNickname,
  revokeUserSession,
  revokeUserSessions,
  updateUserRole,
  updateUserStatus,
  type AccountImportResult,
  type AccountRole,
  type AdminAccountCreateResult,
  type AdminBalanceRecord,
  type AdminUserSummary,
  type NicknameResetResult,
  type UserBalance,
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
import AccountImportDialog from './AccountImportDialog.vue'

/**
 * 账号治理页（系统管理员）。
 *
 * 职责：按关键词、角色、状态检索账号，开通邀请账号，勾选导出账号信息或余额流水，按行查询账号余额，
 * 分配角色、查看活动会话、按设备或全量下线、封禁违规头像、封禁或解封账号，以及代为发起或撤销注销；页头的概览卡按全量账号目录汇总；
 * 支持按当前筛选或勾选范围导出脱敏账号清单，以及批量更新已有账号的角色与状态（不创建账号）。
 * 边界：开通账号只创建管理角色且不设定密码——由被邀请人打开管理员转交的一次性链接自行设密，
 * 学生账号仍由本人注册；不查看订单等业务数据，余额只在单个账号上按需只读查询，不做列表级资金总览；
 * 分配角色、封禁、代为注销与批量导入都由服务端
 * 做最后校验（禁止修改本人角色、禁止封禁或注销最后一个系统管理员）。写操作成功后重新拉取
 * 当前筛选的第一页，避免本地状态与服务端漂移——会话下线、强制下线与头像封禁是例外：
 * 它们不改变任何列表可见字段。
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
 * 勾选账号集合。
 *
 * 以 userUuid 为键而不是行下标：加载更多后行顺序会变，下标会指错账号。
 * 翻到新一页时保留已勾选项；重新检索会清空，避免勾选结果与当前筛选范围错位。
 */
const selectedUuids = reactive(new Set<string>())
/** 表头全选框引用，用于设置半选（部分已加载行被勾选）状态。 */
const selectAllBox = ref<HTMLInputElement | null>(null)
const selectedCount = computed(() => selectedUuids.size)
/** 当前已加载的账号是否全部被勾选。 */
const allLoadedSelected = computed(
  () =>
    accounts.value.length > 0 &&
    accounts.value.every((account) => selectedUuids.has(account.userUuid)),
)
// 原生 checkbox 的半选状态只能通过 DOM 属性设置；勾选数量变化时同步一次。
watchEffect(() => {
  if (selectAllBox.value) {
    selectAllBox.value.indeterminate = selectedCount.value > 0 && !allLoadedSelected.value
  }
})

/**
 * 导出对话状态。
 *
 * 导出内容二选一：账号信息可按勾选或按当前筛选导出；余额流水只允许按勾选导出，
 * 因为流水是全体学生的资金明细，不能像账号清单那样一次带出全平台数据。
 */
const exportDialog = ref<HTMLDialogElement | null>(null)
const exportKind = ref<'PROFILE' | 'LEDGER'>('PROFILE')
const exportError = ref('')
/** 导出进行中：只禁用导出对话内的操作，不阻塞检索与行操作。 */
const exporting = ref(false)

/** 流水选项提示：勾选为空或超过账号上限时明确说明原因。 */
const ledgerSelectionHint = computed(() => {
  if (selectedCount.value === 0) {
    return '请先勾选账号'
  }
  if (selectedCount.value > LEDGER_EXPORT_ACCOUNT_LIMIT) {
    return `最多可导出 ${LEDGER_EXPORT_ACCOUNT_LIMIT} 个账号，当前已选 ${selectedCount.value} 个`
  }
  return `已选 ${selectedCount.value} 个账号的流水`
})

/** 批量导入对话框显隐；对话框内部负责选文件、预览与执行。 */
const importOpen = ref(false)

/**
 * 开通邀请账号的对话框状态。
 *
 * 分两态：表单态填写用户名、邮箱与角色；结果态展示已创建账号与开通链接。
 * 结果态保留在对话框里而不是直接关闭，是因为管理员需要当场复制链接；
 * 链接生成失败时也在结果态重新生成，不能靠重新提交创建来补救（邮箱会判重）。
 * 按产品要求链接不发送邮件，只在这里展示。
 */
const createDialog = ref<HTMLDialogElement | null>(null)
const createBusy = ref(false)
const createError = ref('')
const createDraft = reactive<{
  username: string
  email: string
  roleCode: Exclude<AccountRole, 'CUSTOMER'> | ''
}>({
  username: '',
  email: '',
  roleCode: '',
})
/** 创建成功后保留的结果；存在时对话框进入结果态。 */
const createdAccount = ref<AdminAccountCreateResult | null>(null)

/**
 * 开通账号角色下拉的字符串代理。
 *
 * createDraft.roleCode 是「非学生角色 | 空串」的收窄联合，而 el-select 的更新值
 * 类型更宽；经代理在视图层转一次字符串、写回时再收窄，避免模板类型告警。
 * 提交前仍会校验 roleCode 非空且属于 assignableRoleOptions，服务端也会拒绝 CUSTOMER。
 */
const createRoleModel = computed<string>({
  get: () => createDraft.roleCode,
  set: (value) => {
    createDraft.roleCode = value as typeof createDraft.roleCode
  },
})

/**
 * 未激活账号的开通链接对话框。
 *
 * 关闭创建结果后链接不再可见；这里复用「重新生成」接口为同一账号补发新链接，
 * 同时作废上一条。只对邮箱未验证的账号开放，已激活账号不会出现该菜单项。
 */
const inviteDialog = ref<HTMLDialogElement | null>(null)
const inviteBusy = ref(false)
const inviteError = ref('')
const inviteTarget = ref<AdminUserSummary | null>(null)
const inviteLinkValue = ref('')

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

const route = useRoute()
const router = useRouter()

/**
 * 从 URL 读取精确账号标识。
 *
 * 只接受字符串且限制长度，避免数组参数或异常长串进入查询；真正的存在性与可见性
 * 仍由服务端判断，前端不据此推断账号状态。
 */
function readLocatedUuid(value: unknown): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length <= 64 ? trimmed : ''
}

/** 其它管理页「去处置」带入的账号标识；为空时不做精确筛选。 */
const locatedUuid = ref(readLocatedUuid(route.query.userUuid))

/** 清除定位并同步去掉 URL 参数，避免刷新后又回到单账号视图。 */
function clearLocated(): void {
  locatedUuid.value = ''
  const query = { ...route.query }
  delete query.userUuid
  void router.replace({ path: route.path, query })
}

/** 同一页面内再次被其它页面带入账号时，没有重新挂载也要重新检索。 */
watch(
  () => route.query.userUuid,
  (value) => {
    const next = readLocatedUuid(value)
    if (next !== locatedUuid.value) {
      locatedUuid.value = next
      void reload()
    }
  },
)

/**
 * 角色筛选的展示值。
 *
 * Element Plus 的下拉把空串当作「未选择」并显示占位符，而筛选的「全部角色」
 * 在业务上就是空串；若直接双向绑定，选中「全部角色」后控件会退回占位样式，
 * 看起来像没有选中。这里用 all 作为哨兵值只在视图层存在，写回时立即还原为空串，
 * 查询参数（roleCode 为空即不过滤）保持不变。
 */
const roleFilterModel = computed<string>({
  get: () => filters.roleCode || 'all',
  set: (value) => {
    filters.roleCode = value === 'all' ? '' : value
  },
})

/** 角色选项与后端 RoleCode 一一对应，不使用未定义角色。 */
const roleOptions: ReadonlyArray<{ value: AccountRole; label: string }> = [
  { value: 'CUSTOMER', label: '顾客' },
  { value: 'STALL_MANAGER', label: '档口负责人' },
  { value: 'RESTAURANT_MANAGER', label: '餐厅经理' },
  { value: 'GENERAL_MANAGER', label: '总经理' },
  { value: 'SYSTEM_ADMIN', label: '系统管理员' },
]

/** 开通账号的可选角色：学生账号只能本人注册，服务端也会拒绝 CUSTOMER。 */
const assignableRoleOptions: ReadonlyArray<{
  value: Exclude<AccountRole, 'CUSTOMER'>
  label: string
}> = roleOptions.filter(
  (role): role is { value: Exclude<AccountRole, 'CUSTOMER'>; label: string } =>
    role.value !== 'CUSTOMER',
)

const roleDialog = ref<HTMLDialogElement | null>(null)
const roleBusy = ref(false)
const roleError = ref('')
const roleTarget = ref<AdminUserSummary | null>(null)
const roleDraft = ref<AccountRole>('CUSTOMER')

/**
 * 角色下拉的字符串代理。
 *
 * el-select 的更新值类型是宽泛的字符串/数字联合，直接绑定 AccountRole 会让
 * 模板在类型检查时产生联合赋值告警；这里把值收窄回 AccountRole，
 * 取值只来自 roleOptions，服务端仍会二次校验，不存在越界角色。
 */
const roleDraftModel = computed<string>({
  get: () => roleDraft.value,
  set: (value) => {
    roleDraft.value = value as AccountRole
  },
})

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

/**
 * 管理员注销交互状态。
 *
 * 注销进入 72 小时冷静期，提交后账号令牌立即失效，到期匿名化且不可逆；
 * 因此发起与撤销都走二次确认，两个对话框各自保存错误，失败可原地重试。
 */
const deletionTarget = ref<AdminUserSummary | null>(null)
const deletionConfirmOpen = ref(false)
const deletionBusy = ref(false)
const deletionError = ref('')

const deletionCancelTarget = ref<AdminUserSummary | null>(null)
const deletionCancelConfirmOpen = ref(false)
const deletionCancelBusy = ref(false)
const deletionCancelError = ref('')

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
 * 因此沿用「原生对话框确认」而不是单击即执行；新昵称由服务端生成，
 * 失败原因保留在对话框内，管理员可稍后重试，不必重新打开菜单。
 * 成功后不立刻关框，而是在框内回显新昵称与处罚结果，供管理员核对或复制。
 */
const nicknameDialog = ref<HTMLDialogElement | null>(null)
const nicknameBusy = ref(false)
const nicknameError = ref('')
const nicknameTarget = ref<AdminUserSummary | null>(null)
const nicknameResult = ref<NicknameResetResult | null>(null)

/**
 * 余额查询交互状态。
 *
 * 只读：打开时并行拉取当前余额与第一页流水；关闭不保留数据，避免上一次查询
 * 的结果留在下一次打开时被误读。封禁中的账号同样可查，已注销账号由服务端 404；
 * 流水按 recordId 游标继续加载，不能用页码偏移，否则翻页期间新增流水会重复或漏行。
 */
const balanceDialog = ref<HTMLDialogElement | null>(null)
const balanceBusy = ref(false)
const balanceError = ref('')
const balanceTarget = ref<AdminUserSummary | null>(null)
const balanceValue = ref<UserBalance | null>(null)
const balanceRecords = ref<AdminBalanceRecord[]>([])
const balanceRecordsCursor = ref<number | null>(null)
const balanceRecordsHasMore = ref(false)
const recordsBusy = ref(false)
const recordsError = ref('')

/**
 * 行操作菜单状态。
 *
 * 七个动作聚合成一个入口，避免操作列随功能增加继续横向变宽。同一时刻只允许
 * 展开一行；菜单用 fixed 定位，因此表格横向滚动或容器裁剪都不会截断它，
 * 代价是滚动与缩放时必须主动收起（位置会失效）。
 */
const menuOpenFor = ref<string | null>(null)
const menuTarget = ref<AdminUserSummary | null>(null)
const menuStyle = ref<Record<string, string>>({})
const menuEl = ref<HTMLElement | null>(null)
/** 触发菜单的按钮，收起时把焦点还回去，键盘操作不会丢位置。 */
let menuTrigger: HTMLElement | null = null

/** 菜单尺寸用于选择向上或向下展开；宽度写死便于右对齐触发器。加图标后留出 176px。 */
const MENU_WIDTH = 176
/**
 * 菜单高度估算：用于判断向下弹出是否会越过视口。
 * 按「未激活账号」的完整菜单（含开通链接与注销账号）预留：9 个 36px 菜单项、
 * 1px 分隔线、6px 分隔线外边距、9 处 2px 网格间距、12px 内边距与边框，
 * 合计约 361px；宁可比实际略高，避免贴边截断。
 */
const MENU_HEIGHT = 368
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
 * 注销中的次要文案。
 *
 * 已过生效时间但列表尚未反映（到期扫描有间隔）时不显示过去的日期，
 * 改为提示等待处理，避免管理员误以为倒计时算错。
 */
function deletionDeadlineText(account: AdminUserSummary): string {
  const effectiveAt = account.deletionEffectiveAt
  if (!effectiveAt) return ''
  if (new Date(effectiveAt).getTime() <= Date.now()) return '已到生效时间，等待处理'
  return `注销于 ${formatTime(effectiveAt)} 生效 · 可撤销`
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
 * 注销确认文案。
 *
 * 必须说清三件事：提交后立即失去登录能力、正式注销的时间与后果（资料匿名化、
 * 余额清零、业务记录保留）、以及冷静期内仍可撤销——最后一条决定管理员敢不敢按下去。
 */
const deletionDescription = computed(() => {
  const account = deletionTarget.value
  if (!account) return ''
  return `注销「${account.username}（${account.userNo}）」：该账号的登录令牌立即失效，72 小时后正式注销。生效后个人资料匿名化、余额清零，订单、退款、余额流水与工单记录保留。生效前可撤销注销。`
})

/** 撤销注销确认文案：说明恢复可用与不再生效的时间点。 */
const deletionCancelDescription = computed(() => {
  const account = deletionCancelTarget.value
  if (!account) return ''
  const deadline = account.deletionEffectiveAt
    ? `，不再于 ${formatTime(account.deletionEffectiveAt)} 生效`
    : ''
  return `撤销「${account.username}（${account.userNo}）」的注销申请${deadline}。账号恢复为正常可用状态；已失效的登录令牌需要重新登录。`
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
 * 封禁昵称确认文案。
 *
 * 必须提前讲清四项后果：原名进黑名单、新名是系统固定格式、所有端重新登录、
 * 30 天内再次处置会自动封 7 天；历史评论仍显示原昵称是已确认的取舍，也要写明，
 * 否则管理员会误以为处置能清掉全部历史文本。
 */
const nicknameDescription = computed(() => {
  const account = nicknameTarget.value
  if (!account) return ''
  return `封禁「${account.username}（${account.userNo}）」的昵称：原昵称会加入黑名单，账号昵称改为系统生成的「违规昵称#16位标记」，所有端需要重新登录；30 天内再次处置将自动封禁 7 天。历史评论仍显示原昵称，直到本人自行修改。`
})

/** 原昵称是否已进词库；未收录只因规范化后不足 2 字，提示管理员人工确认。 */
const nicknameBlacklistText = computed(() =>
  nicknameResult.value?.blacklisted
    ? '原昵称已加入黑名单。'
    : '原昵称不足 2 个字符，未加入黑名单，请在昵称黑名单页人工确认。',
)

/** 实际处罚结果；未知枚举原样展示，便于发现后端新增量刑档位。 */
const nicknameViolationText = computed(() => {
  const violation = nicknameResult.value?.violation
  if (violation === 'AUTO_BAN_7D') return '30 天内再次违规，已自动封禁 7 天。'
  if (violation === 'WARN') return '首次违规，仅作警告。'
  return violation ? `处置结果：${violation}。` : ''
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

/**
 * 对话框内容延后到页面挂载后再渲染。
 *
 * 组件库下拉与日期面板在控件挂载时就会解析 append-to 选择器并建立 teleport，
 * 而原生 dialog 的子节点遵循「先挂载、后插入文档」的顺序：首帧渲染时
 * #account-role-dialog 等目标还不存在于 document，解析失败会丢失浮层，
 * 开发环境还会抛出 teleport 目标为空的相关错误。
 * 页面 mounted 时对话框已随页面插入文档，此后渲染内部控件即可稳定命中。
 * 对话框此时都是关闭状态，延后一个渲染周期对用户不可见。
 */
const dialogsReady = ref(false)

onMounted(() => {
  // 先放开对话框内容：后续渲染的控件此时已能查到 append-to 目标。
  dialogsReady.value = true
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

/** 勾选或取消单个账号；重复勾选不会产生重复项。 */
function toggleSelection(userUuid: string): void {
  if (selectedUuids.has(userUuid)) {
    selectedUuids.delete(userUuid)
    return
  }
  selectedUuids.add(userUuid)
}

/** 表头全选：只作用于当前已加载的账号，不替用户勾选尚未翻到的行。 */
function toggleSelectAll(): void {
  if (allLoadedSelected.value) {
    accounts.value.forEach((account) => selectedUuids.delete(account.userUuid))
    return
  }
  accounts.value.forEach((account) => selectedUuids.add(account.userUuid))
}

/** 清空勾选；不影响当前筛选与已加载列表。 */
function clearSelection(): void {
  selectedUuids.clear()
}

/**
 * 按当前列表顺序返回勾选账号。
 *
 * 导出文件里的账号顺序与页面展示一致，而不是按对象集合的遍历顺序，
 * 管理员核对时不用重新找行。
 */
function orderedSelectedUuids(): string[] {
  return accounts.value
    .filter((account) => selectedUuids.has(account.userUuid))
    .map((account) => account.userUuid)
}

/** 打开导出选择框；每次打开都回到账号信息，避免沿用上一次的选择。 */
function openExportDialog(): void {
  exportKind.value = 'PROFILE'
  exportError.value = ''
  exportDialog.value?.showModal()
}

/** 关闭导出对话框；导出进行中禁止关闭，避免请求结果无处落地。 */
function closeExportDialog(): void {
  if (exporting.value) return
  exportDialog.value?.close()
}

/** 原生 Escape 统一走关闭逻辑。 */
function onExportCancel(event: Event): void {
  event.preventDefault()
  closeExportDialog()
}

/**
 * 执行导出。
 *
 * 账号信息：有勾选则只导出勾选账号，无勾选沿用当前筛选的完整结果。
 * 余额流水：必须勾选，且账号数不超过服务端上限；行数上限由服务端判定，
 * 超限时把 409 文案原样展示，由管理员减少账号后重试。
 */
async function submitExport(): Promise<void> {
  if (exporting.value) return
  exportError.value = ''

  const uuids = orderedSelectedUuids()
  if (exportKind.value === 'LEDGER') {
    if (uuids.length === 0) {
      exportError.value = '请先勾选要导出流水的账号'
      return
    }
    if (uuids.length > LEDGER_EXPORT_ACCOUNT_LIMIT) {
      exportError.value = `流水导出最多选择 ${LEDGER_EXPORT_ACCOUNT_LIMIT} 个账号`
      return
    }
  }

  exporting.value = true
  try {
    const result =
      exportKind.value === 'PROFILE'
        ? uuids.length > 0
          ? await exportSelectedAccounts(uuids)
          : await exportAccountDirectory(queryParams())
        : await exportAccountLedger(uuids)
    saveBlob(result, exportKind.value === 'LEDGER' ? 'balance-records.csv' : 'accounts.csv')
    exportDialog.value?.close()
    notify('导出已开始下载')
  } catch (error) {
    // 上限、账号缺失等失败文案都来自后端，留在对话框内供管理员调整后重试。
    exportError.value = describeApiError(error, '导出失败，请稍后重试。')
  } finally {
    exporting.value = false
  }
}

/** 触发浏览器下载；文件名优先使用响应头，缺失时退回调用方给的名字。 */
function saveBlob(
  { blob, filename }: { blob: Blob; filename: string | null },
  fallbackName: string,
): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename ?? fallbackName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // 立即回收会让部分浏览器取消尚未开始的下载，延后释放。
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * 批量导入完成后的收尾。
 *
 * 导入可能改动角色、状态与封禁截止时间，三者都在列表与概览的口径内，
 * 因此必须同时刷新；逐行失败已由对话框展示，这里只汇总数量。
 */
function onImportDone(result: AccountImportResult): void {
  const parts = [`导入完成：共 ${result.total} 行`, `变更 ${result.appliedCount} 行`]
  if (result.errorCount > 0) parts.push(`失败 ${result.errorCount} 行`)
  notify(parts.join('，') + '。')
  void Promise.all([reload(), loadSummary()])
}

/** 打开开通账号对话框：清空上一轮输入与结果，避免把旧账号信息当成新输入。 */
function openCreateDialog(): void {
  createDraft.username = ''
  createDraft.email = ''
  createDraft.roleCode = ''
  createError.value = ''
  createdAccount.value = null
  createDialog.value?.showModal()
}

/** 关闭开通对话框；提交进行中禁止关闭，避免请求结果无处落地。 */
function closeCreateDialog(): void {
  if (createBusy.value) return
  createDialog.value?.close()
  createdAccount.value = null
}

/** 原生 Escape 统一走关闭逻辑。 */
function onCreateCancel(event: Event): void {
  event.preventDefault()
  closeCreateDialog()
}

/**
 * 提交开通请求。
 *
 * 本地只校验必填与格式；用户名清洗、重复（用户名/邮箱）、角色合法性、学生角色拒绝
 * 全部由服务端判定，失败文案原样展示。创建成功但开通链接生成失败不算失败：账号已经存在，
 * 结果态保留并提供重新生成，不能靠重复提交来补发。
 */
async function submitCreate(): Promise<void> {
  if (createBusy.value) return
  const username = createDraft.username.trim()
  const email = createDraft.email.trim().toLowerCase()
  const roleCode = createDraft.roleCode
  createError.value = ''

  if (username.length < 2 || username.length > 64) {
    createError.value = '用户名长度需为 2 至 64 个字符'
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    createError.value = '请输入正确的邮箱地址'
    return
  }
  if (!roleCode) {
    createError.value = '请选择角色'
    return
  }

  createBusy.value = true
  try {
    const created = await createAdminAccount({ username, email, roleCode })
    createdAccount.value = created
    notify(
      created.inviteLink
        ? `${created.username} 已开通，请复制开通链接转交。`
        : `${created.username} 已开通，链接生成失败，可在此重试。`,
      created.inviteLink ? 'success' : 'error',
    )
    await Promise.all([reload(), loadSummary()])
  } catch (error) {
    createError.value = describeApiError(error, '账号开通失败，请稍后重试。')
  } finally {
    createBusy.value = false
  }
}

/** 结果态重新生成开通链接；新链接生效后旧链接作废。 */
async function resendActivation(): Promise<void> {
  const created = createdAccount.value
  if (!created || createBusy.value) return
  createBusy.value = true
  createError.value = ''
  try {
    const link = await resendAccountActivation(created.userUuid)
    createdAccount.value = { ...created, inviteLink: link }
    notify('开通链接已重新生成。')
  } catch (error) {
    createError.value = describeApiError(error, '链接生成失败，请稍后重试。')
  } finally {
    createBusy.value = false
  }
}

/** 复制开通链接；链接较长，剪贴板不可用时提示手动选中。 */
async function copyInviteLink(link: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(link)
    notify('已复制开通链接。')
  } catch {
    notify('复制失败，请手动选中链接复制。', 'error')
  }
}

/** 打开未激活账号的开通链接对话框；已激活账号没有可用的开通链接。 */
function askInviteLink(account: AdminUserSummary): void {
  if (account.emailVerified) {
    notify('该账号已完成激活，无需开通链接。', 'info')
    return
  }
  inviteTarget.value = account
  inviteLinkValue.value = ''
  inviteError.value = ''
  void nextTick(() => {
    if (!inviteDialog.value?.open) inviteDialog.value?.showModal()
  })
  void generateInviteLink(account)
}

/**
 * 生成开通链接。
 *
 * 服务端会先作废该账号上一枚未使用的链接再签发新链接；同一账号始终至多
 * 一条有效链接。生成期间保留对话框，失败原因就地展示，避免管理员反复开关。
 */
async function generateInviteLink(account: AdminUserSummary): Promise<void> {
  if (inviteBusy.value) return
  inviteBusy.value = true
  inviteError.value = ''
  try {
    inviteLinkValue.value = await resendAccountActivation(account.userUuid)
  } catch (error) {
    inviteLinkValue.value = ''
    inviteError.value = describeApiError(error, '链接生成失败，请稍后重试。')
  } finally {
    inviteBusy.value = false
  }
}

/** 关闭开通链接对话框并清掉目标；生成期间禁止关闭。 */
function closeInviteDialog(): void {
  if (inviteBusy.value) return
  inviteDialog.value?.close()
  inviteTarget.value = null
  inviteLinkValue.value = ''
}

/** 原生 Escape 统一走关闭逻辑。 */
function onInviteCancel(event: Event): void {
  event.preventDefault()
  closeInviteDialog()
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
  // 重新检索或写操作后行集合会变，勾选可能指向已不可见的账号，统一清空；
  // 「加载更多」不清空，跨页勾选才有意义。
  clearSelection()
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
    userUuid: locatedUuid.value || undefined,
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

/** 记录目标账号并打开注销确认。 */
function askDeletion(account: AdminUserSummary): void {
  if (isSelf(account)) {
    notify('不能注销当前登录账号。', 'info')
    return
  }
  deletionTarget.value = account
  deletionError.value = ''
  deletionConfirmOpen.value = true
}

/**
 * 提交管理员注销。
 *
 * 成功后重新拉取列表与概览：目标行变为「注销中」，概览的账号构成也随之变化。
 * 提示里的生效时间取自服务端响应，不用前端自行加 72 小时，避免部署配置不同步时误导。
 */
async function submitDeletion(): Promise<void> {
  const account = deletionTarget.value
  if (!account || deletionBusy.value) return
  deletionBusy.value = true
  rowBusy.value = true
  deletionError.value = ''
  try {
    const result = await initiateAccountDeletion(account.userUuid)
    deletionConfirmOpen.value = false
    deletionTarget.value = null
    notify(`已提交 ${account.username} 的注销申请，将于 ${formatTime(result.effectiveAt)} 生效。`)
    await Promise.all([reload(), loadSummary()])
  } catch (error) {
    deletionError.value = describeApiError(error, '注销提交失败，请稍后重试。')
  } finally {
    deletionBusy.value = false
    rowBusy.value = false
  }
}

/** 记录目标账号并打开撤销注销确认。 */
function askDeletionCancel(account: AdminUserSummary): void {
  deletionCancelTarget.value = account
  deletionCancelError.value = ''
  deletionCancelConfirmOpen.value = true
}

/** 撤销成功后刷新列表：该行从「注销中」恢复为启用或封禁状态。 */
async function submitDeletionCancel(): Promise<void> {
  const account = deletionCancelTarget.value
  if (!account || deletionCancelBusy.value) return
  deletionCancelBusy.value = true
  rowBusy.value = true
  deletionCancelError.value = ''
  try {
    await cancelAccountDeletion(account.userUuid)
    deletionCancelConfirmOpen.value = false
    deletionCancelTarget.value = null
    notify(`已撤销 ${account.username} 的注销申请。`)
    await Promise.all([reload(), loadSummary()])
  } catch (error) {
    deletionCancelError.value = describeApiError(error, '撤销注销失败，请稍后重试。')
  } finally {
    deletionCancelBusy.value = false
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

/** 记录目标账号并打开余额查询；每次打开都重新拉取，不复用上次结果。 */
function askBalance(account: AdminUserSummary): void {
  balanceTarget.value = account
  balanceValue.value = null
  balanceError.value = ''
  balanceRecords.value = []
  balanceRecordsCursor.value = null
  balanceRecordsHasMore.value = false
  recordsError.value = ''
  void nextTick(() => balanceDialog.value?.showModal())
  void reloadBalance()
}

/** 关闭余额查询；任一路请求进行中禁止关闭，避免结果回填到已关闭的对话框。 */
function closeBalanceDialog(): void {
  if (balanceBusy.value || recordsBusy.value) return
  balanceDialog.value?.close()
}

/** 原生 Escape 统一走关闭逻辑。 */
function onBalanceCancel(event: Event): void {
  event.preventDefault()
  closeBalanceDialog()
}

/**
 * 拉取目标账号余额与第一页流水。
 *
 * 两路并行，互不阻断：余额加载失败不影响已取回的流水继续展示，反之亦然。
 * 失败时清空对应旧值，避免把上一个账号或上一次查询的数据留在界面上；
 * 错误文案保留在对话框内，管理员可直接重试，不必关掉菜单重新进入。
 */
async function reloadBalance(): Promise<void> {
  const account = balanceTarget.value
  if (!account || balanceBusy.value || recordsBusy.value) return
  balanceBusy.value = true
  recordsBusy.value = true
  balanceError.value = ''
  recordsError.value = ''
  const balanceTask = getUserBalance(account.userUuid)
    .then((value) => {
      balanceValue.value = value
    })
    .catch((error: unknown) => {
      balanceValue.value = null
      balanceError.value = describeApiError(error, '余额加载失败，请稍后重试。')
    })
  const recordsTask = getUserBalanceRecords(account.userUuid, { limit: 20 })
    .then((page) => {
      balanceRecords.value = page.items
      balanceRecordsCursor.value = page.nextCursor
      balanceRecordsHasMore.value = page.hasMore
    })
    .catch((error: unknown) => {
      balanceRecords.value = []
      balanceRecordsCursor.value = null
      balanceRecordsHasMore.value = false
      recordsError.value = describeApiError(error, '流水加载失败，请稍后重试。')
    })
  try {
    await Promise.all([balanceTask, recordsTask])
  } finally {
    balanceBusy.value = false
    recordsBusy.value = false
  }
}

/**
 * 继续加载余额流水。
 *
 * 以上一页最后一条的 recordId 作为游标（beforeId），不使用页码偏移：
 * 翻页期间新增流水不会导致重复行或漏行。追加而不是覆盖已加载记录。
 */
async function loadMoreBalanceRecords(): Promise<void> {
  const account = balanceTarget.value
  const cursor = balanceRecordsCursor.value
  if (!account || cursor == null || recordsBusy.value) return
  recordsBusy.value = true
  recordsError.value = ''
  try {
    const page = await getUserBalanceRecords(account.userUuid, {
      beforeId: cursor,
      limit: 20,
    })
    const seen = new Set(balanceRecords.value.map((record) => record.recordId))
    balanceRecords.value = [
      ...balanceRecords.value,
      ...page.items.filter((record) => !seen.has(record.recordId)),
    ]
    balanceRecordsCursor.value = page.nextCursor
    balanceRecordsHasMore.value = page.hasMore
  } catch (error) {
    recordsError.value = describeApiError(error, '流水加载失败，请稍后重试。')
  } finally {
    recordsBusy.value = false
  }
}

/** 余额固定两位小数展示；仅用于取景框，不参与计算。 */
function formatBalance(value: number): string {
  return Number(value ?? 0).toFixed(2)
}

/** 入账类型集合：只有充值、退款增加余额，其余类型按出账展示。 */
const BALANCE_IN_TYPES = new Set(['RECHARGE', 'REFUND'])

/**
 * 流水金额带方向展示。
 *
 * 入账类型（充值、退款）加「+」，出账类型（消费、注销清零）加「−」；
 * 金额本身始终存储为正数，方向只由 changeType 决定，所以符号在展示层补。
 */
function formatRecordAmount(record: AdminBalanceRecord): string {
  const sign = BALANCE_IN_TYPES.has(record.changeType) ? '+' : '−'
  return `${sign}¥${formatBalance(record.amount)}`
}

/** 变动类型的中文展示；未知类型原样输出，避免后端新增类型时前端显示空白。 */
const BALANCE_TYPE_LABELS: Record<string, string> = {
  RECHARGE: '充值',
  PAY: '消费',
  REFUND: '退款',
  WRITE_OFF: '注销清零',
}

function balanceTypeLabel(changeType: string): string {
  return BALANCE_TYPE_LABELS[changeType] ?? changeType
}

/** 时间展示到分钟；秒对账无意义却会让每行变长。 */
function formatRecordTime(value: string): string {
  if (!value) return ''
  return value.replace('T', ' ').slice(0, 16)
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
  nicknameResult.value = null
  nicknameError.value = ''
  void nextTick(() => nicknameDialog.value?.showModal())
}

/** 关闭昵称封禁对话框并清掉本次目标与结果；提交期间禁止关闭。 */
function closeNicknameDialog(): void {
  if (nicknameBusy.value) return
  nicknameDialog.value?.close()
  nicknameTarget.value = null
  nicknameResult.value = null
}

/** 原生 Escape 统一走关闭逻辑。 */
function onNicknameCancel(event: Event): void {
  event.preventDefault()
  closeNicknameDialog()
}

/**
 * 执行昵称封禁。
 *
 * 成功后不关对话框，直接在框内回显新昵称、原名是否入黑名单与量刑结果，
 * 管理员可复制新昵称后点「完成」；列表与概览仍需刷新，因为昵称和账号状态
 * （自动封禁）都可能变化。新昵称由服务端固定生成「违规昵称#16位标记」，
 * 前端不传任何自定义昵称；生成冲突、并发处置等失败原因由服务端判定并回显。
 */
async function submitNicknameReset(): Promise<void> {
  const account = nicknameTarget.value
  if (!account || nicknameBusy.value) return

  nicknameBusy.value = true
  rowBusy.value = true
  nicknameError.value = ''
  try {
    nicknameResult.value = await resetUserNickname(account.userUuid)
    // 列表刷新不阻塞结果回显：改名与自动封禁都会反映到下一轮列表，但结果框
    // 应立即可读、可复制；刷新失败由列表自己的错误提示承接。
    void Promise.all([reload(), loadSummary()])
  } catch (error) {
    nicknameError.value = describeApiError(error, '封禁昵称失败，请稍后重试。')
  } finally {
    nicknameBusy.value = false
    rowBusy.value = false
  }
}

/** 复制完整昵称；处置名固定 21 字，窄列下仍可能被省略。 */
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
    // 缩放原点贴住触发器所在的一侧：向下展开从右上角收，向上展开从右下角收，
    // 动画方向与弹出方向一致，视觉上像是从按钮里拉出来。
    '--menu-origin': openUp ? 'bottom right' : 'top right',
    // 进场位移方向同样跟随弹出方向，收起时朝触发器回缩。
    '--menu-shift': openUp ? '10px' : '-10px',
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
  action:
    | 'balance'
    | 'role'
    | 'sessions'
    | 'revoke'
    | 'avatar'
    | 'nickname'
    | 'invite'
    | 'ban'
    | 'delete'
    | 'cancel-deletion',
): void {
  const account = menuTarget.value
  closeMenu()
  if (!account) return
  if (action === 'balance') {
    askBalance(account)
  } else if (action === 'role') {
    void openRoleDialog(account)
  } else if (action === 'sessions') {
    askSessions(account)
  } else if (action === 'revoke') {
    askRevoke(account)
  } else if (action === 'avatar') {
    askAvatarReset(account)
  } else if (action === 'nickname') {
    askNicknameReset(account)
  } else if (action === 'invite') {
    askInviteLink(account)
  } else if (action === 'delete') {
    askDeletion(account)
  } else if (action === 'cancel-deletion') {
    askDeletionCancel(account)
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
/* 页头操作组：导出、批量导入、刷新并排；窄屏自动换行，不挤压标题。 */
.account-heading-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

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
  background: linear-gradient(165deg, rgb(255 255 255 / 42%), rgb(255 255 255 / 30%));
  box-shadow: var(--ops-glass-edge), var(--ops-shadow-panel);
  backdrop-filter: blur(14px) saturate(150%);
  -webkit-backdrop-filter: blur(14px) saturate(150%);
  transition:
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

/* 悬停上浮 2px 并轻微放大，阴影同步增强；只动 transform，网格不会重排。 */
.account-stat:hover {
  transform: translateY(-2px) scale(1.01);
  box-shadow: var(--ops-glass-edge), var(--ops-shadow-hover);
}

/* 降低透明度偏好下退回实色卡片，不保留任何半透明白。 */
@media (prefers-reduced-transparency: reduce) {
  .account-stat {
    background: var(--ops-surface);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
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

/*
 * 检索卡：吸附在顶栏下方，长列表滚动时筛选条件始终可改。
 * 吸附层要压过表头但不能压过行操作菜单（z-index 70），所以取 15；
 * 底色比普通面板更实，避免表头文字从下面透上来影响输入可读性。
 */
.ops-panel.account-filters {
  position: sticky;
  z-index: 15;
  top: calc(var(--ops-topbar-height) + 10px);
  margin-bottom: 16px;
  padding: 14px 16px;
  /*
   * 粘性检索条要压住从下方滚过的表格行，白度比其他面板高一档（70% → 60%），
   * 并单独补一层模糊，避免行文字在半透明底上留下重影。
   */
  background: linear-gradient(170deg, rgb(255 255 255 / 70%), rgb(255 255 255 / 60%));
  backdrop-filter: blur(16px) saturate(140%);
  -webkit-backdrop-filter: blur(16px) saturate(140%);
}

/* 窄屏垂直空间紧张，检索条回到文档流，避免长期占掉半屏。 */
@media (max-width: 760px) {
  .ops-panel.account-filters {
    position: static;
  }
}

/* 降低透明度偏好下粘性条退回实色，仍能遮住下方滚过的行。 */
@media (prefers-reduced-transparency: reduce) {
  .ops-panel.account-filters {
    background: var(--ops-surface);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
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

/* 对话框内的下拉需要占满字段宽度，由外层 FormField 决定列宽。 */
.account-dialog-select {
  width: 100%;
}

/* 日期时间选择器与输入框同宽，避免在表单里缩成半行。 */
.account-ban-date {
  width: 100%;
}

.account-filters__submit {
  min-width: 84px;
  flex: 0 0 auto;
}

/* 深链接定位提示：与检索表单同卡，明确当前是单账号视图而非目录变窄。 */
.account-located {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--ops-border);
  color: var(--ops-muted);
  font-size: 12px;
}

/* 勾选列：表头与行共用同一宽度，只放一个原生控件。 */
.account-select-cell {
  width: 44px;
  padding-right: 0;
  text-align: center;
}

.account-select-cell input {
  width: 16px;
  height: 16px;
  accent-color: var(--ops-accent);
  cursor: pointer;
}

.account-select-cell input:disabled {
  cursor: not-allowed;
}

/* 勾选结果条：浮在表格上方，提示已选数量并提供清空入口。 */
.account-selection {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 16px 10px;
  padding: 8px 12px;
  border: 1px solid var(--ops-honey-line);
  border-radius: var(--ops-radius-card);
  background: var(--ops-honey-soft);
  color: var(--ops-ink-secondary);
  font-size: 13px;
  animation: account-selection-in var(--ops-dur-slow) var(--ops-ease);
}

@keyframes account-selection-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

/* 导出选项：整行可点，选中与悬停只做轻微反馈，不移动弹窗主体。 */
.account-export-options {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}

.account-export-options__legend {
  margin-bottom: 8px;
  color: var(--ops-muted);
  font-size: 12px;
}

.account-export-option {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass);
  cursor: pointer;
  transition:
    transform var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease);
}

.account-export-option:hover {
  transform: translateY(-1px);
  box-shadow: var(--ops-shadow-hover);
}

.account-export-option:focus-within {
  border-color: var(--ops-honey-strong);
}

.account-export-option input {
  margin-top: 2px;
  accent-color: var(--ops-accent);
}

.account-export-option__body {
  display: grid;
  gap: 2px;
}

.account-export-option__hint {
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .account-selection {
    animation: none;
  }

  .account-export-option {
    transition: opacity var(--ops-dur-fast) var(--ops-ease);
  }

  .account-export-option:hover {
    transform: none;
    box-shadow: none;
  }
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

/* 余额读数：只强调金额本身，支付密码状态用次要文字。 */
.account-balance {
  padding: 18px 20px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass);
}

.account-balance__amount {
  margin: 0;
  color: var(--ops-ink);
  font-size: 32px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.account-balance__symbol {
  margin-right: 4px;
  color: var(--ops-muted);
  font-size: 18px;
  font-weight: 500;
}

.account-balance__meta {
  margin: 6px 0 0;
  color: var(--ops-muted);
  font-size: 13px;
}

.account-balance__hint {
  margin: 0;
  color: var(--ops-muted);
  font-size: 13px;
}

/* 流水对话框比其它角色对话框宽：一行要同时容纳类型、金额、时间与单号。 */
.account-balance-dialog {
  width: min(600px, calc(100vw - 24px));
}

.account-ledger {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}

.account-ledger__title {
  margin: 0;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.account-ledger__empty {
  margin: 0;
  padding: 20px 0;
  color: var(--ops-muted);
  font-size: 13px;
  text-align: center;
}

/* 流水在本区内滚动，避免记录变多后把对话框按钮顶出视口。 */
.account-ledger__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: min(320px, 42vh);
  margin: 0;
  padding: 2px;
  overflow-y: auto;
  list-style: none;
}

.account-ledger__row {
  padding: 10px 12px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass);
  transition:
    transform var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease);
}

.account-ledger__row:hover {
  transform: translateY(-1px);
  box-shadow: var(--ops-shadow-hover);
}

.account-ledger__main {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.account-ledger__type {
  padding: 2px 8px;
  border-radius: var(--ops-radius-pill);
  background: var(--ops-surface-sunken);
  color: var(--ops-muted);
  font-size: 12px;
}

.account-ledger__amount {
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.account-ledger__amount--in {
  color: var(--ops-success);
}

.account-ledger__amount--out {
  color: var(--ops-danger);
}

.account-ledger__meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 4px;
  color: var(--ops-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.account-ledger__remark {
  margin: 2px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.account-ledger__more {
  display: flex;
  justify-content: center;
}

@media (prefers-reduced-motion: reduce) {
  .account-ledger__row {
    transition: opacity var(--ops-dur-fast) var(--ops-ease);
  }

  .account-ledger__row:hover {
    transform: none;
    box-shadow: none;
  }
}

/* 处置前事实核对：当前昵称与系统新名上下对齐，长昵称换行不溢出错行。 */
.account-nickname-facts {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 12px 14px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface-sunken);
}

.account-nickname-facts > div {
  display: flex;
  gap: 12px;
  font-size: 13px;
  line-height: 1.6;
}

.account-nickname-facts dt {
  flex: 0 0 64px;
  color: var(--ops-muted);
}

.account-nickname-facts dd {
  margin: 0;
  color: var(--ops-ink);
  overflow-wrap: anywhere;
}

/* 处置结果卡：新昵称是管理员唯一需要带走的信息，单独放大展示。 */
.account-nickname-result {
  display: grid;
  gap: 4px;
  padding: 16px;
  border: 1px solid var(--ops-success-line);
  border-radius: var(--ops-radius-card);
  background: var(--ops-success-soft);
}

.account-nickname-result__label {
  margin: 0;
  color: var(--ops-muted);
  font-size: 12px;
}

.account-nickname-result__value {
  margin: 0 0 4px;
  color: var(--ops-ink);
  font-size: 18px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.account-nickname-result__meta {
  margin: 0;
  color: var(--ops-muted);
  font-size: 13px;
  line-height: 1.6;
}

/* 开通链接：完整展示并允许选中，链接过长时强制换行，不裁掉凭据。 */
.account-invite-link {
  margin: 0;
  padding: 12px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  color: var(--ops-ink);
  background: var(--ops-surface-sunken);
  font-size: 12px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  user-select: all;
}

.account-invite-hint {
  margin: 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
}

.account-role-dialog {
  /* 内边距由 .ops-dialog__form 统一提供，这里只放宽宽度，避免叠成 48px。 */
  width: min(480px, calc(100vw - 24px));
}

/*
 * 含下拉 / 日期面板的账号对话框再放宽一档：角色名与时间面板需要横向空间，
 * 与全局浮层宿主对话框（700px）相比仍保持窄面板的观感。
 */
.account-role-dialog.ops-dialog--float-host {
  width: min(560px, calc(100vw - 24px));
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

/*
 * 展开期间触发器保持点亮：底色转浅蜜色、图标转主色并旋转 90°。
 * 旋转用回弹曲线，和面板同一节奏收尾；收起后自动回正。
 */
.account-menu__trigger[aria-expanded='true'] {
  color: var(--ops-primary);
  background: var(--ops-honey-soft);
}

.account-menu__dots {
  width: 18px;
  height: 18px;
  fill: currentcolor;
  /* 与面板展开同长，图标旋转和浮层落位同时收尾。 */
  transition: transform var(--ops-dur-float) var(--ops-ease-pop);
}

.account-menu__trigger[aria-expanded='true'] .account-menu__dots {
  transform: rotate(90deg);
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
 * 底色用 86% 的 --ops-glass-float、边框换成深色低透明：
 * 既压得住下方的行文字，又能透出底图色带的走向。
 */
.account-menu {
  position: fixed;
  z-index: 70;
  /* 网格布局让图标、文字和分隔线共用一条 2px 的呼吸间距。 */
  display: grid;
  gap: 2px;
  padding: 6px;
  border: 1px solid var(--ops-glass-float-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-glass-float);
  /* 顶部内高光补出玻璃厚度；深色边框负责在白色行上划出边界。 */
  box-shadow: var(--ops-glass-highlight), var(--ops-shadow-float);
  backdrop-filter: saturate(180%) blur(28px);
  -webkit-backdrop-filter: saturate(180%) blur(28px);
  /* 缩放起点由 --menu-origin 决定：向下展开贴右上角，向上展开贴右下角。 */
  transform-origin: var(--menu-origin, top right);
  /*
   * 展开用 360ms 回弹曲线，收起由 leave-active 压到 200ms；
   * 阴影同步从贴地档涨到浮层档，伴随缩放产生「浮起来」的层次感。
   */
  transition:
    opacity var(--ops-dur-slow) var(--ops-ease),
    transform var(--ops-dur-float) var(--ops-ease-pop),
    box-shadow var(--ops-dur-float) var(--ops-ease);
}

/*
 * 进场起点与收起终点：缩到 0.86 并朝触发器方向偏移 10px，
 * 回弹曲线在落位前会轻微越过 1 再收回，形成「弹到位」的收尾。
 */
.account-menu-enter-from,
.account-menu-leave-to {
  opacity: 0;
  transform: translateY(var(--menu-shift, -10px)) scale(0.86);
  /* 进场时阴影从贴地档开始，内高光始终保留，避免落位瞬间亮线闪一下。 */
  box-shadow: var(--ops-glass-highlight), var(--ops-shadow-panel);
}

/* 收起比展开快一档，并立即停止命中测试，避免 200ms 残影挡住下面的行。 */
.account-menu-leave-active {
  pointer-events: none;
  transition-duration: var(--ops-dur-base);
  transition-timing-function: var(--ops-ease);
}

/*
 * 菜单项逐条入场：每项 200ms 上移淡入，彼此错开 18ms。
 * 最后一项在 200 + 8×18 = 344ms 内收完，早于面板的 360ms 结束，
 * Vue 移除 enter 类时不会有未完成的子动画被截断。
 */
.account-menu-enter-active > * {
  animation: account-menu-item-in var(--ops-dur-base) var(--ops-ease) both;
}

.account-menu-enter-active > :nth-child(1) {
  animation-delay: 0ms;
}

.account-menu-enter-active > :nth-child(2) {
  animation-delay: 18ms;
}

.account-menu-enter-active > :nth-child(3) {
  animation-delay: 36ms;
}

.account-menu-enter-active > :nth-child(4) {
  animation-delay: 54ms;
}

.account-menu-enter-active > :nth-child(5) {
  animation-delay: 72ms;
}

.account-menu-enter-active > :nth-child(6) {
  animation-delay: 90ms;
}

.account-menu-enter-active > :nth-child(7) {
  animation-delay: 108ms;
}

.account-menu-enter-active > :nth-child(8) {
  animation-delay: 126ms;
}

.account-menu-enter-active > :nth-child(9) {
  animation-delay: 144ms;
}

@keyframes account-menu-item-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

.account-menu__item {
  display: flex;
  width: 100%;
  min-height: 36px;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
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
    background-color var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

/*
 * 行首图标统一描边风格：16px、1.6px 线宽，平时压到 66% 不抢文字，
 * 悬停或键盘聚焦时升到 100%，配合整行的底色变化形成指向反馈。
 */
.account-menu__icon {
  width: 16px;
  height: 16px;
  flex: none;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0.66;
  transition: opacity var(--ops-dur-fast) var(--ops-ease);
}

.account-menu__item:not(:disabled):hover .account-menu__icon,
.account-menu__item:not(:disabled):focus-visible .account-menu__icon {
  opacity: 1;
}

.account-menu__label {
  flex: 1;
  min-width: 0;
}

/* 悬停时整项向右让出 2px，配合底色变化形成「被指向」的反馈。 */
.account-menu__item:not(:disabled):hover {
  color: var(--ops-primary);
  background: var(--ops-honey-soft);
  transform: translateX(2px);
}

/* 按下时在悬停位移基础上轻微回缩；只动 transform，不改变布局。 */
.account-menu__item:not(:disabled):active {
  transform: translateX(2px) scale(0.98);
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
  margin: 3px 8px;
  /* 浮层底色接近纯白，分隔线用常规边框色；再用软边框会完全看不见。 */
  background: var(--ops-border);
}

/* 减少动态：概览卡悬停不再上浮，只保留阴影变化。 */
@media (prefers-reduced-motion: reduce) {
  .account-stat:hover {
    transform: none;
  }
}

/*
 * 减少动态：浮层只保留透明度切换，去掉位移、缩放、逐条入场与阴影变化；
 * 菜单项的悬停位移、按压缩放和触发图标旋转同样关闭，
 * 避免前庭敏感用户看到持续形变。
 */
@media (prefers-reduced-motion: reduce) {
  .account-menu {
    transition: opacity var(--ops-dur-base) var(--ops-ease);
  }

  .account-menu-enter-from,
  .account-menu-leave-to {
    transform: none;
    box-shadow: var(--ops-glass-highlight), var(--ops-shadow-float);
  }

  .account-menu-enter-active > * {
    animation: none;
  }

  .account-menu__item:not(:disabled):hover,
  .account-menu__item:not(:disabled):active {
    transform: none;
  }

  .account-menu__dots {
    transition: none;
  }

  .account-menu__trigger[aria-expanded='true'] .account-menu__dots {
    transform: none;
  }
}
</style>
