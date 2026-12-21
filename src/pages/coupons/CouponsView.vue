<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">优惠券模板</h1>
      </div>
      <div class="coupon-heading-actions">
        <BaseButton
          variant="neutral"
          :loading="loading"
          :disabled="loading"
          @click="reloadTemplates"
        >
          刷新
        </BaseButton>
        <BaseButton @click="openCreate">新建模板</BaseButton>
      </div>
    </section>

    <!--
      概览卡：复用公共 .ops-stat-grid / .ops-stat-card。
      数值由已加载的模板数组就地统计（列表接口返回全量、无分页），不发额外请求；
      加载中或整表失败时显示占位符，避免把「尚未读到」显示成「0 个模板」。
    -->
    <section class="ops-stat-grid coupon-stats" aria-label="优惠券概览">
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

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <section
      class="ops-panel ops-list-panel ops-panel--rise coupon-list"
      style="--i: 4"
      aria-label="优惠券模板列表"
    >
      <div class="ops-list-toolbar">
        <span class="ops-list-count">{{ templates.length }} 个模板</span>
      </div>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="templates.length === 0"
        empty-title="还没有优惠券模板"
        @retry="reloadTemplates"
      >
        <div class="ops-table-scroll" tabindex="0" aria-label="优惠券模板列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">模板</th>
                <th scope="col">优惠</th>
                <th scope="col">领取时间</th>
                <th scope="col">使用有效期</th>
                <th scope="col">发行 / 已领取</th>
                <th scope="col">状态</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="template in templates" :key="template.templateId">
                <th scope="row">
                  <span class="ops-table__primary">{{ template.title }}</span>
                  <span class="ops-table__secondary">{{ scopeText(template) }}</span>
                </th>
                <td>
                  <span class="ops-table__primary coupon-discount"
                    >减 {{ money(template.discountAmount) }}</span
                  >
                  <span class="ops-table__secondary">满 {{ money(template.minSpend) }} 可用</span>
                </td>
                <td>
                  <span class="ops-table__primary">{{ formatDate(template.claimStartAt) }}</span>
                  <span class="ops-table__secondary">至 {{ formatDate(template.claimEndAt) }}</span>
                </td>
                <td>
                  <span class="ops-table__primary">{{ formatDate(template.validFrom) }}</span>
                  <span class="ops-table__secondary">至 {{ formatDate(template.validUntil) }}</span>
                </td>
                <td>
                  <span class="ops-table__primary">{{ template.totalQuantity }} 张</span>
                  <span class="ops-table__secondary">已领取 {{ claimedCount(template) }} 张</span>
                  <!-- 领取进度条只做视觉强化，数字已在上两行读出，因此对读屏隐藏。 -->
                  <span class="coupon-quota" aria-hidden="true">
                    <span
                      class="coupon-quota__fill"
                      :style="{ width: claimPercent(template) + '%' }"
                    ></span>
                  </span>
                </td>
                <td>
                  <span class="ops-status" :class="statusClass(template.status)">
                    <i aria-hidden="true"></i>{{ statusLabel(template.status) }}
                  </span>
                </td>
                <td class="ops-table__actions">
                  <BaseButton
                    v-if="template.status === 'DRAFT'"
                    variant="quiet"
                    :disabled="rowBusyId !== null"
                    @click="openEdit(template)"
                  >
                    编辑
                  </BaseButton>
                  <BaseButton
                    v-if="template.status === 'DRAFT'"
                    variant="quiet"
                    :loading="rowBusyId === template.templateId"
                    :disabled="rowBusyId !== null"
                    @click="publish(template)"
                  >
                    发布
                  </BaseButton>
                  <BaseButton
                    v-if="template.status === 'PUBLISHED'"
                    variant="quiet"
                    :disabled="rowBusyId !== null"
                    @click="askStopClaims(template)"
                  >
                    停止领取
                  </BaseButton>
                  <BaseButton
                    v-if="template.status !== 'STOPPED'"
                    variant="danger"
                    :disabled="rowBusyId !== null"
                    @click="askStopUse(template)"
                  >
                    停止使用
                  </BaseButton>
                  <BaseButton
                    v-if="canDelete(template)"
                    variant="danger"
                    :disabled="rowBusyId !== null"
                    @click="askDelete(template)"
                  >
                    删除
                  </BaseButton>
                  <span
                    v-if="template.status === 'STOPPED' && !canDelete(template)"
                    class="coupon-no-action"
                    >已停用</span
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>

    <dialog
      id="coupon-create-dialog"
      ref="createDialog"
      class="ops-dialog coupon-create ops-dialog--float-host"
      @cancel="onCreateCancel"
    >
      <form v-if="dialogsReady" class="ops-dialog__form" novalidate @submit.prevent="submitCreate">
        <div class="ops-dialog__header">
          <h2>{{ editingTemplate ? '编辑优惠券草稿' : '新建优惠券草稿' }}</h2>
        </div>

        <p v-if="createError" class="ops-alert ops-alert--error" role="alert">{{ createError }}</p>

        <div class="coupon-form-grid">
          <div class="coupon-form-grid__full">
            <FormField
              id="coupon-title"
              label="优惠券标题"
              description="最长 120 个字符。"
              :error="formErrors.title"
              required
            >
              <input
                id="coupon-title"
                v-model="form.title"
                class="ops-input"
                maxlength="120"
                :disabled="createBusy"
                :aria-invalid="!!formErrors.title"
              />
            </FormField>
          </div>

          <FormField
            id="coupon-min-spend"
            label="满减门槛（元）"
            :error="formErrors.minSpend"
            required
          >
            <input
              id="coupon-min-spend"
              v-model="form.minSpend"
              class="ops-input"
              type="number"
              min="0.01"
              step="0.01"
              inputmode="decimal"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.minSpend"
            />
          </FormField>

          <FormField
            id="coupon-discount"
            label="优惠金额（元）"
            description="必须小于满减门槛，且最多两位小数。"
            :error="formErrors.discountAmount"
            required
          >
            <input
              id="coupon-discount"
              v-model="form.discountAmount"
              class="ops-input"
              type="number"
              min="0.01"
              step="0.01"
              inputmode="decimal"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.discountAmount"
            />
          </FormField>

          <FormField
            id="coupon-total"
            label="发行数量"
            description="总领取上限。"
            :error="formErrors.totalQuantity"
            required
          >
            <input
              id="coupon-total"
              v-model="form.totalQuantity"
              class="ops-input"
              type="number"
              min="1"
              step="1"
              inputmode="numeric"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.totalQuantity"
            />
          </FormField>

          <FormField
            id="coupon-claim-start"
            label="开始领取时间"
            :error="formErrors.claimTime"
            required
          >
            <!--
              四个时间字段统一输出 YYYY-MM-DDTHH:mm，保持与 toDateInput 一致的
              本地时间口径；先后校验仍按同一格式的字符串比较。
              append-to 指回对话框：showModal 的原生 dialog 位于顶层，
              挂到 body 的面板会被遮住。
            -->
            <el-date-picker
              id="coupon-claim-start"
              v-model="form.claimStartAt"
              class="coupon-date-picker"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              append-to="#coupon-create-dialog"
              placeholder="选择时间"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.claimTime"
            />
          </FormField>

          <FormField id="coupon-claim-end" label="结束领取时间" required>
            <el-date-picker
              id="coupon-claim-end"
              v-model="form.claimEndAt"
              class="coupon-date-picker"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              append-to="#coupon-create-dialog"
              placeholder="选择时间"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.claimTime"
            />
          </FormField>

          <FormField
            id="coupon-valid-from"
            label="可用开始时间"
            :error="formErrors.validTime"
            required
          >
            <el-date-picker
              id="coupon-valid-from"
              v-model="form.validFrom"
              class="coupon-date-picker"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              append-to="#coupon-create-dialog"
              placeholder="选择时间"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.validTime"
            />
          </FormField>

          <FormField id="coupon-valid-until" label="可用截止时间" required>
            <el-date-picker
              id="coupon-valid-until"
              v-model="form.validUntil"
              class="coupon-date-picker"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              append-to="#coupon-create-dialog"
              placeholder="选择时间"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.validTime"
            />
          </FormField>

          <fieldset class="coupon-scope coupon-form-grid__full">
            <legend>适用范围</legend>
            <label class="coupon-scope__option">
              <input v-model="form.scope" type="radio" value="CAMPUS" :disabled="createBusy" />
              <span>全校适用</span>
            </label>
            <label class="coupon-scope__option">
              <input
                v-model="form.scope"
                type="radio"
                value="WINDOWS"
                :disabled="createBusy || windows.length === 0"
              />
              <span>限定档口</span>
            </label>
            <p v-if="windowLoadError" class="ops-field__hint">
              {{ windowLoadError }}；当前只能创建全校券。
            </p>
          </fieldset>

          <div v-if="form.scope === 'WINDOWS'" class="coupon-window-picker coupon-form-grid__full">
            <p class="coupon-window-picker__hint">至少选择一个档口。</p>
            <p v-if="formErrors.windows" class="ops-field__error" role="alert">
              {{ formErrors.windows }}
            </p>
            <div class="coupon-window-list" role="group" aria-label="限定档口">
              <label v-for="window in windows" :key="window.windowId" class="coupon-window-item">
                <input
                  v-model="form.windowIds"
                  type="checkbox"
                  :value="window.windowId"
                  :disabled="createBusy"
                />
                <span>
                  {{ window.windowName }}
                  <small v-if="window.location">{{ window.location }}</small>
                </span>
              </label>
            </div>
          </div>
        </div>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="createBusy" @click="closeCreate"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="createBusy" :disabled="createBusy">
            {{ editingTemplate ? '保存修改' : '创建草稿' }}
          </BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="confirmTitle"
      :description="confirmDescription"
      :confirm-label="confirmLabel"
      :danger="confirmKind !== 'stop-claims'"
      :loading="confirmBusy"
      :error="confirmError"
      @confirm="confirmAction"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { describeApiError } from '../../api/http.ts'
