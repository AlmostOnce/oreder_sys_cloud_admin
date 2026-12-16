<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">公告管理</h1>
      </div>
      <BaseButton @click="openForm()">新建公告</BaseButton>
    </section>

    <section class="ops-panel ops-list-panel" aria-label="公告列表">
      <div class="ops-list-toolbar">
        <span class="ops-list-count"
          >{{ records.length }} 条公告 · {{ publishedCount }} 条展示中</span
        >
        <BaseButton variant="neutral" @click="loadRecords">刷新列表</BaseButton>
      </div>

      <!--
        列表包含草稿、已发布与已下线三种记录。学生端首页只展示最新一条生效中的公告，
        这条规则由服务端判定，页面不再重复说明；发布与下线的结果写在操作反馈里。
      -->

      <TableState
        :loading="loading"
        :error="loadError"
        :empty="records.length === 0"
        @retry="loadRecords"
      >
        <template #empty>
          <span class="ops-state-rule" aria-hidden="true"></span>
          <h2>还没有公告</h2>
          <p>新建公告后会出现在这个列表里。</p>
        </template>
        <div class="ops-table-scroll" tabindex="0" aria-label="公告列表，可横向滚动">
          <table class="ops-table">
            <thead>
              <tr>
                <th scope="col">公告</th>
                <th scope="col">状态</th>
                <th scope="col">生效时间</th>
                <th scope="col">发布时间</th>
                <th scope="col">最后操作人</th>
                <th scope="col" class="ops-table__actions-heading">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="record in records" :key="record.announcementId">
                <th scope="row">
                  <span class="ops-table__primary">{{ record.title }}</span>
                  <span class="ops-table__secondary announcement-summary">{{
                    record.content
                  }}</span>
                </th>
                <td>
                  <span class="ops-status" :class="stateClass(record)">
                    <i aria-hidden="true"></i>{{ displayState(record) }}
                  </span>
                </td>
                <td>
                  {{ formatTime(record.startAt) }} 至
                  {{ record.endAt ? formatTime(record.endAt) : '长期' }}
                </td>
                <td>{{ formatTime(record.publishedAt) }}</td>
                <td>#{{ record.updatedBy }}</td>
                <td class="ops-table__actions">
                  <BaseButton variant="quiet" @click="openForm(record)">编辑</BaseButton>
                  <BaseButton
                    v-if="record.status !== 1"
                    :loading="actionBusyId === record.announcementId"
                    @click="publish(record)"
                  >
                    发布
                  </BaseButton>
                  <BaseButton
                    v-else
                    variant="danger"
                    :loading="actionBusyId === record.announcementId"
                    @click="askOffline(record)"
                  >
                    下线
                  </BaseButton>
                  <BaseButton
                    v-if="record.status !== 1"
                    variant="danger"
                    :disabled="actionBusyId !== null"
                    @click="askDelete(record)"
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

    <dialog
      id="announcement-form-dialog"
      ref="formDialog"
      class="ops-dialog ops-dialog--float-host"
      @cancel="onFormCancel"
    >
      <form v-if="dialogsReady" class="ops-dialog__form" novalidate @submit.prevent="saveForm">
        <div class="ops-dialog__header">
          <h2>{{ formTitle }}</h2>
        </div>
        <p v-if="formError" class="ops-alert ops-alert--error" role="alert">{{ formError }}</p>

        <div class="ops-form-grid">
          <FormField
            id="announcement-title"
            label="公告标题"
            description="最长 60 个字符，显示在首页公告条上。"
            :error="formErrors.title"
            required
          >
            <input
              id="announcement-title"
              ref="firstField"
              v-model="form.title"
              class="ops-input"
              maxlength="60"
              :aria-invalid="!!formErrors.title"
              :aria-describedby="
                formErrors.title
                  ? 'announcement-title-hint announcement-title-error'
                  : 'announcement-title-hint'
              "
            />
          </FormField>
          <FormField
            id="announcement-content"
            class="announcement-form__wide"
            label="公告正文"
            description="最长 500 个字符，纯文本；学生端点击公告条后查看完整内容。"
            :error="formErrors.content"
            required
          >
            <textarea
              id="announcement-content"
              v-model="form.content"
              class="ops-input ops-textarea"
              maxlength="500"
              rows="4"
              :aria-invalid="!!formErrors.content"
              :aria-describedby="
                formErrors.content
                  ? 'announcement-content-hint announcement-content-error'
                  : 'announcement-content-hint'
              "
            ></textarea>
          </FormField>
          <FormField
            id="announcement-startAt"
            label="生效开始时间"
            description="允许选择将来时间，到点后自动生效。"
            :error="formErrors.startAt"
            required
          >
            <!--
              输出格式固定为 YYYY-MM-DDTHH:mm，校验与提交仍按原字符串比较。
              append-to 指回对话框：showModal 的原生 dialog 位于顶层，
              挂到 body 的面板会被遮住。
            -->
            <el-date-picker
              id="announcement-startAt"
              v-model="form.startAt"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              append-to="#announcement-form-dialog"
              placeholder="选择时间"
              :aria-invalid="!!formErrors.startAt"
              :aria-describedby="
                formErrors.startAt
                  ? 'announcement-startAt-hint announcement-startAt-error'
                  : 'announcement-startAt-hint'
              "
            />
          </FormField>
          <FormField
            id="announcement-endAt"
            label="生效结束时间"
            description="留空表示长期有效。"
            :error="formErrors.endAt"
          >
            <el-date-picker
              id="announcement-endAt"
              v-model="form.endAt"
              type="datetime"
              value-format="YYYY-MM-DDTHH:mm"
              format="YYYY-MM-DD HH:mm"
              append-to="#announcement-form-dialog"
              placeholder="长期有效"
              :aria-invalid="!!formErrors.endAt"
              :aria-describedby="
                formErrors.endAt
                  ? 'announcement-endAt-hint announcement-endAt-error'
                  : 'announcement-endAt-hint'
              "
            />
          </FormField>
        </div>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="formBusy" @click="formDialog?.close()"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="formBusy">{{
            editingRecord ? '保存更改' : '保存草稿'
          }}</BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="confirmOpen"
      title="下线这条公告？"
      :description="offlineDescription"
      confirm-label="确认下线公告"
      danger
      :loading="confirmBusy"
      :error="confirmError"
      @confirm="confirmOffline"
    />

    <ConfirmDialog
      v-model:open="deleteOpen"
      title="删除这条公告？"
      :description="deleteDescription"
      confirm-label="确认删除"
      danger
      :loading="deleteBusy"
      :error="deleteError"
      @confirm="confirmDelete"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import TableState from '../../components/TableState.vue'
