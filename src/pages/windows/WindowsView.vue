<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">档口管理</h1>
      </div>
      <BaseButton v-if="canCreate" @click="openForm()">新建档口</BaseButton>
    </section>

    <!--
      概览卡：复用公共 .ops-stat-grid / .ops-stat-card。
      四个数值都由已加载的档口数组就地统计（列表接口无分页），不发额外请求；
      加载中或列表失败时显示占位符，避免把「尚未读到」显示成「0 个」。
    -->
    <section class="ops-stat-grid window-stats" aria-label="档口概览">
      <article
        v-for="(card, index) in statCards"
        :key="card.label"
        class="ops-stat-card ops-panel--rise"
        :style="{ '--i': index }"
      >
        <div class="ops-stat-card__head">
          <span class="ops-stat-card__label">{{ card.label }}</span>
          <span class="ops-stat-card__icon" aria-hidden="true">
            <svg viewBox="0 0 20 20">
              <path v-for="path in card.icon" :key="path" :d="path" />
            </svg>
          </span>
        </div>
        <strong class="ops-stat-card__value">{{ card.value }}</strong>
      </article>
    </section>

    <p v-if="restaurantsError" class="ops-inline-note" role="alert">
      {{ restaurantsError }}；已授权档口仍可查看和编辑。
      <BaseButton variant="quiet" @click="loadRecords">重试</BaseButton>
    </p>
    <p
      v-else-if="isRestaurantManager && restaurants.length === 0 && !loading && !loadError"
      class="ops-inline-note"
    >
      当前账号没有可选择的新建餐厅范围；仍可维护已授权的档口。
    </p>

    <section
      class="ops-panel ops-list-panel ops-panel--rise window-list"
      style="--i: 4"
      aria-label="档口列表"
    >
      <div class="ops-list-toolbar">
        <label class="ops-search">
          <span class="ops-visually-hidden">筛选档口</span>
          <span class="ops-search__mark" aria-hidden="true"></span>
          <input
            v-model="searchText"
            type="search"
            placeholder="按档口名称、编码或位置筛选"
            autocomplete="off"
          />
          <button v-if="searchText" type="button" class="ops-search__clear" @click="clearSearch">
            清除
          </button>
        </label>
        <span class="ops-list-count">{{ windows.length }} 个可见档口</span>
      </div>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="windows.length === 0"
        @retry="loadRecords"
      >
        <template #empty>
          <span class="ops-state-rule" aria-hidden="true"></span>
          <h2>当前范围内还没有档口</h2>
          <p>
            {{
              canCreate
                ? '你可以在所属餐厅下创建一个档口。'
                : '档口负责人只能管理服务端分配给自己的档口。'
            }}
          </p>
        </template>
        <div
          v-if="filteredWindows.length === 0 && windows.length > 0"
          class="ops-table-state"
          role="status"
        >
          <span class="ops-state-rule" aria-hidden="true"></span>
          <h2>没有匹配的档口</h2>
          <BaseButton variant="neutral" @click="clearSearch">清除筛选</BaseButton>
        </div>
        <div v-else class="ops-table-scroll" tabindex="0" aria-label="档口列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">档口</th>
                <th scope="col">所属餐厅</th>
                <th scope="col">启停状态</th>
                <th scope="col">营业状态</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in filteredWindows" :key="item.windowId">
                <th scope="row">
                  <span class="ops-table__primary">{{ item.windowName }}</span>
                  <span class="ops-table__secondary">{{ item.windowCode }}</span>
                </th>
                <td>
                  <!-- 餐厅名由档口列表直接带回；档口负责人没有餐厅接口权限，不能靠候选列表补。 -->
                  <span class="ops-table__primary">{{ item.restaurantName || '—' }}</span>
                  <span class="ops-table__secondary">ID {{ item.restaurantId }}</span>
                </td>
                <td>
                  <span
                    class="ops-status"
                    :class="item.status === 1 ? 'ops-status--active' : 'ops-status--inactive'"
                  >
                    <i aria-hidden="true"></i>{{ item.status === 1 ? '启用' : '停用' }}
                  </span>
                </td>
                <td>
                  <span
                    class="ops-status"
                    :class="item.isOpen === 1 ? 'ops-status--open' : 'ops-status--closed'"
                  >
                    <i aria-hidden="true"></i>{{ item.isOpen === 1 ? '营业中' : '休息中' }}
                  </span>
                </td>
                <td class="ops-table__actions">
                  <RouterLink
                    class="ops-inline-link ops-inline-link--primary"
                    :to="{ name: 'window-catalog', params: { windowId: item.windowId } }"
                  >
                    管理菜单
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M6 4l4 4-4 4" />
                    </svg>
                  </RouterLink>
                  <BaseButton variant="quiet" @click="openForm(item)">编辑</BaseButton>
                  <BaseButton v-if="item.status === 1" variant="danger" @click="askDisable(item)"
                    >停用</BaseButton
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>

    <dialog
      id="window-form-dialog"
      ref="formDialog"
      class="ops-dialog ops-dialog--float-host"
      @cancel="onFormCancel"
    >
      <form v-if="dialogsReady" class="ops-dialog__form" novalidate @submit.prevent="saveWindow">
        <div class="ops-dialog__header">
          <h2>{{ editingWindow ? '编辑档口资料' : '新建档口' }}</h2>
        </div>
        <p v-if="formError" class="ops-alert ops-alert--error" role="alert">{{ formError }}</p>
        <div class="ops-form-grid">
          <FormField
            v-if="!editingWindow"
            id="window-restaurantId"
            label="所属餐厅"
            :error="fieldErrors.restaurantId"
            required
          >
            <!--
              餐厅下拉改用组件库：null 表示未选择，直接作为占位状态，
              v-model 收到的是数字 id，与 form.restaurantId 的类型一致。
              append-to 指回对话框：showModal 的原生 dialog 位于顶层，
              挂到 body 的浮层会被遮住。
            -->
            <el-select
              id="window-restaurantId"
              v-model="form.restaurantId"
              class="window-dialog-select"
              append-to="#window-form-dialog"
              placeholder="请选择餐厅"
              :aria-invalid="!!fieldErrors.restaurantId"
              :aria-describedby="
                fieldErrors.restaurantId
                  ? 'window-restaurantId-hint window-restaurantId-error'
                  : 'window-restaurantId-hint'
              "
            >
              <el-option
                v-for="restaurant in restaurants"
                :key="restaurant.restaurantId"
                :value="restaurant.restaurantId"
                :label="`${restaurant.restaurantName} · ${restaurant.location}`"
              />
            </el-select>
          </FormField>
          <FormField
            id="window-windowCode"
            label="档口编码"
            :error="fieldErrors.windowCode"
            required
          >
            <input
              id="window-windowCode"
              ref="firstField"
              v-model="form.windowCode"
              class="ops-input"
              maxlength="32"
              :aria-invalid="!!fieldErrors.windowCode"
              :aria-describedby="fieldErrors.windowCode ? 'window-windowCode-error' : undefined"
            />
          </FormField>
          <FormField
            id="window-windowName"
            label="档口名称"
            :error="fieldErrors.windowName"
            required
          >
            <input
              id="window-windowName"
              v-model="form.windowName"
              class="ops-input"
              maxlength="64"
              :aria-invalid="!!fieldErrors.windowName"
              :aria-describedby="fieldErrors.windowName ? 'window-windowName-error' : undefined"
            />
          </FormField>
          <FormField
            id="window-location"
            label="档口位置"
            description="最长 255 个字符。"
            :error="fieldErrors.location"
          >
            <input
              id="window-location"
              v-model="form.location"
              class="ops-input"
              maxlength="255"
              :aria-invalid="!!fieldErrors.location"
              :aria-describedby="
                fieldErrors.location
                  ? 'window-location-hint window-location-error'
                  : 'window-location-hint'
              "
            />
          </FormField>
          <FormField
            id="window-sortOrder"
            label="展示排序"
            description="数值越小越靠前。"
            :error="fieldErrors.sortOrder"
          >
            <input
              id="window-sortOrder"
              v-model.number="form.sortOrder"
              class="ops-input"
              type="number"
              min="0"
              step="1"
              :aria-invalid="!!fieldErrors.sortOrder"
              :aria-describedby="
                fieldErrors.sortOrder
                  ? 'window-sortOrder-hint window-sortOrder-error'
                  : 'window-sortOrder-hint'
              "
            />
          </FormField>
          <FormField id="window-status" label="启停状态">
            <el-select
              id="window-status"
              v-model="form.status"
              class="window-dialog-select"
              append-to="#window-form-dialog"
            >
              <el-option :value="1" label="启用" />
              <el-option :value="0" label="停用" />
            </el-select>
          </FormField>
          <FormField id="window-isOpen" label="营业状态">
            <el-select
              id="window-isOpen"
              v-model="form.isOpen"
              class="window-dialog-select"
              append-to="#window-form-dialog"
            >
              <el-option :value="1" label="营业中" />
              <el-option :value="0" label="休息中" />
            </el-select>
          </FormField>
          <FormField id="window-description" label="档口简介" :error="fieldErrors.description">
            <textarea
              id="window-description"
              v-model="form.description"
              class="ops-input ops-textarea resize-none"
              maxlength="500"
              rows="3"
              :aria-invalid="!!fieldErrors.description"
              :aria-describedby="fieldErrors.description ? 'window-description-error' : undefined"
            ></textarea>
          </FormField>
        </div>
        <p v-if="editingWindow" class="ops-form-note">
          所属餐厅保持为当前值；档口图片请在“管理菜单”页面使用受控图片绑定流程更换。
        </p>
        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="formBusy" @click="formDialog?.close()"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="formBusy">{{
            editingWindow ? '保存更改' : '创建档口'
          }}</BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="confirmOpen"
      title="停用这个档口？"
      :description="disableDescription"
      confirm-label="确认停用档口"
      danger
      :loading="confirmBusy"
      :error="confirmError"
      @confirm="confirmDisable"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'