import { listBrowseWindows, type BrowseWindow } from '../../api/reviews.ts'
import {
  createCouponTemplate,
  deleteCouponTemplate,
  listCouponTemplates,
  publishCouponTemplate,
  stopCouponClaims,
  stopCouponUse,
  updateCouponTemplate,
  type CouponTemplate,
  type CouponTemplateStatus,
} from '../../api/coupons.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'

/**
 * 平台优惠券模板页。
 *
 * 职责：展示全部平台券模板，创建满减券草稿，并从列表发布、停止领取或停止使用。
 * 权限：仅总经理可进入；服务端还会复核平台数据范围。
 * 边界：创建只产生草稿，不自动发布；停止领取与停止使用的后果不同，必须分别说明
 * 并二次确认；接口不返回实体，写操作成功后重新拉取列表，避免本地状态与服务端漂移。
 */
const templates = ref<CouponTemplate[]>([])
const loading = ref(false)
const loadError = ref('')
const actionError = ref('')
/** 正在发布或准备停止的模板编号，统一禁用行内操作，避免并发状态冲突。 */
const rowBusyId = ref<number | null>(null)

const windows = ref<BrowseWindow[]>([])
const windowLoadError = ref('')

const createDialog = ref<HTMLDialogElement | null>(null)
const createBusy = ref(false)
const createError = ref('')
const formErrors = ref<Record<string, string>>({})
/** 当前正在编辑的草稿；null 表示对话框处于新建模式。 */
const editingTemplate = ref<CouponTemplate | null>(null)