import { notify } from '../../admin/feedback.ts'
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  offlineAnnouncement,
  publishAnnouncement,
  updateAnnouncement,
  type AnnouncementAdmin,
} from '../../api/announcements.ts'
import { describeApiError } from '../../api/http.ts'

/** 表单内部值：时间控件以空串表示"未填写"，提交时再转成 null。 */
interface FormValues {
  title: string
  content: string
  startAt: string
  endAt: string
}

/**
 * 首页公告管理页：新建、编辑、发布与下线学生端首页公告。
 *
 * 职责：维护公告内容与生效时间窗口；是否真正展示由服务端按状态和时间判断。
 * 关键约束：
 * - 权限仅限总经理与系统管理员，服务端 403 会给出明确中文提示；
 * - 下线是不可逆的可见性操作，必须二次确认；下线后记录保留，可再次发布；
 * - 草稿与已下线公告可以删除，发布中公告必须先下线，删除后不能恢复；
 * - 并发加载用递增序号丢弃过期响应；写操作期间禁止关闭对话框，避免丢失请求状态。
 */
/** 服务端返回的全部公告（含草稿与已下线）。 */
const records = ref<AnnouncementAdmin[]>([])
/** 首次及重试加载进行中。 */
const loading = ref(true)
/** 列表级错误文案；非空时展示重试入口。 */
const loadError = ref('')
const formDialog = ref<HTMLDialogElement | null>(null)
const firstField = ref<HTMLInputElement | null>(null)
/** 表单提交进行中，用于禁用按钮并阻止关闭对话框。 */
const formBusy = ref(false)
/** 表单级错误（保存失败等）。 */
const formError = ref('')
/** 字段级错误，键为表单字段名。 */
const formErrors = reactive<Record<string, string>>({})
/** 正在编辑的公告；null 表示新建模式。 */
const editingRecord = ref<AnnouncementAdmin | null>(null)
const confirmOpen = ref(false)
const confirmBusy = ref(false)
const confirmError = ref('')
/** 等待确认下线的公告；确认框关闭后清空。 */
const pendingOffline = ref<AnnouncementAdmin | null>(null)
/** 删除确认框状态；与下线确认分开，避免两种不可恢复动作共用一个提示。 */
const deleteOpen = ref(false)
const deleteBusy = ref(false)
const deleteError = ref('')
const pendingDelete = ref<AnnouncementAdmin | null>(null)
/** 正在执行发布动作的公告 ID；非空时禁止并发点击其它发布按钮。 */
const actionBusyId = ref<number | null>(null)
/** 每次加载自增的序号；只接受最后一次请求的结果。 */
let loadSequence = 0