import { notify } from '../../admin/feedback.ts'
import {
  createWindow,
  disableWindow,
  listWindows,
  updateWindow,
  type WindowAdmin,
  type WindowSaveRequest,
} from '../../api/catalog.ts'
import { listRestaurants, type RestaurantAdmin } from '../../api/restaurants.ts'
import { describeApiError } from '../../api/http.ts'
import { useSearchQuery } from '../../admin/useSearchQuery.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 档口管理页：列出当前账号范围内的档口，并支持新建、编辑与停用。
 *
 * 职责：前端只负责展示、筛选与字段校验；可见范围与写权限由服务端根据角色和数据范围判定。
 * 关键约束：
 * - 列表接口返回数组且无分页字段，搜索仅在已返回数据内筛选，并同步到 URL 的 q 参数；
 * - 档口负责人不请求餐厅列表，只有餐厅经理需要选择餐厅归属；
 * - 并发加载用递增序号丢弃过期响应，避免旧请求覆盖新数据。
 */
const auth = useAuthStore()
/** 当前账号可见的档口列表。 */
const windows = ref<WindowAdmin[]>([])
/** 餐厅候选，仅餐厅经理加载，用于新建档口时选择归属。 */
const restaurants = ref<RestaurantAdmin[]>([])
/** 列表加载中标记，用于展示加载态。 */
const loading = ref(true)
/** 列表级错误文案；非空时展示重试入口。 */
const loadError = ref('')
/** 餐厅候选加载失败文案；只影响新建档口，不影响已加载的档口列表。 */
const restaurantsError = ref('')
/** 本地关键词与 URL 的 q 参数双向同步，刷新后仍保留筛选。 */
const { searchText } = useSearchQuery()
const formDialog = ref<HTMLDialogElement | null>(null)
const firstField = ref<HTMLInputElement | null>(null)
/** 表单提交进行中，用于禁用按钮并阻止关闭对话框。 */
const formBusy = ref(false)
/** 表单级错误文案。 */
const formError = ref('')
/** 字段级错误，键为表单字段名。 */
const fieldErrors = reactive<Record<string, string>>({})
/** 正在编辑的档口；null 表示新建模式。 */
const editingWindow = ref<WindowAdmin | null>(null)
const confirmOpen = ref(false)
const confirmBusy = ref(false)
const confirmError = ref('')
/** 等待确认停用的档口。 */
const pendingWindow = ref<WindowAdmin | null>(null)
/** 每次加载自增的序号，用于丢弃过期响应。 */
let loadSequence = 0