/** 新建表单；金额与数量先用字符串承接输入，提交前再转换为数字。 */
const form = reactive({
  title: '',
  minSpend: '',
  discountAmount: '',
  totalQuantity: '',
  claimStartAt: '',
  claimEndAt: '',
  validFrom: '',
  validUntil: '',
  scope: 'CAMPUS' as 'CAMPUS' | 'WINDOWS',
  windowIds: [] as number[],
})

const confirmOpen = ref(false)
const confirmBusy = ref(false)
const confirmError = ref('')
const confirmKind = ref<'stop-claims' | 'stop-use' | 'delete'>('stop-claims')
const confirmTemplate = ref<CouponTemplate | null>(null)

const confirmTitle = computed(() => {
  if (confirmKind.value === 'delete') return '确认删除模板'
  return confirmKind.value === 'stop-use' ? '确认停止使用' : '确认停止领取'
})

const confirmLabel = computed(() => {
  if (confirmKind.value === 'delete') return '确认删除'
  return confirmKind.value === 'stop-use' ? '确认停止使用' : '确认停止领取'
})

const confirmDescription = computed(() => {
  const template = confirmTemplate.value
  if (!template) return ''
  if (confirmKind.value === 'delete') {
    return `将永久删除「${template.title}」。仅草稿或从未被领取的停止模板可以删除，删除后不能恢复。`
  }
  if (confirmKind.value === 'stop-use') {
    return `将停止「${template.title}」的新锁券，并撤销尚未锁定订单的用户券。已锁定或已使用的券不受影响；停止使用后不能恢复。`
  }
  return `将停止「${template.title}」的新领取，已经领取的券仍可在有效期内使用；该操作不会撤销用户券。`
})