const form = reactive<FormValues>(emptyForm())
/** 对话框标题：编辑已有公告还是新建草稿。 */
const formTitle = computed(() => (editingRecord.value ? '编辑公告' : '新建公告'))
/** 当前处于展示中的公告数量，仅供参考，不代表服务端统计口径。 */
const publishedCount = computed(
  () => records.value.filter((record) => displayState(record) === '展示中').length,
)
const offlineDescription = computed(
  () =>
    '将下线“' +
    (pendingOffline.value?.title ?? '') +
    '”。下线后学生端首页立即不再展示；记录会保留，可再次发布。',
)

const deleteDescription = computed(
  () => '将永久删除“' + (pendingDelete.value?.title ?? '') + '”。删除后不能恢复。',
)

/** 返回空表单；时间留空，由用户选择开始与可选的结束时间。 */
function emptyForm(): FormValues {
  return { title: '', content: '', startAt: '', endAt: '' }
}

/** 读取全部公告；失败时保留错误文案与重试入口，不乐观修改列表。 */
async function loadRecords(): Promise<void> {
  const currentSequence = ++loadSequence
  loading.value = true
  loadError.value = ''
  try {
    records.value = await listAnnouncements()
  } catch (error) {
    if (currentSequence !== loadSequence) return
    loadError.value = errorMessage(error, '公告列表加载失败，请重试。')
  } finally {
    if (currentSequence === loadSequence) loading.value = false
  }
}

/** 打开新建或编辑表单；编辑时把后端时间转换为时间控件可识别的分钟精度。 */
async function openForm(record?: AnnouncementAdmin): Promise<void> {
  editingRecord.value = record ?? null
  Object.assign(
    form,
    record
      ? {
          title: record.title,
          content: record.content,
          startAt: toInputValue(record.startAt),
          endAt: toInputValue(record.endAt),
        }
      : emptyForm(),
  )
  clearFormErrors()
  formError.value = ''
  await nextTick()
  if (!formDialog.value?.open) formDialog.value?.showModal()
  firstField.value?.focus()
}

/** 清除旧字段错误，避免编辑另一条公告时保留上一条的提示。 */
function clearFormErrors(): void {
  Object.keys(formErrors).forEach((key) => delete formErrors[key])
}

/** 字段校验与时间窗口校验；发现错误时聚焦到第一个问题字段。 */
function validateForm(): boolean {
  clearFormErrors()
  const title = form.title.trim()
  const content = form.content.trim()
  if (!title) formErrors.title = '此项为必填项。'
  else if (title.length > 60) formErrors.title = '最多输入 60 个字符。'
  if (!content) formErrors.content = '此项为必填项。'
  else if (content.length > 500) formErrors.content = '最多输入 500 个字符。'
  if (!form.startAt) formErrors.startAt = '请选择生效开始时间。'
  // 时间控件的值是 YYYY-MM-DDTHH:mm，同一格式下可直接按字符串比较先后。
  if (form.endAt && form.startAt && form.endAt <= form.startAt) {
    formErrors.endAt = '结束时间必须晚于开始时间；留空表示长期有效。'
  }

  const firstError = Object.keys(formErrors)[0]
  if (firstError) {
    formError.value = '请检查并修正表单中的字段。'
    document.getElementById('announcement-' + firstError)?.focus()
    return false
  }
  return true
}