/** 只有餐厅经理可以新建档口；服务端仍会再次校验。 */
const isRestaurantManager = computed(() => auth.profile?.roleCode === 'RESTAURANT_MANAGER')
/** 新建入口还需要至少一个可选餐厅；候选加载失败时同样禁用，避免打开无法选择归属的空表单。 */
const canCreate = computed(
  () => isRestaurantManager.value && restaurants.value.length > 0 && !restaurantsError.value,
)
const form = reactive({
  restaurantId: null as number | null,
  windowCode: '',
  windowName: '',
  description: '',
  sortOrder: 0,
  location: '',
  status: 1,
  isOpen: 0,
})
const filteredWindows = computed(() => {
  const keyword = searchText.value.trim().toLocaleLowerCase()
  if (!keyword) return windows.value
  return windows.value.filter((item) =>
    [item.windowName, item.windowCode, item.location ?? ''].some((value) =>
      value.toLocaleLowerCase().includes(keyword),
    ),
  )
})
/*
 * 停用确认文案必须点明「学生端立刻消失，但进行中的订单还能推进」：
 * 服务端停用只置 status=0，不检查是否还有已支付/制作中/待取货的订单，
 * 店主如果不知道这一点，很容易关了门还有单没出。
 */
const disableDescription = computed(
  () =>
    '将停用“' +
    (pendingWindow.value?.windowName ?? '') +
    '”。停用后学生端立即不再展示该档口与菜单，但已支付、制作中、待取货的订单仍可在订单工作台推进与核销——请先确认没有还没出完的单。档口与菜单记录不会被删除，之后可重新启用。',
)