/**
 * 概览卡数据。
 *
 * 四项指标都取自已加载的模板数组，与工具条「N 个模板」同源，因此不会与表格行数矛盾。
 * 「草稿」「已发布」按当前状态分类计数，状态变更后随列表刷新自动同步；
 * 「已领取」是各模板（发行量 - 剩余量）之和，属于展示性汇总，不参与任何发放判断。
 * 加载中或整表失败时显示占位符，避免把「尚未读到」显示成 0。
 */
const statCards = computed(() => {
  const pending = loading.value || Boolean(loadError.value)
  const drafts = templates.value.filter((template) => template.status === 'DRAFT').length
  const published = templates.value.filter((template) => template.status === 'PUBLISHED').length
  const claimed = templates.value.reduce((sum, template) => sum + claimedCount(template), 0)
  return [
    {
      label: '模板总数',
      value: pending ? '—' : String(templates.value.length),
      icon: ['M3 8h11l3-3v10l-3-3H3Z'],
    },
    {
      label: '草稿',
      value: pending ? '—' : String(drafts),
      icon: ['M5 3.5h6l4 4V16.5H5Z', 'M11 3.5v4h4'],
    },
    {
      label: '已发布',
      value: pending ? '—' : String(published),
      icon: [
        'M10 3.5 15.5 6v4c0 3.3-2.3 5.6-5.5 6.5C6.8 15.6 4.5 13.3 4.5 10V6Z',
        'M8 9.9l1.5 1.5 2.6-2.7',
      ],
    },
    {
      label: '已领取',
      value: pending ? '—' : String(claimed),
      icon: ['M6 3.5h8v13l-4-3-4 3Z'],
    },
  ]
})

/**
 * 对话框内容延后到页面挂载后再渲染。
 *
 * 新建对话框里有四个日期时间面板，控件挂载时就会解析 append-to 选择器，
 * 而原生 dialog 的子节点先挂载、后插入文档：首帧渲染时
 * #coupon-create-dialog 还不存在于 document，解析失败会丢失面板并报错。
 * 页面 mounted 时对话框已随页面插入文档，此后渲染内部控件即可稳定命中；
 * 对话框此时关闭，延后一个渲染周期对用户不可见。
 */
const dialogsReady = ref(false)

onMounted(() => {
  // 先放开对话框内容：后续渲染的控件此时已能查到 append-to 目标。
  dialogsReady.value = true
  void reloadTemplates()
  void loadWindows()
})