/** 提交新建或更新；成功后才刷新列表，失败保留输入。 */
async function saveForm(): Promise<void> {
  // 显式忙碌守卫：避免 Enter 连按或其他触发方式绕过按钮禁用造成重复公告。
  if (formBusy.value) return
  if (!validateForm()) return
  formBusy.value = true
  formError.value = ''

  const payload = {
    title: form.title.trim(),
    content: form.content.trim(),
    startAt: form.startAt,
    endAt: form.endAt || null,
  }

  try {
    if (editingRecord.value) {
      await updateAnnouncement(editingRecord.value.announcementId, payload)
      notify('公告已保存。')
    } else {
      await createAnnouncement(payload)
      notify('公告草稿已创建，发布后才会出现在学生端首页。')
    }
    formDialog.value?.close()
    await loadRecords()
  } catch (error) {
    formError.value = errorMessage(error, '保存失败，请检查输入后重试。')
  } finally {
    formBusy.value = false
  }
}

/** 提交过程中不允许关闭原生对话框，避免丢失尚未确认的请求状态。 */
function onFormCancel(event: Event): void {
  if (formBusy.value) event.preventDefault()
}

/** 发布公告；开始时间未到时后端仍会保存发布状态，到点自动生效。 */
async function publish(record: AnnouncementAdmin): Promise<void> {
  if (actionBusyId.value !== null) return
  actionBusyId.value = record.announcementId
  try {
    await publishAnnouncement(record.announcementId)
    notify('公告已发布；开始时间已到即可在首页看到。')
    await loadRecords()
  } catch (error) {
    notify(errorMessage(error, '发布失败，请稍后重试。'))
  } finally {
    actionBusyId.value = null
  }
}

/** 记录待下线公告并要求确认，避免误点导致首页公告立即消失。 */
function askOffline(record: AnnouncementAdmin): void {
  pendingOffline.value = record
  confirmError.value = ''
  confirmOpen.value = true
}

/** 调用下线接口；失败时保留确认窗口和原记录信息。 */
async function confirmOffline(): Promise<void> {
  if (!pendingOffline.value) return
  confirmBusy.value = true
  confirmError.value = ''
  try {
    await offlineAnnouncement(pendingOffline.value.announcementId)
    notify('公告已下线。')
    confirmOpen.value = false
    pendingOffline.value = null
    await loadRecords()
  } catch (error) {
    confirmError.value = errorMessage(error, '下线失败，请稍后重试。')
  } finally {
    confirmBusy.value = false
  }
}

/** 打开删除确认框；只有草稿与已下线公告会渲染删除入口。 */
function askDelete(record: AnnouncementAdmin): void {
  pendingDelete.value = record
  deleteError.value = ''
  deleteOpen.value = true
}

/** 确认删除；成功后关闭确认框并刷新列表，失败保留原记录与错误。 */
async function confirmDelete(): Promise<void> {
  if (!pendingDelete.value || deleteBusy.value) return
  deleteBusy.value = true
  deleteError.value = ''
  try {
    await deleteAnnouncement(pendingDelete.value.announcementId)
    notify('公告已删除。')
    deleteOpen.value = false
    pendingDelete.value = null
    await loadRecords()
  } catch (error) {
    deleteError.value = errorMessage(error, '删除失败，请稍后重试。')
  } finally {
    deleteBusy.value = false
  }
}

/**
 * 计算列表展示状态。
 *
 * 管理端需要区分"已发布但还没到开始时间"和"已发布但已过期"，
 * 否则运营会误以为公告正在展示。判断只用于界面提示，真正是否可见仍以服务端为准。
 */
function displayState(record: AnnouncementAdmin): string {
  if (record.status === 0) return '草稿'
  if (record.status === 2) return '已下线'
  const now = Date.now()
  const start = parseTime(record.startAt)
  const end = record.endAt ? parseTime(record.endAt) : 0
  if (start > 0 && start > now) return '待生效'
  if (end > 0 && end <= now) return '已过期'
  return '展示中'
}