/**
 * 概览卡数据。
 *
 * 两个维度必须分开读：营业 / 休息来自 isOpen（当下是否接单），已停用来自 status（是否还可用），
 * 因此「营业中 + 休息中」等于档口总数，而已停用的档口可能同时计入休息中——这不是统计错误，
 * 把两列指标合并成一个判断反而会让运营看不出「停用但忘记改休息」这类脏数据。
 * 数值全部取自已加载列表，与工具条计数同源；加载中或失败时显示占位符。
 */
const statCards = computed(() => {
  const pending = loading.value || Boolean(loadError.value)
  const total = windows.value.length
  const open = windows.value.filter((item) => item.isOpen === 1).length
  const disabled = windows.value.filter((item) => item.status === 0).length
  return [
    {
      label: '档口总数',
      value: pending ? '—' : String(total),
      icon: ['M3 5.5h14v9H3Z', 'M7.5 5.5v9M12.5 5.5v9'],
    },
    {
      label: '营业中',
      value: pending ? '—' : String(open),
      icon: ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'M10 6.6V10l2.4 1.6'],
    },
    {
      label: '休息中',
      value: pending ? '—' : String(total - open),
      icon: ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'M8.4 7.6v4.8M11.6 7.6v4.8'],
    },
    {
      label: '已停用',
      value: pending ? '—' : String(disabled),
      icon: ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'M6.8 10h6.4'],
    },
  ]
})

/**
 * 加载档口列表与餐厅候选。
 *
 * 两次请求用 allSettled 分别结算：档口列表决定页面是否可用，餐厅候选只服务新建表单。
 * 若餐厅候选超时或返回 5xx，只禁用“新建档口”并给出局部提示，已加载的档口仍可查看、编辑和停用；
 * 反之档口列表失败才算整页失败，此时保留重试入口且不展示可能过期的餐厅候选。
 * 并发场景用递增序号丢弃过期响应，避免旧请求覆盖新数据。
 */
async function loadRecords(): Promise<void> {
  const currentSequence = ++loadSequence
  loading.value = true
  loadError.value = ''
  restaurantsError.value = ''
  const roleCode = auth.profile?.roleCode
  const [windowResult, restaurantResult] = await Promise.allSettled([
    listWindows(),
    roleCode === 'RESTAURANT_MANAGER' ? listRestaurants() : Promise.resolve([]),
  ])
  if (currentSequence !== loadSequence) return
  if (windowResult.status === 'fulfilled') {
    windows.value = windowResult.value
  } else {
    loadError.value = errorMessage(windowResult.reason, '档口列表加载失败，请重试。')
  }
  if (restaurantResult.status === 'fulfilled') {
    restaurants.value = restaurantResult.value
  } else {
    // 候选失败时清空旧数据，防止用上一次的餐厅列表创建出错归属的档口。
    restaurants.value = []
    if (roleCode === 'RESTAURANT_MANAGER') {
      restaurantsError.value = errorMessage(
        restaurantResult.reason,
        '暂时无法读取可选餐厅，新建档口已暂时不可用',
      )
    }
  }
  loading.value = false
}

