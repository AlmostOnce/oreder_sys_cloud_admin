<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <p class="ops-kicker">取餐履约</p>
        <h1 id="page-title">取餐核销</h1>
        <p class="ops-page-lead">输入学生出示的六位取餐码。核销后订单立即变为已完成，不能撤销。</p>
      </div>
    </section>

    <section class="ops-panel pickup-panel" aria-labelledby="pickup-form-title">
      <div class="pickup-panel__intro">
        <p class="ops-kicker">窗口操作</p>
        <h2 id="pickup-form-title">核对取餐码</h2>
        <p>仅可核销当前账号管理范围内的待取货订单，其他窗口的订单会提示取餐码无效。</p>
      </div>

      <form class="pickup-form" novalidate @submit.prevent="askVerify">
        <label class="pickup-label" for="pickup-code">六位取餐码</label>
        <div class="pickup-code-row">
          <input
            id="pickup-code"
            ref="codeInput"
            v-model="code"
            class="pickup-code-input"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="6"
            placeholder="000000"
            :disabled="busy"
            :aria-invalid="!!codeError"
            aria-describedby="pickup-code-hint"
            @input="onCodeInput"
          />
          <BaseButton type="submit" :loading="busy" :disabled="busy">核对取餐码</BaseButton>
        </div>
        <p
          id="pickup-code-hint"
          :class="codeError ? 'ops-field__error' : 'ops-field__hint'"
          aria-live="polite"
        >
          {{ codeError || '取餐码为订单详情中的六位数字，输入后需二次确认' }}
        </p>
      </form>

      <div v-if="result" class="pickup-result" role="status">
        <div>
          <p class="ops-kicker">核销完成</p>
          <h2>订单 {{ result.orderId }} 已更新为{{ result.status }}</h2>
          <p>请将餐品交付学生；如需继续核销，输入下一个取餐码。</p>
        </div>
        <BaseButton variant="neutral" @click="startNext">继续核销</BaseButton>
      </div>
    </section>

    <ConfirmDialog
      v-model:open="confirmOpen"
      title="确认核销取餐码"
      :description="confirmDescription"
      confirm-label="确认核销"
      :loading="busy"
      :error="confirmError"
      @confirm="confirmVerify"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { describeApiError } from '../../api/http.ts'
import { verifyPickup, type PickupVerifyResult } from '../../api/orders.ts'
import { notify } from '../../admin/feedback.ts'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'

/**
 * 取餐核销页。
 *
 * 职责：校验六位数字取餐码，二次确认后调用订单服务核销，并展示订单摘要。
 * 权限：仅档口负责人与餐厅经理可进入；具体窗口范围由订单服务校验，
 * 前端不根据角色推断可核销的订单。
 * 边界：核销不可撤销，因此必须经过确认对话框；请求期间禁止重复提交。
 */
/** 当前输入的取餐码，只保留数字。 */
const code = ref('')
/** 服务端核销结果；为 null 表示尚未成功核销。 */
const result = ref<PickupVerifyResult | null>(null)
/** 字段校验或服务端核销错误。 */
const codeError = ref('')
/** 请求进行中标记，用于禁用输入与按钮。 */
const busy = ref(false)
/** 二次确认对话框开关。 */
const confirmOpen = ref(false)
/** 确认对话框内的服务端错误。 */
const confirmError = ref('')
const codeInput = ref<HTMLInputElement | null>(null)
/** 确认文案中重复展示取餐码，避免误核销相邻订单。 */
const confirmDescription = computed(
  () => `将为取餐码 ${code.value} 办理核销，订单状态会变为已完成，此操作不可撤销。`,
)

/** 输入时过滤非数字字符；长度超过 6 位直接截断。 */
function onCodeInput(): void {
  code.value = code.value.replace(/\D/g, '').slice(0, 6)
  codeError.value = ''
}

/** 校验通过后打开二次确认，不直接发送请求。 */
function askVerify(): void {
  result.value = null
  if (!/^\d{6}$/.test(code.value)) {
    codeError.value = '请输入六位数字取餐码。'
    codeInput.value?.focus()
    return
  }
  confirmError.value = ''
  confirmOpen.value = true
}

/** 确认后调用核销接口；成功时关闭对话框并展示结果。 */
async function confirmVerify(): Promise<void> {
  if (busy.value) return
  busy.value = true
  confirmError.value = ''
  try {
    result.value = await verifyPickup(code.value)
    confirmOpen.value = false
    notify(`订单 ${result.value.orderId} 已核销。`)
  } catch (error) {
    confirmError.value = describeApiError(error, '核销失败，请稍后重试。', {
      forbidden: '当前账号没有核销此窗口订单的权限。',
      notFound: '取餐码无效或订单不可核销。',
      conflict: '订单状态已变化，只有待取货订单可以核销。',
    })
  } finally {
    busy.value = false
  }
}

/** 清空输入并把焦点交回取餐码框，便于连续核销。 */
function startNext(): void {
  result.value = null
  codeError.value = ''
  code.value = ''
  codeInput.value?.focus()
}
</script>

<style scoped>
/*
 * 取餐核销页：表单保持单列，取餐码使用等宽大字号，
 * 让窗口人员在嘈杂环境下也能快速核对数字。
 */
.pickup-panel {
  max-width: 720px;
  padding: 28px;
}

.pickup-panel__intro h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 18px;
  font-weight: 600;
}

.pickup-panel__intro p:last-child {
  max-width: 560px;
  margin: 6px 0 0;
  color: var(--ops-muted);
  font-size: 13px;
  line-height: 1.7;
}

.pickup-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 24px;
}

.pickup-label {
  color: var(--ops-ink);
  font-size: 12px;
  font-weight: 500;
}

.pickup-code-row {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.pickup-code-input {
  width: 220px;
  height: 52px;
  padding: 0 16px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  background: var(--ops-surface);
  font-family: var(--font-mono);
  font-size: 28px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: 0.12em;
}

.pickup-code-input:focus-visible {
  border-color: var(--ops-primary);
  outline: 2px solid var(--ops-primary);
  outline-offset: 2px;
}

.pickup-code-input::placeholder {
  color: var(--ops-muted);
  opacity: 0.55;
}

.pickup-code-row :deep(.ops-button) {
  min-height: 52px;
  padding: 0 20px;
}

.pickup-result {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-top: 28px;
  padding: 20px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface-sunken);
}

.pickup-result h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 16px;
  font-weight: 600;
}

.pickup-result p:last-child {
  margin: 4px 0 0;
  color: var(--ops-muted);
  font-size: 13px;
  line-height: 1.7;
}

@media (max-width: 640px) {
  .pickup-panel {
    padding: 20px;
  }

  .pickup-code-row {
    flex-direction: column;
  }

  .pickup-code-input {
    width: 100%;
  }

  .pickup-result {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
