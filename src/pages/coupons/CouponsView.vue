<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">平台营销</p>
        <h1 id="page-title">优惠券模板</h1>
        <p class="ops-page-lead">
          平台满减券由平台预算承担。先创建草稿，发布后学生才可领取；停止领取不影响已领券，停止使用会撤销未锁定的用户券。
        </p>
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

    <p v-if="actionError" class="ops-inline-note" role="alert">{{ actionError }}</p>

    <section class="ops-panel ops-list-panel" aria-label="优惠券模板列表">
      <div class="ops-list-toolbar">
        <span class="ops-list-count">{{ templates.length }} 个模板</span>
        <span class="coupon-toolbar-hint">接口返回全量数组，本页只在已加载数据上展示</span>
      </div>

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="templates.length === 0"
        empty-title="还没有优惠券模板"
        empty-description="创建草稿并发布后，学生端才能看到并领取这张券。"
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
                <td class="coupon-discount">
                  <span class="ops-table__primary"
                    >满 {{ money(template.minSpend) }} 减 {{ money(template.discountAmount) }}</span
                  >
                  <span class="ops-table__secondary">固定减免</span>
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
                  <span v-if="template.status === 'STOPPED'" class="coupon-no-action">已停用</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </TableState>
    </section>

    <dialog ref="createDialog" class="ops-dialog coupon-create" @cancel="onCreateCancel">
      <form class="ops-dialog__form" novalidate @submit.prevent="submitCreate">
        <div class="ops-dialog__header">
          <span class="ops-dialog__eyebrow">平台满减券</span>
          <h2>新建优惠券草稿</h2>
          <p>创建后为草稿，学生不可见；在列表中发布后才会按领取时间与库存开放。</p>
        </div>

        <p v-if="createError" class="ops-alert ops-alert--error" role="alert">{{ createError }}</p>

        <div class="coupon-form-grid">
          <div class="coupon-form-grid__full">
            <FormField
              id="coupon-title"
              label="优惠券标题"
              description="最长 120 个字符，会展示在学生领券页。"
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
            description="订单适用商品金额达到该值才可使用。"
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
            description="总领取上限，领完即止。"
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
            <input
              id="coupon-claim-start"
              v-model="form.claimStartAt"
              class="ops-input"
              type="datetime-local"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.claimTime"
            />
          </FormField>

          <FormField id="coupon-claim-end" label="结束领取时间" required>
            <input
              id="coupon-claim-end"
              v-model="form.claimEndAt"
              class="ops-input"
              type="datetime-local"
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
            <input
              id="coupon-valid-from"
              v-model="form.validFrom"
              class="ops-input"
              type="datetime-local"
              :disabled="createBusy"
              :aria-invalid="!!formErrors.validTime"
            />
          </FormField>

          <FormField id="coupon-valid-until" label="可用截止时间" required>
            <input
              id="coupon-valid-until"
              v-model="form.validUntil"
              class="ops-input"
              type="datetime-local"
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
            <p class="coupon-window-picker__hint">
              选择可用档口，至少选择一个；列表只包含当前启用中的档口。
            </p>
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
          <BaseButton type="submit" :loading="createBusy" :disabled="createBusy"
            >创建草稿</BaseButton
          >
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="confirmTitle"
      :description="confirmDescription"
      :confirm-label="confirmKind === 'stop-use' ? '确认停止使用' : '确认停止领取'"
      :danger="confirmKind === 'stop-use'"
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
  listCouponTemplates,
  publishCouponTemplate,
  stopCouponClaims,
  stopCouponUse,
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
const confirmKind = ref<'stop-claims' | 'stop-use'>('stop-claims')
const confirmTemplate = ref<CouponTemplate | null>(null)

const confirmTitle = computed(() =>
  confirmKind.value === 'stop-use' ? '确认停止使用' : '确认停止领取',
)

const confirmDescription = computed(() => {
  const template = confirmTemplate.value
  if (!template) return ''
  if (confirmKind.value === 'stop-use') {
    return `将停止「${template.title}」的新锁券，并撤销尚未锁定订单的用户券。已锁定或已使用的券不受影响；停止使用后不能恢复。`
  }
  return `将停止「${template.title}」的新领取，已经领取的券仍可在有效期内使用；该操作不会撤销用户券。`
})

onMounted(() => {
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
  resetForm()
  createError.value = ''
  formErrors.value = {}
  await nextTick()
  if (createDialog.value && !createDialog.value.open) createDialog.value.showModal()
}

/** 关闭新建对话框；提交期间禁止关闭。 */
function closeCreate(): void {
  if (createBusy.value) return
  createDialog.value?.close()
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
  try {
    const created = await createCouponTemplate({
      title: form.title.trim(),
      minSpend: Number(form.minSpend),
      discountAmount: Number(form.discountAmount),
      totalQuantity: Number(form.totalQuantity),
      windowIds: form.scope === 'WINDOWS' ? [...form.windowIds] : [],
      claimStartAt: form.claimStartAt,
      claimEndAt: form.claimEndAt,
      validFrom: form.validFrom,
      validUntil: form.validUntil,
    })
    templates.value = [created, ...templates.value]
    createDialog.value?.close()
    notify('优惠券草稿已创建，发布后学生才能领取。')
  } catch (error) {
    createError.value = describeApiError(error, '优惠券草稿创建失败，请检查配置后重试。', {
      forbidden: '当前账号没有创建平台优惠券的权限。',
      conflict: '模板状态或时间配置已变化，请刷新后重试。',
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

/** 执行确认后的停止操作；接口不返回实体，成功后整表刷新。 */
async function confirmAction(): Promise<void> {
  const template = confirmTemplate.value
  if (!template || confirmBusy.value) return
  confirmBusy.value = true
  confirmError.value = ''
  try {
    if (confirmKind.value === 'stop-use') {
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

/** 把 Date 转为 datetime-local 需要的本地时间字符串。 */
function toDateInput(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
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
 * 优惠券页样式：列表保持运营端表格；创建表单使用两列网格，
 * 时间与金额字段成对排列，适用范围和档口选择独占整行，避免误读。
 */
.coupon-heading-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.coupon-toolbar-hint {
  color: var(--ops-muted);
  font-size: 12px;
}

.coupon-discount .ops-table__primary {
  font-variant-numeric: tabular-nums;
}

.coupon-no-action {
  color: var(--ops-muted);
  font-size: 12px;
}

.coupon-create {
  width: min(680px, calc(100vw - 24px));
  max-height: calc(100vh - 32px);
  padding: 24px;
  overflow: auto;
}

.coupon-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.coupon-form-grid__full {
  grid-column: 1 / -1;
}

.coupon-scope {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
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

.coupon-scope__option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--ops-ink-secondary);
  font-size: 13px;
  cursor: pointer;
}

.coupon-scope .ops-field__hint {
  width: 100%;
  margin: 0;
}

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
  gap: 6px 12px;
  overflow: auto;
}

.coupon-window-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: var(--ops-ink);
  font-size: 13px;
  line-height: 1.5;
  cursor: pointer;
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