/** 读取全部模板；写操作后静默刷新，保留列表直到新数据返回。 */
async function reloadTemplates(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    templates.value = await listCouponTemplates()
  } catch (error) {
    loadError.value = describeApiError(error, '优惠券模板加载失败，请稍后重试。', {
      forbidden: '当前账号没有管理平台优惠券的权限。',
    })
  } finally {
    loading.value = false
  }
}

/** 读取启用档口供限定范围选择；失败时仍允许创建全校券。 */
async function loadWindows(): Promise<void> {
  windowLoadError.value = ''
  try {
    windows.value = await listBrowseWindows()
  } catch (error) {
    windows.value = []
    windowLoadError.value = describeApiError(error, '档口列表读取失败，请稍后重试。')
  }
}

/** 打开新建对话框，并使用一组便于修改的默认时间。 */
async function openCreate(): Promise<void> {
  editingTemplate.value = null
  resetForm()
  createError.value = ''
  formErrors.value = {}
  await nextTick()
  if (createDialog.value && !createDialog.value.open) createDialog.value.showModal()
}

/**
 * 打开编辑对话框，把草稿的当前配置回填到表单。
 *
 * 只有 DRAFT 行会渲染编辑入口；服务层仍会复核状态，避免并发发布后继续改已生效的模板。
 * 时间从后端 ISO 字符串转成 datetime-local 需要的本地格式，转换失败时留空由校验兜底。
 */
async function openEdit(template: CouponTemplate): Promise<void> {
  editingTemplate.value = template
  form.title = template.title
  form.minSpend = String(template.minSpend)
  form.discountAmount = String(template.discountAmount)
  form.totalQuantity = String(template.totalQuantity)
  form.claimStartAt = toDateInputFromIso(template.claimStartAt)
  form.claimEndAt = toDateInputFromIso(template.claimEndAt)
  form.validFrom = toDateInputFromIso(template.validFrom)
  form.validUntil = toDateInputFromIso(template.validUntil)
  form.scope = template.scopeType === 'WINDOWS' ? 'WINDOWS' : 'CAMPUS'
  form.windowIds = [...template.windowIds]
  createError.value = ''
  formErrors.value = {}
  await nextTick()
  if (createDialog.value && !createDialog.value.open) createDialog.value.showModal()
}

/** 关闭新建/编辑对话框；提交期间禁止关闭，关闭后清空编辑目标。 */
function closeCreate(): void {
  if (createBusy.value) return
  createDialog.value?.close()
  editingTemplate.value = null
}

/** 原生 Escape 统一走关闭逻辑。 */
function onCreateCancel(event: Event): void {
  event.preventDefault()
  closeCreate()
}

/** 重置表单；默认领取窗口为当前时刻起 7 天，有效期为 30 天，均可继续调整。 */
function resetForm(): void {
  const now = new Date()
  form.title = ''
  form.minSpend = ''
  form.discountAmount = ''
  form.totalQuantity = ''
  form.claimStartAt = toDateInput(now)
  form.claimEndAt = toDateInput(addDays(now, 7))
  form.validFrom = toDateInput(now)
  form.validUntil = toDateInput(addDays(now, 30))
  form.scope = 'CAMPUS'
  form.windowIds = []
}

/** 提交草稿；校验不通过时只展示字段错误，不发送请求。 */
async function submitCreate(): Promise<void> {
  if (createBusy.value) return
  createError.value = ''
  if (!validateForm()) return
  createBusy.value = true
  const payload = {
    title: form.title.trim(),
    minSpend: Number(form.minSpend),
    discountAmount: Number(form.discountAmount),
    totalQuantity: Number(form.totalQuantity),
    windowIds: form.scope === 'WINDOWS' ? [...form.windowIds] : [],
    claimStartAt: form.claimStartAt,
    claimEndAt: form.claimEndAt,
    validFrom: form.validFrom,
    validUntil: form.validUntil,
  }
  try {
    if (editingTemplate.value) {
      const updated = await updateCouponTemplate(editingTemplate.value.templateId, payload)
      templates.value = templates.value.map((template) =>
        template.templateId === updated.templateId ? updated : template,
      )
      createDialog.value?.close()
      editingTemplate.value = null
      notify('优惠券草稿已保存，发布后学生才能领取。')
    } else {
      const created = await createCouponTemplate(payload)
      templates.value = [created, ...templates.value]
      createDialog.value?.close()
      notify('优惠券草稿已创建，发布后学生才能领取。')
    }
  } catch (error) {
    createError.value = describeApiError(error, '优惠券草稿保存失败，请检查配置后重试。', {
      forbidden: '当前账号没有管理平台优惠券的权限。',
      conflict: '只有草稿可以编辑，或模板状态已变化，请刷新后重试。',
    })
  } finally {
    createBusy.value = false
  }
}

