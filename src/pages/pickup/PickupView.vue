<template>
  <main class="ops-page" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <div>
        <h1 id="page-title">取餐核销</h1>
      </div>
    </section>

    <section class="ops-panel pickup-panel" aria-labelledby="pickup-form-title">
      <!-- 头部只保留图标与标题：图标是蜂蜜金装饰底，不承载信息。 -->
      <header class="pickup-panel__intro">
        <span class="pickup-panel__mark" aria-hidden="true">
          <svg viewBox="0 0 20 20">
            <path d="M4 10.5 8 14.5 16 6" />
          </svg>
        </span>
        <h2 id="pickup-form-title">核对取餐码</h2>
      </header>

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
          {{ codeError || '输入后需二次确认' }}
        </p>
      </form>

      <div v-if="result" class="pickup-result" role="status">
        <div class="pickup-result__copy">
          <span class="pickup-result__mark" aria-hidden="true">
            <svg viewBox="0 0 20 20">
              <path d="M4 10.5 8 14.5 16 6" />
            </svg>
          </span>
          <div>
            <h2>{{ result.orderNo || `订单 ${result.orderId}` }} 已更新为{{ result.status }}</h2>
            <p>本次应交付 {{ result.totalQuantity }} 份，交付后可继续核销下一单。</p>
            <ul v-if="result.items?.length" class="pickup-items">
              <li v-for="line in result.items" :key="line.itemId" class="pickup-items__line">
                <span>
                  {{ line.productName || '菜品' }}
                  <span v-if="line.specificationText" class="pickup-items__spec"
                    >（{{ line.specificationText }}）</span
                  >
                </span>
                <span class="pickup-items__qty">× {{ line.fulfillableQuantity }}</span>
              </li>
            </ul>
            <p v-else class="pickup-items__empty">历史订单没有菜品明细，请按订单号核对。</p>
          </div>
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
 * 职责：校验六位数字取餐码，二次确认后调用订单服务核销，并展示订单号与交付菜品明细。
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
    notify(`${result.value.orderNo || `订单 ${result.value.orderId}`} 已核销，共 ${result.value.totalQuantity} 份。`)
    window.dispatchEvent(new Event('admin-todo-changed'))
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
 * 取餐核销页私有样式。
 *
 * 页面只有一张卡片：核对表单 + 核销结果。卡片骨架用公共 .ops-panel
 * （玻璃底、12px 圆角、贴地阴影），这里只补本页特有的三块排版：
 * 1. 头部：蜂蜜金图标底 + 17px 标题，作为「核销」动作的视觉锚点；
 * 2. 取餐码输入：56px 高、等宽 30px、固定字距，六位数字逐位对齐便于核对；
 * 3. 核销结果：成功色玻璃条，200ms 淡入上浮，避免成功后整块内容生硬弹出。
 * 颜色、圆角、阴影、时长一律引用 --ops-* 令牌，页面内不写死十六进制色值。
 */
.pickup-panel {
  max-width: 720px;
  padding: 26px 28px 28px;
}

/* 图标与标题同一基线；不附加副标题，页面文案只保留字段名与动作。 */
.pickup-panel__intro {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 图标底只做装饰：蜂蜜金软底 + 内侧一道金色描边，与指标卡图标同语言。 */
.pickup-panel__mark {
  display: grid;
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 11px;
  color: var(--ops-honey-strong);
  background: linear-gradient(150deg, var(--ops-glass-strong), var(--ops-honey-soft));
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
}

.pickup-panel__mark svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.pickup-panel__intro h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.pickup-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 22px;
}

.pickup-label {
  color: var(--ops-ink-secondary);
  font-size: 12px;
  font-weight: 500;
}

.pickup-code-row {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

/*
 * 取餐码框：与 .ops-input 保持同一套描边与聚焦反馈（主色描边 + 3px 低透明度焦点环），
 * 只放大高度与字号——窗口人员要在嘈杂环境下逐位报码，字大到不会看串。
 * 这里不另写 outline：键盘聚焦时全局 :focus-visible 会补一圈主色描边，两套规则不冲突。
 */
.pickup-code-input {
  width: 240px;
  height: 56px;
  padding: 0 16px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink);
  background: var(--ops-glass);
  font-family: var(--font-mono);
  font-size: 30px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: 0.16em;
  transition:
    border-color var(--ops-dur-fast) var(--ops-ease),
    background-color var(--ops-dur-fast) var(--ops-ease),
    box-shadow var(--ops-dur-fast) var(--ops-ease);
}

.pickup-code-input:hover:not(:focus) {
  border-color: var(--ops-border-strong);
  background: var(--ops-surface);
}

.pickup-code-input:focus {
  border-color: var(--ops-primary);
  box-shadow: var(--ops-focus-ring-inset);
  outline: none;
}

/* 占位符比常规输入更淡：000000 只是位数提示，不该读成已输入的内容。 */
.pickup-code-input::placeholder {
  color: var(--ops-muted);
  opacity: 0.45;
}

.pickup-code-row :deep(.ops-button) {
  min-height: 56px;
  padding: 0 22px;
}

/*
 * 核销结果条：用成功色而不是蜂蜜金——它是「已完成」的状态反馈，
 * 蜂蜜金在本项目里只表示可操作，两者不能混用。
 * 玻璃底叠成功色软底，滚动的页面底色仍能透上来。
 */
.pickup-result {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 26px;
  padding: 16px 18px;
  border: 1px solid var(--ops-success-line);
  border-radius: var(--ops-radius-card);
  background: linear-gradient(165deg, var(--ops-glass-strong), var(--ops-success-soft));
  box-shadow: var(--ops-shadow-panel);
  animation: pickup-result-in var(--ops-dur-base) var(--ops-ease) both;
}

@keyframes pickup-result-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

/* 减少动态时改用的纯淡入曲线，只动透明度。 */
@keyframes pickup-result-fade {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

.pickup-result__copy {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
}

/* 结果图标：实白圆底 + 成功色描边，压住渐变底后仍是清晰的一枚勾。 */
.pickup-result__mark {
  display: grid;
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: var(--ops-success);
  background: var(--ops-surface);
  box-shadow: inset 0 0 0 1px var(--ops-success-line);
}

.pickup-result__mark svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.pickup-result h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 15px;
  font-weight: 600;
}

.pickup-result p {
  margin: 2px 0 0;
  color: var(--ops-ink-secondary);
  font-size: 12.5px;
}

/* 交付清单：菜名与份数一行一对，份数靠右对齐，扫读时不会串行。 */
.pickup-items {
  margin: 8px 0 0;
  padding: 8px 10px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-control);
  background: var(--ops-glass);
  list-style: none;
}

.pickup-items__line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 2px 0;
  color: var(--ops-ink);
  font-size: 12.5px;
}

.pickup-items__spec {
  color: var(--ops-muted);
}

.pickup-items__qty {
  color: var(--ops-ink-secondary);
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.pickup-items__empty {
  margin-top: 6px;
  color: var(--ops-muted);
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
    gap: 14px;
  }
}

/* 减少动态：结果条只做淡入，不再位移。 */
@media (prefers-reduced-motion: reduce) {
  .pickup-result {
    animation-name: pickup-result-fade;
  }
}
</style>
