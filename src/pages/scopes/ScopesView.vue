<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">授权与边界</p>
        <h1 id="page-title">管理范围</h1>
        <p class="ops-page-lead">{{ scopeLead }}</p>
      </div>
      <BaseButton
        variant="neutral"
        :loading="restaurantLoading && windowLoading"
        @click="reloadReferences"
      >
        刷新范围选项
      </BaseButton>
    </section>

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <div class="scope-layout">
      <section class="ops-panel scope-candidates" aria-label="候选账号">
        <div class="ops-list-toolbar scope-candidates__toolbar">
          <form class="ops-search" @submit.prevent="searchCandidates">
            <span class="ops-visually-hidden">按用户名、邮箱或用户号检索候选账号</span>
            <span class="ops-search__mark" aria-hidden="true"></span>
            <input
              v-model="keyword"
              type="search"
              placeholder="用户名、邮箱或用户号"
              autocomplete="off"
            />
            <button v-if="keyword" type="button" class="ops-search__clear" @click="clearKeyword">
              清除
            </button>
          </form>
          <BaseButton type="submit" :disabled="candidateLoading" @click="searchCandidates">
            检索
          </BaseButton>
        </div>

        <p class="scope-hint">{{ candidateLead }}</p>

        <div v-if="candidateError" class="scope-state scope-state--error" role="alert">
          <p>{{ candidateError }}</p>
          <BaseButton variant="neutral" @click="searchCandidates">重新检索</BaseButton>
        </div>
        <p v-else-if="candidateLoading" class="scope-state" role="status">正在检索候选账号…</p>
        <p v-else-if="candidates.length === 0" class="scope-state">
          没有匹配的候选账号。可直接在下方输入用户 UUID 打开。
        </p>
        <template v-else>
          <ul class="scope-candidate-list" aria-label="候选账号列表">
            <li v-for="candidate in candidates" :key="candidate.userUuid">
              <button
                type="button"
                class="scope-candidate"
                :class="{ 'is-selected': candidate.userUuid === selectedUuid }"
                @click="selectCandidate(candidate)"
              >
                <span class="scope-candidate__name">{{ candidate.username }}</span>
                <span class="scope-candidate__meta">
                  {{ roleLabel(candidate.roleCode) }} · {{ candidate.userNo }}
                </span>
              </button>
            </li>
          </ul>
          <div v-if="candidateHasMore" class="scope-more">
            <BaseButton
              variant="neutral"
              :loading="candidateLoadingMore"
              :disabled="candidateLoadingMore"
              @click="loadMoreCandidates"
            >
              加载更多
            </BaseButton>
          </div>
        </template>

        <form class="scope-uuid" @submit.prevent="openByUuid">
          <label class="scope-uuid__label" for="scope-uuid">直接按用户 UUID 打开</label>
          <div class="scope-uuid__row">
            <input
              id="scope-uuid"
              v-model="uuidInput"
              class="ops-input"
              placeholder="例如 3f2b8c1e-..."
              autocomplete="off"
            />
            <BaseButton type="submit" variant="neutral" :disabled="scopeLoading">打开</BaseButton>
          </div>
          <p v-if="uuidError" class="ops-field__error" role="alert">{{ uuidError }}</p>
          <p class="scope-hint">
            用于候选检索尚未覆盖的新员工；顾客和系统管理员不能持有管理范围，保存时服务端会拒绝。
          </p>
        </form>
      </section>

      <section class="ops-panel scope-editor" aria-label="管理范围编辑">
        <div v-if="!selectedUuid" class="scope-state scope-state--empty">
          <h2>先选择一个账号</h2>
          <p>从左侧检索结果选择，或直接输入用户 UUID。选中后可查看、覆盖或撤销其管理范围。</p>
        </div>

        <template v-else>
          <header class="scope-editor__head">
            <div>
              <p class="ops-kicker">当前账号</p>
              <h2>{{ selectedLabel }}</h2>
              <p class="scope-editor__meta">{{ selectedMeta }}</p>
            </div>
            <BaseButton variant="quiet" :disabled="scopeLoading" @click="clearSelection">
              关闭
            </BaseButton>
          </header>

          <div v-if="scopeLoading" class="scope-state" role="status">正在读取管理范围…</div>
          <div v-else-if="scopeError" class="scope-state scope-state--error" role="alert">
            <p>{{ scopeError }}</p>
            <BaseButton variant="neutral" @click="reloadScopes">重新加载</BaseButton>
          </div>
          <template v-else>
            <section class="scope-block" aria-labelledby="current-scope-title">
              <div class="scope-block__head">
                <h3 id="current-scope-title">当前范围</h3>
                <span class="scope-block__count">{{ draftScopes.length }} 项</span>
              </div>
              <p v-if="draftScopes.length === 0" class="scope-state">
                该账号尚未持有任何管理范围，只能按角色访问“本人数据”能力。
              </p>
              <ul v-else class="scope-chip-list">
                <li v-for="scope in draftScopes" :key="scopeKey(scope)" class="scope-chip">
                  <span class="scope-chip__type">{{ scopeTypeLabel(scope.scopeType) }}</span>
                  <span class="scope-chip__value">{{ scopeRefLabel(scope) }}</span>
                  <button
                    type="button"
                    class="scope-chip__remove"
                    :disabled="saveBusy"
                    :aria-label="`移除 ${scopeTypeLabel(scope.scopeType)} ${scopeRefLabel(scope)}`"
                    @click="removeDraftScope(scope)"
                  >
                    移除
                  </button>
                </li>
              </ul>
            </section>

            <section class="scope-block" aria-labelledby="add-scope-title">
              <div class="scope-block__head">
                <h3 id="add-scope-title">添加范围</h3>
                <span class="scope-block__hint">保存后整体覆盖</span>
              </div>

              <div class="scope-add-grid">
                <FormField id="scope-type" label="范围类型" required>
                  <select
                    id="scope-type"
                    v-model="draftType"
                    class="ops-input"
                    :disabled="saveBusy"
                    @change="onTypeChange"
                  >
                    <option
                      v-for="option in scopeTypeOptions"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ option.label }}
                    </option>
                  </select>
                </FormField>

                <FormField
                  v-if="draftType !== 'PLATFORM'"
                  id="scope-restaurant"
                  label="餐厅"
                  :description="restaurantHint"
                  required
                >
                  <select
                    id="scope-restaurant"
                    v-model.number="draftRestaurantId"
                    class="ops-input"
                    :disabled="saveBusy || restaurants.length === 0"
                  >
                    <option :value="0">请选择餐厅</option>
                    <option
                      v-for="restaurant in restaurants"
                      :key="restaurant.restaurantId"
                      :value="restaurant.restaurantId"
                    >
                      {{ restaurant.restaurantName }}
                    </option>
                  </select>
                </FormField>

                <FormField
                  v-if="draftType === 'WINDOW'"
                  id="scope-window"
                  label="档口"
                  :description="windowHint"
                  required
                >
                  <select
                    id="scope-window"
                    v-model.number="draftWindowId"
                    class="ops-input"
                    :disabled="saveBusy || draftRestaurantId === 0"
                  >
                    <option :value="0">请选择档口</option>
                    <option
                      v-for="window in windowOptions"
                      :key="window.windowId"
                      :value="window.windowId"
                    >
                      {{ window.windowName }}
                    </option>
                  </select>
                </FormField>
              </div>

              <p v-if="addError" class="ops-field__error" role="alert">{{ addError }}</p>
              <p v-if="draftType === 'PLATFORM'" class="scope-hint scope-hint--warning">
                全平台范围可查看所有餐厅与档口，是授权链的根；只应授予明确需要跨餐厅管理的总经理。
              </p>

              <div class="scope-add-actions">
                <BaseButton variant="neutral" :disabled="saveBusy" @click="addDraftScope"
                  >添加</BaseButton
                >
              </div>
            </section>

            <p v-if="restaurantError || windowError" class="ops-inline-note" role="alert">
              {{ restaurantError || windowError }}
            </p>

            <footer class="scope-editor__footer">
              <span class="scope-dirty" :class="{ 'is-dirty': dirty }">
                {{ dirty ? '有未保存的范围变更' : '范围与服务端一致' }}
              </span>
              <div class="scope-editor__actions">
                <BaseButton
                  variant="neutral"
                  :disabled="!dirty || saveBusy"
                  @click="discardChanges"
                >
                  放弃修改
                </BaseButton>
                <BaseButton :loading="saveBusy" :disabled="!dirty || saveBusy" @click="saveScopes">
                  保存范围
                </BaseButton>
              </div>
            </footer>
            <p class="scope-hint">
              保存是覆盖式写入：请求中的列表就是该账号最终持有的全部范围。撤销范围同样通过移除后保存完成。
            </p>
          </template>
        </template>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  listScopeCandidates,
  listUserScopes,
  replaceUserScopes,
  type AdminUserSummary,
  type ScopeSaveItem,
  type ScopeType,
  type UserScope,
} from '../../api/accounts.ts'
import { listWindows, type WindowAdmin } from '../../api/catalog.ts'
import { describeApiError } from '../../api/http.ts'
import { listBrowseWindows, type BrowseWindow } from '../../api/reviews.ts'
import { listRestaurants, type RestaurantAdmin } from '../../api/restaurants.ts'
import { notify } from '../../admin/feedback.ts'
import { useAuthStore } from '../../stores/auth.ts'
import BaseButton from '../../components/BaseButton.vue'
import FormField from '../../components/FormField.vue'