/**
 * 校验创建表单。
 *
 * 金额与数量必须与后端规则一致：金额最多两位小数且优惠小于门槛，数量为正整数，
 * 两组时间均为左闭右开区间（开始必须早于结束），限定档口至少选择一个。
 */
function validateForm(): boolean {
  const errors: Record<string, string> = {}
  if (!form.title.trim()) errors.title = '请填写优惠券标题。'

  const minSpend = Number(form.minSpend)
  if (!isMoneyInput(form.minSpend) || !(minSpend > 0)) {
    errors.minSpend = '满减门槛必须为正数且最多两位小数。'
  }
  const discount = Number(form.discountAmount)
  if (!isMoneyInput(form.discountAmount) || !(discount > 0)) {
    errors.discountAmount = '优惠金额必须为正数且最多两位小数。'
  } else if (minSpend > 0 && discount >= minSpend) {
    errors.discountAmount = '优惠金额必须小于满减门槛。'
  }

  const total = Number(form.totalQuantity)
  if (!/^\d+$/.test(form.totalQuantity) || !(total > 0)) {
    errors.totalQuantity = '发行数量必须为正整数。'
  }

  if (!form.claimStartAt || !form.claimEndAt || form.claimStartAt >= form.claimEndAt) {
    errors.claimTime = '领取开始时间必须早于结束时间。'
  }
  if (!form.validFrom || !form.validUntil || form.validFrom >= form.validUntil) {
    errors.validTime = '可用开始时间必须早于截止时间。'
  }
  if (form.scope === 'WINDOWS' && form.windowIds.length === 0) {
    errors.windows = '限定档口时至少选择一个档口。'
  }

  formErrors.value = errors
  return Object.keys(errors).length === 0
}

/** 发布草稿；成功后重新拉取列表以获取服务端状态。 */
async function publish(template: CouponTemplate): Promise<void> {
  if (rowBusyId.value !== null) return
  rowBusyId.value = template.templateId
  actionError.value = ''
  try {
    await publishCouponTemplate(template.templateId)
    notify('优惠券已发布，将在领取时间与库存允许时对学生开放。')
    await reloadTemplates()
  } catch (error) {
    actionError.value = describeApiError(error, '发布失败，请稍后重试。', {
      forbidden: '当前账号没有发布优惠券的权限。',
      conflict: '模板状态已变化，请刷新后重试。',
    })
  } finally {
    rowBusyId.value = null
  }
}

/** 停止领取：先记录目标并打开二次确认。 */
function askStopClaims(template: CouponTemplate): void {
  confirmKind.value = 'stop-claims'
  confirmTemplate.value = template
  confirmError.value = ''
  confirmOpen.value = true
}

/** 停止使用：不可恢复，必须提示会撤销未锁定用户券。 */
function askStopUse(template: CouponTemplate): void {
  confirmKind.value = 'stop-use'
  confirmTemplate.value = template
  confirmError.value = ''
  confirmOpen.value = true
}

/** 删除模板：仅草稿或零领取的停止模板会展示入口，服务端仍复核状态与领取数。 */
function askDelete(template: CouponTemplate): void {
  confirmKind.value = 'delete'
  confirmTemplate.value = template
  confirmError.value = ''
  confirmOpen.value = true
}

/** 是否允许删除：状态为草稿或已停止使用，且从未被用户领取。 */
function canDelete(template: CouponTemplate): boolean {
  return (
    (template.status === 'DRAFT' || template.status === 'STOPPED') && claimedCount(template) === 0
  )
}