/** 清除编辑错误并将表单初始化为新建或所选档口当前值。 */
async function openForm(record?: WindowAdmin): Promise<void> {
  editingWindow.value = record ?? null
  Object.assign(form, {
    restaurantId: record?.restaurantId ?? restaurants.value[0]?.restaurantId ?? null,
    windowCode: record?.windowCode ?? '',
    windowName: record?.windowName ?? '',
    description: record?.description ?? '',
    sortOrder: record?.sortOrder ?? 0,
    location: record?.location ?? '',
    status: record?.status ?? 1,
    isOpen: record?.isOpen ?? 0,
  })
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
  formError.value = ''
  await nextTick()
  if (!formDialog.value?.open) formDialog.value?.showModal()
  firstField.value?.focus()
}

/** 校验档口编码、名称、餐厅归属及数字范围，并聚焦首个错误字段。 */
function validateForm(): boolean {
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
  if (!editingWindow.value && !form.restaurantId) fieldErrors.restaurantId = '请选择所属餐厅。'
  if (!form.windowCode.trim()) fieldErrors.windowCode = '请输入档口编码。'
  else if (form.windowCode.trim().length > 32) fieldErrors.windowCode = '档口编码最多 32 个字符。'
  if (!form.windowName.trim()) fieldErrors.windowName = '请输入档口名称。'
  else if (form.windowName.trim().length > 64) fieldErrors.windowName = '档口名称最多 64 个字符。'
  if (form.description.length > 500) fieldErrors.description = '简介最多 500 个字符。'
  if (form.location.length > 255) fieldErrors.location = '位置最多 255 个字符。'
  if (!Number.isInteger(form.sortOrder) || form.sortOrder < 0) {
    fieldErrors.sortOrder = '排序值必须为大于或等于 0 的整数。'
  }
  const firstError = Object.keys(fieldErrors)[0]
  if (!firstError) return true
  formError.value = '请检查并修正表单中的字段。'
  document.getElementById('window-' + firstError)?.focus()
  return false
}

/** 通过后端创建或更新档口；成功后重载列表确认服务端最终状态。 */
async function saveWindow(): Promise<void> {
  // 显式忙碌守卫：避免 Enter 连按等绕过按钮禁用，重复创建或更新同一档口。
  if (formBusy.value) return
  if (!validateForm() || !form.restaurantId) return
  formBusy.value = true
  formError.value = ''
  const request: WindowSaveRequest = {
    restaurantId: editingWindow.value?.restaurantId ?? form.restaurantId,
    windowCode: form.windowCode.trim(),
    windowName: form.windowName.trim(),
    // 更新 DTO 将 null 解释为保留旧值；编辑时必须传空字符串才能清空简介。
    description: form.description.trim() || (editingWindow.value ? '' : null),
    sortOrder: form.sortOrder,
    location: form.location.trim() || null,
    imageUrl: editingWindow.value?.imageUrl ?? null,
    status: form.status,
    isOpen: form.isOpen,
  }

  try {
    if (editingWindow.value) {
      await updateWindow(editingWindow.value.windowId, request)
      notify('档口资料已保存。')
    } else {
      await createWindow(request)
      notify('档口已创建。')
    }
    formDialog.value?.close()
    await loadRecords()
  } catch (error) {
    formError.value = errorMessage(error, '保存档口失败，请稍后重试。')
  } finally {
    formBusy.value = false
  }
}

/** 提交期间阻止 Escape 关闭窗口，避免用户误以为请求已取消。 */
function onFormCancel(event: Event): void {
  if (formBusy.value) event.preventDefault()
}

/** 选择停用对象并显示其明确影响。 */
function askDisable(record: WindowAdmin): void {
  pendingWindow.value = record
  confirmError.value = ''
  confirmOpen.value = true
}