/**
 * 管理范围授予页（餐厅经理、总经理）。
 *
 * 职责：检索候选账号或直接输入 UUID，查看其当前范围，并通过覆盖式保存添加或撤销范围。
 * 边界：经理只能选择本餐厅及其档口，总经理可选择全平台、任意餐厅或档口；服务端会逐项
 * 复核操作者范围并拒绝越权。页面不修改角色，也不展示订单等业务数据。
 */
const auth = useAuthStore()
/** 总经理可使用全平台范围；经理只能使用餐厅与档口范围。 */
const isGeneralManager = computed(() => auth.profile?.roleCode === 'GENERAL_MANAGER')

const scopeLead = computed(() =>
  isGeneralManager.value
    ? '总经理可授予全平台、任意餐厅或档口的管理范围。保存是覆盖式写入，请先确认账号当前范围。'
    : '餐厅经理只能授予本餐厅及其下属档口的管理范围。保存是覆盖式写入，超出自身范围的条目会被服务端拒绝。',
)

const keyword = ref('')
const candidates = ref<AdminUserSummary[]>([])
const candidateLoading = ref(false)
const candidateLoadingMore = ref(false)
const candidateError = ref('')
const candidateCursor = ref<string | null>(null)
const candidateHasMore = ref(false)

const candidateLead = computed(() =>
  isGeneralManager.value
    ? '只显示可持有管理范围的业务角色：档口负责人、餐厅经理、总经理；结果按账号创建顺序倒序分页。'
    : '只显示已在本餐厅或其档口范围内、且可持有管理范围的业务角色；新员工首次授权请由总经理完成。',
)