/** 执行确认后的停止或删除操作；接口不返回实体，成功后整表刷新。 */
async function confirmAction(): Promise<void> {
  const template = confirmTemplate.value
  if (!template || confirmBusy.value) return
  confirmBusy.value = true
  confirmError.value = ''
  try {
    if (confirmKind.value === 'delete') {
      await deleteCouponTemplate(template.templateId)
      notify('优惠券模板已删除。')
    } else if (confirmKind.value === 'stop-use') {
      await stopCouponUse(template.templateId)
      notify('已停止使用，未锁定的用户券已撤销。')
    } else {
      await stopCouponClaims(template.templateId)
      notify('已停止领取，已领取的券仍可继续使用。')
    }
    confirmOpen.value = false
    confirmTemplate.value = null
    await reloadTemplates()
  } catch (error) {
    confirmError.value = describeApiError(error, '操作失败，请稍后重试。', {
      forbidden: '当前账号没有管理该优惠券的权限。',
      notFound: '优惠券模板不存在。',
      conflict: '模板状态已变化，请关闭后刷新列表。',
    })
  } finally {
    confirmBusy.value = false
  }
}

/** 已领取数量 = 发行总量 - 剩余数量；两者都由后端返回。 */
function claimedCount(template: CouponTemplate): number {
  return Math.max(template.totalQuantity - template.remainingQuantity, 0)
}

/**
 * 领取进度百分比，仅用于表格里的进度条宽度。
 *
 * 分母为 0 或异常值时返回 0，避免出现 NaN% 让进度条整条消失或撑满；
 * 结果截断在 0–100，防止后端数据不一致时把进度条画到格子外。
 */
function claimPercent(template: CouponTemplate): number {
  const total = template.totalQuantity
  if (!Number.isFinite(total) || total <= 0) return 0
  const percent = Math.round((claimedCount(template) / total) * 100)
  return Math.min(100, Math.max(0, percent))
}

/** 适用范围文案：全校或限定档口数量。 */
function scopeText(template: CouponTemplate): string {
  if (template.scopeType === 'CAMPUS') return '全校适用'
  return `限定 ${template.windowIds.length} 个档口`
}

/** 状态中文名；未知状态原样展示，便于发现后端新增枚举。 */
function statusLabel(status: string): string {
  const labels: Record<CouponTemplateStatus, string> = {
    DRAFT: '草稿',
    PUBLISHED: '已发布',
    CLAIM_STOPPED: '停止领取',
    STOPPED: '停止使用',
  }
  return labels[status as CouponTemplateStatus] ?? status
}

/** 状态徽标配色：草稿警示、已发布绿色、停止类中性。 */
function statusClass(status: string): string {
  if (status === 'DRAFT') return 'ops-status--open'
  if (status === 'PUBLISHED') return 'ops-status--active'
  return 'ops-status--inactive'
}

/** 金额统一保留两位小数，前端不参与优惠计算。 */
function money(value: number): string {
  return Number(value ?? 0).toFixed(2)
}