/** 状态徽标样式：展示中用绿色，待生效/草稿用琥珀色，其余用灰色。 */
function stateClass(record: AnnouncementAdmin): string {
  const state = displayState(record)
  if (state === '展示中') return 'ops-status--active'
  if (state === '待生效' || state === '草稿') return 'ops-status--open'
  return 'ops-status--inactive'
}

/** 把 ISO 风格时间转为列表可读文本；空值显示破折号。 */
function formatTime(value: string | null): string {
  if (!value) return '—'
  const normalized = value.replace('T', ' ')
  return normalized.length > 16 ? normalized.slice(0, 16) : normalized
}

/** 把后端时间裁剪到分钟，供时间控件回显。 */
function toInputValue(value: string | null): string {
  if (!value) return ''
  return value.length > 16 ? value.slice(0, 16) : value
}

/**
 * 解析后端时间戳；无效值返回 0，避免 NaN 参与比较导致状态误判。
 *
 * 后端部分接口返回不带时区的 "YYYY-MM-DD HH:mm:ss"，直接交给 new Date 会按浏览器本地时区解析，
 * 运营人员浏览器时区与服务端不一致时，“待生效/已过期”会提前或延后。
 * 因此：已带 Z 或 ±HH:mm 时区的时间原样解析；不带时区的按平台统一时区 UTC+8 解释。
 * 该判断只影响列表展示，公告是否真实可见仍由服务端决定。
 */
function parseTime(value: string): number {
  const normalized = value.trim().replace(' ', 'T')
  const hasTimeZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
  const parsed = Date.parse(hasTimeZone ? normalized : normalized + '+08:00')
  return Number.isNaN(parsed) ? 0 : parsed
}

/**
 * 统一错误文案。
 *
 * 403/404/409 一律展示服务端给出的原因：公告的失败分支（不在角色范围、已被别人下线、
 * 状态已变化）只有服务端知道具体是哪一种，前端套一句「无权管理公告」会把
 * 「公告已被下线」也说成权限问题。
 */
function errorMessage(error: unknown, fallback: string): string {
  return describeApiError(error, fallback)
}

/**
 * 对话框内容延后到页面挂载后再渲染。
 *
 * 发布时间的日期面板在控件挂载时就解析 append-to 选择器，而原生 dialog 的子节点
 * 先挂载、后插入文档：首帧渲染时 #announcement-form-dialog 还不在 document 中，
 * 解析失败会丢失面板并报 teleport 目标错误。页面 mounted 时对话框已插入文档，
 * 此后渲染内部控件即可稳定命中；对话框此时关闭，延后一个渲染周期不可见。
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
 * 公告页样式：本页只需要补两处，其余全部交给公共类——
 * 列表面板、工具栏、表格、状态胶囊、按钮与对话框（16px 圆角玻璃）都来自 operations.css。
 * 这里出现的颜色、字体与圆角一律引用令牌，不声明新的色值。
 */

/*
 * 公告正文是叙述文字，不能沿用 .ops-table__secondary 的等宽字体（等宽只适合单号与编号）。
 * 压成最多两行后截断：标题行保持一眼可扫，完整内容在编辑弹窗里查看。
 */
.announcement-summary {
  display: -webkit-box;
  max-width: 520px;
  overflow: hidden;
  color: var(--ops-muted);
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 400;
  line-height: 1.6;
  white-space: normal;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

/*
 * 正文占满表单两列：它是多行文本，挤在半列里每行只能放十来个字。
 * 类是加在 FormField 根节点上的，作用域属性随组件根元素透传，因此这里能选中内部控件。
 */
.announcement-form__wide {
  grid-column: 1 / -1;
}

.announcement-form__wide .ops-input {
  min-height: 132px;
  resize: vertical;
  line-height: 1.7;
}

/* 小屏两列塌成一列后，跨列声明不应再撑出横向滚动。 */
@media (max-width: 520px) {
  .announcement-form__wide {
    grid-column: auto;
  }

  .announcement-summary {
    max-width: none;
  }
}
</style>