const uuidInput = ref('')
const uuidError = ref('')
const selectedUuid = ref('')
const selectedLabel = ref('')
const selectedMeta = ref('')

const savedScopes = ref<UserScope[]>([])
const draftScopes = ref<UserScope[]>([])
const scopeLoading = ref(false)
const scopeError = ref('')
const saveBusy = ref(false)
const actionError = ref('')

const draftType = ref<ScopeType>('RESTAURANT')
const draftRestaurantId = ref(0)
const draftWindowId = ref(0)
const addError = ref('')

const restaurants = ref<RestaurantAdmin[]>([])
const restaurantLoading = ref(false)
const restaurantError = ref('')
const windows = ref<Array<Pick<WindowAdmin, 'windowId' | 'windowName' | 'restaurantId'>>>([])
const windowLoading = ref(false)
const windowError = ref('')

/** 总经理不能访问档口管理接口，改用顾客侧启用档口列表；经理使用自己的管理列表。 */
const scopeTypeOptions = computed<ReadonlyArray<{ value: ScopeType; label: string }>>(() =>
  isGeneralManager.value
    ? [
        { value: 'PLATFORM', label: '全平台' },
        { value: 'RESTAURANT', label: '餐厅' },
        { value: 'WINDOW', label: '档口' },
      ]
    : [
        { value: 'RESTAURANT', label: '餐厅' },
        { value: 'WINDOW', label: '档口' },
      ],
)