/** 服务端确认停用后刷新列表；失败时保留确认窗口和错误说明。 */
async function confirmDisable(): Promise<void> {
  if (!pendingWindow.value) return
  confirmBusy.value = true
  confirmError.value = ''
  try {
    await disableWindow(pendingWindow.value.windowId)
    notify('档口已停用。')
    confirmOpen.value = false
    pendingWindow.value = null
    await loadRecords()
  } catch (error) {
    confirmError.value = errorMessage(error, '停用档口失败，请稍后重试。')
  } finally {
    confirmBusy.value = false
  }
}

/** 统一错误文案；403 使用档口场景说明，其余复用请求层提示。 */
function errorMessage(error: unknown, fallback: string): string {
  return describeApiError(error, fallback, {
    forbidden: '当前账号无权执行此操作，或目标记录超出你的管理范围。',
  })
}

/** 清除本地筛选并将焦点留在搜索控件。 */
function clearSearch(): void {
  searchText.value = ''
}

/**
 * 对话框内容延后到页面挂载后再渲染。
 *
 * 下拉与日期浮层在控件挂载时就解析 append-to 选择器，而原生 dialog 的子节点
 * 先挂载、后插入文档：首帧渲染时 #window-form-dialog 还不在 document 中，
 * 解析失败会丢失浮层并报 teleport 目标错误。页面 mounted 时对话框已插入文档，
 * 此后渲染内部控件即可命中；对话框此时关闭，延后一个渲染周期不可见。
 */
const dialogsReady = ref(false)

onMounted(() => {
  // 先放开对话框内容：后续渲染的控件此时已能查到 append-to 目标。
  dialogsReady.value = true
  void loadRecords()
})
onBeforeUnmount(() => {
  loadSequence += 1
  formDialog.value?.close()
})
</script>

<style scoped>
/*
 * 档口页私有样式：概览卡与列表沿用公共 .ops-stat-grid / .ops-panel / .ops-list-* / .ops-table，
 * 这里只补本页特有的「管理菜单」行内跳转样式。颜色、圆角、阴影与时长全部引用 --ops-* 令牌。
 */
.window-stats {
  margin-top: 0;
  margin-bottom: 16px;
}

/* 对话框内下拉撑满栅格单元，与相邻输入框同宽。 */
.window-dialog-select {
  width: 100%;
}

.window-list {
  margin-top: 0;
}

/*
 * 「管理菜单」是档口行的主操作：给它一层薄玻璃底与描边，和“编辑/停用”的按钮层级区分，
 * 但不使用实心主色，避免每行都出现高饱和色块把表格压乱。
 */
.ops-inline-link {
  display: inline-flex;
  min-height: 32px;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: var(--ops-radius-control);
  color: var(--ops-primary);
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease),
    transform var(--ops-dur-fast) var(--ops-ease);
}

.ops-inline-link--primary {
  padding: 0 10px;
  border-color: var(--ops-border);
  background: rgb(255 255 255 / 82%);
}

/* 悬停：底色提到蜂蜜金软底并上浮 1px，只在 transform 与阴影上变化，不挤动同列按钮。 */
.ops-inline-link:hover {
  border-color: var(--ops-honey-line);
  background: var(--ops-honey-soft);
  box-shadow: var(--ops-shadow-hover);
  transform: translateY(-1px);
}

.ops-inline-link:active {
  box-shadow: none;
  transform: translateY(0) scale(0.97);
}

.ops-inline-link:focus-visible {
  border-color: var(--ops-primary);
  box-shadow: var(--ops-focus-ring-inset);
  outline: none;
}

/* 箭头默认不动，悬停时右移 2px 指向目标页，只动 transform。 */
.ops-inline-link svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
  transition: transform var(--ops-dur-fast) var(--ops-ease);
}

.ops-inline-link:hover svg {
  transform: translateX(2px);
}

@media (prefers-reduced-motion: reduce) {
  .ops-inline-link:hover,
  .ops-inline-link:active,
  .ops-inline-link:hover svg {
    transform: none;
  }

  .ops-inline-link:hover {
    box-shadow: none;
  }
}
</style>