/** 表格中的日期展示到分钟，避免长年份占用过多列宽。 */
function formatDate(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 把 Date 转为与时间控件 value-format 一致的本地时间字符串。 */
function toDateInput(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 把后端 ISO 时间转为本地输入格式；无法解析时返回空串，由表单校验提示补填。 */
function toDateInputFromIso(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : toDateInput(date)
}

/** 在给定时间上增加天数，返回新对象，不修改入参。 */
function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** 金额输入合法性：正数且最多两位小数。 */
function isMoneyInput(value: string): boolean {
  return /^\d+(\.\d{1,2})?$/.test(value.trim())
}
</script>

<style scoped>
/*
 * 优惠券页私有样式：概览卡、列表面板、表格、状态胶囊、对话框复用公共类；
 * 这里只补优惠券特有的「金额列强调」「领取进度条」「适用范围胶囊」与创建表单的两列网格。
 * 颜色、圆角、阴影与时长一律引用 --ops-* 令牌，页面不写死色值。
 */
.coupon-heading-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.coupon-stats {
  margin-bottom: 16px;
}

.coupon-list {
  margin-top: 0;
}

/* 优惠金额是这一列的主信息，加粗并用等宽数字，列内金额不会左右跳动。 */
.coupon-discount {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

/*
 * 领取进度条：只做比例的可视化，读屏不读（数字已在上面两行给出）。
 * 轨道用暖灰，填充用蜂蜜金渐变——金色在这里承担「数据」语义，而不是可点击语义。
 * 宽度按每次渲染的实际比例写入，不做宽度过渡，避免触发布局重排。
 */
.coupon-quota {
  display: block;
  max-width: 120px;
  height: 4px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: var(--ops-radius-pill);
  background: var(--ops-surface-sunken);
}

.coupon-quota__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--ops-honey), var(--ops-honey-strong));
}

.coupon-no-action {
  color: var(--ops-muted);
  font-size: 12px;
}

/*
 * 新建对话框只放宽宽度上限：内边距由 .ops-dialog__form 统一提供，
 * 这里再写一层会叠成 48px，表单贴边距离与其他对话框不一致。
 * 滚动与溢出交给全局 .ops-dialog--float-host（时间面板挂在对话框内，不能被裁剪）。
 */
.coupon-create {
  width: min(760px, calc(100vw - 24px));
  padding: 0;
}

.coupon-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

/* 时间选择器撑满所在栅格单元，与同列输入框同宽。 */
.coupon-date-picker {
  width: 100%;
}

.coupon-form-grid__full {
  grid-column: 1 / -1;
}

.coupon-scope {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}

.coupon-scope legend {
  width: 100%;
  margin-bottom: 2px;
  color: var(--ops-ink);
  font-size: 12px;
  font-weight: 500;
}

/*
 * 适用范围是二选一，用胶囊单选而不是裸 radio：选中态靠底色与描边区分，
 * 原生 input 仍保留（键盘方向键、读屏都依赖它），只是缩小到视觉可忽略。
 */
.coupon-scope__option {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-pill);
  color: var(--ops-ink-secondary);
  background: rgb(255 255 255 / 78%);
  font-size: 13px;
  cursor: pointer;
  transition:
    color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    border-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease);
}

.coupon-scope__option:hover {
  border-color: var(--ops-honey-line);
  background: var(--ops-honey-soft);
}

.coupon-scope__option:has(input:checked) {
  border-color: var(--ops-honey-line);
  color: var(--ops-primary);
  background: var(--ops-primary-soft);
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
  font-weight: 500;
}

.coupon-scope__option:has(input:disabled) {
  cursor: not-allowed;
  opacity: 0.6;
}

.coupon-scope__option input,
.coupon-window-item input {
  accent-color: var(--ops-primary);
}

.coupon-scope .ops-field__hint {
  width: 100%;
  margin: 0;
}

/* 档口多选区是一块下沉底：与表单白底拉开层级，仍沿用卡片圆角与软描边。 */
.coupon-window-picker {
  padding: 12px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface-sunken);
}

.coupon-window-picker__hint {
  margin: 0 0 8px;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
}

.coupon-window-list {
  display: grid;
  max-height: 200px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 12px;
  overflow: auto;
}

.coupon-window-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 4px 6px;
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  font-size: 13px;
  line-height: 1.5;
  cursor: pointer;
  transition: background-color var(--ops-dur-fast) var(--ops-ease);
}

.coupon-window-item:hover {
  background: rgb(255 255 255 / 72%);
}

.coupon-window-item:has(input:checked) {
  color: var(--ops-primary);
  background: var(--ops-primary-soft);
}

.coupon-window-item small {
  display: block;
  color: var(--ops-muted);
  font-size: 11px;
}

@media (max-width: 640px) {
  .coupon-form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .coupon-window-list {
    grid-template-columns: minmax(0, 1fr);
  }

  .coupon-heading-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