const restaurantHint = computed(() =>
  isGeneralManager.value ? '可选择全平台任意餐厅。' : '只列出当前账号范围内的餐厅。',
)

const windowHint = computed(() =>
  isGeneralManager.value
    ? '可选启用中的档口；停用档口请由系统管理员确认后再授权。'
    : '只列出当前账号范围内的档口。',
)

/** 当前选中餐厅下的档口选项。 */
const windowOptions = computed(() =>
  windows.value.filter((window) => window.restaurantId === draftRestaurantId.value),
)

/** 草稿与已保存范围是否不同；按类型与引用值比较，不依赖顺序。 */
const dirty = computed(() => scopeKeySet(draftScopes.value) !== scopeKeySet(savedScopes.value))

onMounted(() => {
  void reloadReferences()
  void searchCandidates()
})

/** 归一化范围集合为可比较字符串。 */
function scopeKeySet(scopes: UserScope[]): string {
  return scopes
    .map((scope) => `${scope.scopeType}:${scope.scopeRef}`)
    .sort()
    .join('|')
}

/** 读取餐厅与档口选项；两者互不阻断，失败时仍可查看已有范围。 */
async function reloadReferences(): Promise<void> {
  await Promise.all([loadRestaurants(), loadWindows()])
}

/** 读取当前账号可见的餐厅。 */
async function loadRestaurants(): Promise<void> {
  restaurantLoading.value = true
  restaurantError.value = ''
  try {
    restaurants.value = await listRestaurants()
  } catch (error) {
    restaurants.value = []
    restaurantError.value = describeApiError(error, '餐厅列表读取失败，暂时无法添加餐厅范围。', {
      forbidden: '当前账号没有读取餐厅列表的权限。',
    })
  } finally {
    restaurantLoading.value = false
  }
}

/**
 * 读取档口选项：经理走管理接口，总经理走顾客侧启用档口接口。
 *
 * 总经理没有档口管理接口的读权限，后端已对启用档口只读入口显式放行总经理；
 * 因此这里只依赖该接口返回的启用档口，不自行放宽权限。
 */
async function loadWindows(): Promise<void> {
  windowLoading.value = true
  windowError.value = ''
  try {
    if (isGeneralManager.value) {
      const browse: BrowseWindow[] = await listBrowseWindows()
      windows.value = browse.map((window) => ({
        windowId: window.windowId,
        windowName: window.windowName,
        restaurantId: window.restaurantId,
      }))
    } else {
      const admin: WindowAdmin[] = await listWindows()
      windows.value = admin.map((window) => ({
        windowId: window.windowId,
        windowName: window.windowName,
        restaurantId: window.restaurantId,
      }))
    }
  } catch (error) {
    windows.value = []
    windowError.value = describeApiError(error, '档口列表读取失败，暂时无法添加档口范围。', {
      forbidden: '当前账号没有读取档口列表的权限。',
    })
  } finally {
    windowLoading.value = false
  }
}

/** 检索候选账号第一页。 */
async function searchCandidates(): Promise<void> {
  candidateLoading.value = true
  candidateError.value = ''
  candidateCursor.value = null
  candidateHasMore.value = false
  try {
    const page = await listScopeCandidates({ keyword: keyword.value.trim() || undefined })
    candidates.value = page.items
    candidateCursor.value = page.nextCursor
    candidateHasMore.value = page.hasMore
  } catch (error) {
    candidateError.value = describeApiError(error, '候选账号检索失败，请稍后重试。', {
      forbidden: '当前账号没有检索候选账号的权限。',
    })
  } finally {
    candidateLoading.value = false
  }
}

/** 清空关键词后重新检索。 */
function clearKeyword(): void {
  keyword.value = ''
  void searchCandidates()
}

/** 追加下一页候选账号。 */
async function loadMoreCandidates(): Promise<void> {
  if (!candidateHasMore.value || candidateLoadingMore.value || candidateCursor.value === null) {
    return
  }
  candidateLoadingMore.value = true
  try {
    const page = await listScopeCandidates({
      keyword: keyword.value.trim() || undefined,
      cursor: candidateCursor.value,
    })
    candidates.value = [...candidates.value, ...page.items]
    candidateCursor.value = page.nextCursor
    candidateHasMore.value = page.hasMore
  } catch (error) {
    actionError.value = describeApiError(error, '加载更多候选账号失败，请重新检索。')
  } finally {
    candidateLoadingMore.value = false
  }
}

/** 选择一个候选账号并读取其范围。 */
function selectCandidate(candidate: AdminUserSummary): void {
  selectedUuid.value = candidate.userUuid
  selectedLabel.value = candidate.username
  selectedMeta.value = `${roleLabel(candidate.roleCode)} · 用户号 ${candidate.userNo}`
  void reloadScopes()
}

/** 按 UUID 直接打开；仅做格式校验，是否存在交给服务端判断。 */
function openByUuid(): void {
  const uuid = uuidInput.value.trim()
  uuidError.value = ''
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)) {
    uuidError.value = '请输入标准的用户 UUID（36 位，含连字符）。'
    return
  }
  selectedUuid.value = uuid
  selectedLabel.value = '直接输入的用户'
  selectedMeta.value = uuid
  void reloadScopes()
}

/** 清空当前选择，避免误操作到上一个账号。 */
function clearSelection(): void {
  selectedUuid.value = ''
  selectedLabel.value = ''
  selectedMeta.value = ''
  savedScopes.value = []
  draftScopes.value = []
  scopeError.value = ''
  addError.value = ''
}

/** 读取当前账号的范围并初始化草稿。 */
async function reloadScopes(): Promise<void> {
  if (!selectedUuid.value) return
  scopeLoading.value = true
  scopeError.value = ''
  addError.value = ''
  try {
    const scopes = await listUserScopes(selectedUuid.value)
    savedScopes.value = scopes
    draftScopes.value = scopes.map((scope) => ({ ...scope }))
  } catch (error) {
    scopeError.value = describeApiError(error, '管理范围读取失败，请稍后重试。', {
      forbidden: '当前账号没有查看该用户管理范围的权限。',
      notFound: '用户不存在或已停用，请重新检索。',
    })
  } finally {
    scopeLoading.value = false
  }
}

/** 切换范围类型时重置下级选择，避免保留不相关的餐厅或档口。 */
function onTypeChange(): void {
  addError.value = ''
  draftWindowId.value = 0
  if (draftType.value === 'PLATFORM') {
    draftRestaurantId.value = 0
  }
}

/** 把当前选择加入草稿；重复范围直接提示，不发送请求。 */
function addDraftScope(): void {
  addError.value = ''
  let candidate: UserScope
  if (draftType.value === 'PLATFORM') {
    candidate = { scopeId: 0, scopeType: 'PLATFORM', scopeRef: 0 }
  } else if (draftType.value === 'RESTAURANT') {
    if (draftRestaurantId.value === 0) {
      addError.value = '请选择餐厅。'
      return
    }
    candidate = { scopeId: 0, scopeType: 'RESTAURANT', scopeRef: draftRestaurantId.value }
  } else {
    if (draftRestaurantId.value === 0) {
      addError.value = '请选择餐厅。'
      return
    }
    if (draftWindowId.value === 0) {
      addError.value = '请选择档口。'
      return
    }
    candidate = { scopeId: 0, scopeType: 'WINDOW', scopeRef: draftWindowId.value }
  }

  const key = `${candidate.scopeType}:${candidate.scopeRef}`
  if (draftScopes.value.some((scope) => `${scope.scopeType}:${scope.scopeRef}` === key)) {
    addError.value = '该范围已在列表中。'
    return
  }
  draftScopes.value = [...draftScopes.value, candidate]
}

/** 从草稿移除一条范围，保存后才会真正撤销。 */
function removeDraftScope(target: UserScope): void {
  draftScopes.value = draftScopes.value.filter(
    (scope) => `${scope.scopeType}:${scope.scopeRef}` !== `${target.scopeType}:${target.scopeRef}`,
  )
  addError.value = ''
}

/** 放弃未保存修改，恢复服务端已保存范围。 */
function discardChanges(): void {
  draftScopes.value = savedScopes.value.map((scope) => ({ ...scope }))
  addError.value = ''
}

/** 覆盖式保存草稿；成功后以服务端返回为准。 */
async function saveScopes(): Promise<void> {
  if (!selectedUuid.value || saveBusy.value || !dirty.value) return
  saveBusy.value = true
  actionError.value = ''
  try {
    const payload: ScopeSaveItem[] = draftScopes.value.map((scope) => ({
      scopeType: scope.scopeType as ScopeType,
      scopeRef: scope.scopeType === 'PLATFORM' ? null : scope.scopeRef,
    }))
    const saved = await replaceUserScopes(selectedUuid.value, payload)
    savedScopes.value = saved
    draftScopes.value = saved.map((scope) => ({ ...scope }))
    notify('管理范围已保存，目标账号的权限缓存已失效。')
  } catch (error) {
    actionError.value = describeApiError(error, '管理范围保存失败，请检查条目后重试。', {
      forbidden: '存在超出自身范围或对本人的授权，服务端已拒绝。',
      notFound: '用户不存在或已停用，请重新检索。',
      conflict: '范围已变化，请重新加载后再保存。',
    })
  } finally {
    saveBusy.value = false
  }
}

/** 范围类型中文名。 */
function scopeTypeLabel(scopeType: string): string {
  if (scopeType === 'PLATFORM') return '全平台'
  if (scopeType === 'RESTAURANT') return '餐厅'
  if (scopeType === 'WINDOW') return '档口'
  return scopeType
}

/** 范围引用展示名；找不到名称时退回编号，避免伪造数据。 */
function scopeRefLabel(scope: UserScope): string {
  if (scope.scopeType === 'PLATFORM') return '全部餐厅与档口'
  if (scope.scopeType === 'RESTAURANT') {
    return (
      restaurants.value.find((item) => item.restaurantId === scope.scopeRef)?.restaurantName ??
      `餐厅 #${scope.scopeRef}`
    )
  }
  if (scope.scopeType === 'WINDOW') {
    return (
      windows.value.find((item) => item.windowId === scope.scopeRef)?.windowName ??
      `档口 #${scope.scopeRef}`
    )
  }
  return `#${scope.scopeRef}`
}

/** 草稿条目唯一键，供列表渲染使用。 */
function scopeKey(scope: UserScope): string {
  return `${scope.scopeType}:${scope.scopeRef}`
}

/** 角色中文名；未知角色原样展示。 */
function roleLabel(roleCode: string): string {
  const labels: Record<string, string> = {
    CUSTOMER: '顾客',
    STALL_MANAGER: '档口负责人',
    RESTAURANT_MANAGER: '餐厅经理',
    GENERAL_MANAGER: '总经理',
    SYSTEM_ADMIN: '系统管理员',
  }
  return labels[roleCode] ?? roleCode
}
</script>

<style scoped>
/*
 * 管理范围页：左侧候选检索、右侧范围编辑，两列在窄屏自动堆叠。
 * 范围条目使用可移除的胶囊行，保存按钮与脏状态固定在同一底栏，避免误存。
 */
.scope-layout {
  display: grid;
  grid-template-columns: minmax(260px, 0.9fr) minmax(0, 1.4fr);
  gap: 16px;
  align-items: start;
}

.scope-candidates,
.scope-editor {
  padding: 18px 20px;
}

.scope-candidates__toolbar {
  flex-wrap: wrap;
}

.scope-hint {
  margin: 8px 0 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
}

.scope-hint--warning {
  color: var(--ops-danger);
}

.scope-state {
  margin: 12px 0;
  color: var(--ops-muted);
  font-size: 13px;
  line-height: 1.7;
}

.scope-state--error {
  color: var(--ops-danger);
}

.scope-state--empty h2 {
  margin: 0 0 4px;
  color: var(--ops-ink);
  font-size: 15px;
}

.scope-candidate-list {
  display: grid;
  margin: 12px 0 0;
  padding: 0;
  gap: 6px;
  list-style: none;
  max-height: 360px;
  overflow: auto;
}

.scope-candidate {
  display: grid;
  width: 100%;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: var(--ops-radius-control);
  color: inherit;
  background: var(--ops-surface-sunken);
  text-align: left;
  cursor: pointer;
}

.scope-candidate:hover,
.scope-candidate.is-selected {
  border-color: var(--ops-primary);
}

.scope-candidate__name {
  color: var(--ops-ink);
  font-size: 13px;
  font-weight: 600;
}

.scope-candidate__meta {
  color: var(--ops-muted);
  font-size: 11px;
}

.scope-more {
  display: flex;
  justify-content: center;
  padding-top: 10px;
}

.scope-uuid {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--ops-border-soft);
}

.scope-uuid__label {
  color: var(--ops-ink);
  font-size: 12px;
  font-weight: 500;
}

.scope-uuid__row {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.scope-uuid__row .ops-input {
  min-width: 0;
  flex: 1;
}

.scope-editor__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--ops-border-soft);
}

.scope-editor__head h2 {
  margin: 2px 0 4px;
  color: var(--ops-ink);
  font-size: 17px;
}

.scope-editor__meta {
  margin: 0;
  color: var(--ops-muted);
  font-size: 12px;
}

.scope-block {
  margin-top: 18px;
}

.scope-block__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.scope-block__head h3 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.scope-block__count,
.scope-block__hint {
  color: var(--ops-muted);
  font-size: 12px;
}

.scope-chip-list {
  display: grid;
  margin: 0;
  padding: 0;
  gap: 6px;
  list-style: none;
}

.scope-chip {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-control);
}

.scope-chip__type {
  color: var(--ops-muted);
  font-size: 11px;
}

.scope-chip__value {
  color: var(--ops-ink);
  font-size: 13px;
}

.scope-chip__remove {
  padding: 4px 8px;
  border: 0;
  border-radius: var(--ops-radius-control);
  color: var(--ops-danger);
  background: transparent;
  font-size: 12px;
  cursor: pointer;
}

.scope-chip__remove:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.scope-add-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.scope-add-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.scope-editor__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--ops-border-soft);
}

.scope-dirty {
  color: var(--ops-muted);
  font-size: 12px;
}

.scope-dirty.is-dirty {
  color: var(--ops-danger);
  font-weight: 500;
}

.scope-editor__actions {
  display: flex;
  gap: 8px;
}

@media (max-width: 900px) {
  .scope-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .scope-add-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .scope-editor__footer {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
