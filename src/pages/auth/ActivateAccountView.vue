<template>
  <!--
    开通链接落地页：被邀请人从管理员转交的链接打开，在这里设置首次登录密码。
    页面不在运营布局内，只挂 operations-theme 接入 --ops-* 令牌；结构保持
    「单列居中卡片」，与登录页同一套视觉语言。

    权限边界：匿名访问，不建立会话；一次性凭据只从地址栏读取，不写入
    localStorage，也不出现在页面任何可见文案里。
  -->
  <main class="login-page operations-theme">
    <div class="login-stage">
      <div class="login-intro">
        <span class="login-intro__mark" aria-hidden="true">
          <svg viewBox="0 0 20 20">
            <path d="M3.6 9h12.8a6.4 6.4 0 0 1-12.8 0Z" />
            <path d="M7.4 3.4c-.9 1-.9 1.9 0 2.9M12.6 3.4c-.9 1-.9 1.9 0 2.9" />
          </svg>
        </span>
        <span class="login-intro__name">点滴食光</span>
        <span class="login-intro__scope">运营管理端</span>
      </div>

      <section class="auth-card" aria-labelledby="activate-title">
        <header class="card-header">
          <div class="title-row">
            <span class="pass-marker" aria-hidden="true"></span>
            <h1 id="activate-title">{{ title }}</h1>
          </div>
        </header>

        <!-- 凭据缺失或格式不符：不发起请求，直接说明问题与下一步。 -->
        <div v-if="invalidToken" class="form-alert" role="alert">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="10" cy="10" r="7" />
            <path d="M10 6.75v3.75M10 13.25h.01" />
          </svg>
          <span>链接无效或已过期，请联系管理员重新生成。</span>
        </div>

        <!-- 设置成功：密码已写入且凭据已作废，不再保留任何输入。 -->
        <div v-else-if="done" class="login-form">
          <p class="state-note">密码已设置，请返回登录页使用新密码登录。</p>
          <button class="primary-button" type="button" @click="goLogin">去登录</button>
        </div>

        <form v-else class="login-form" novalidate @submit.prevent="submit">
          <div class="field-group">
            <div class="label-row">
              <label for="activate-password">登录密码</label>
              <span class="field-meta">6–64 个字符</span>
            </div>
            <div class="control-box" :class="{ 'is-invalid': !!passwordError }">
              <input
                id="activate-password"
                ref="passwordInput"
                v-model="password"
                type="password"
                autocomplete="new-password"
                maxlength="64"
                placeholder="设置登录密码"
                :disabled="busy"
                :aria-invalid="!!passwordError"
                @input="passwordError = ''"
              />
            </div>
            <span v-if="passwordError" class="field-error" aria-live="polite">{{ passwordError }}</span>
          </div>

          <div class="field-group">
            <label for="activate-confirm">确认密码</label>
            <div class="control-box" :class="{ 'is-invalid': !!confirmError }">
              <input
                id="activate-confirm"
                v-model="confirmPassword"
                type="password"
                autocomplete="new-password"
                maxlength="64"
                placeholder="再次输入密码"
                :disabled="busy"
                :aria-invalid="!!confirmError"
                @input="confirmError = ''"
              />
            </div>
            <span v-if="confirmError" class="field-error" aria-live="polite">{{ confirmError }}</span>
          </div>

          <div v-if="error" class="form-alert" role="alert">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="7" />
              <path d="M10 6.75v3.75M10 13.25h.01" />
            </svg>
            <span>{{ error }}</span>
          </div>

          <button class="primary-button" type="submit" :disabled="busy">
            <span v-if="busy" class="button-spinner" aria-hidden="true"></span>
            <span>{{ busy ? '正在提交' : '完成设置' }}</span>
          </button>
          <div class="aux-actions">
            <button class="text-action" type="button" :disabled="busy" @click="goLogin">返回登录</button>
          </div>
        </form>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { confirmAccountActivation } from '../../api/accountActivation.ts'

/**
 * 开通链接落地页。
 *
 * 职责：校验地址栏中的一次性凭据形态，收集两次一致的登录密码并调用匿名确认接口。
 * 输入与输出：token 来自 `?token=`，密码只作为瞬时请求载荷；成功后展示「去登录」，
 * 失败时在卡片内给出中文提示，不暴露服务端堆栈。
 * 边界：本页不属于管理端运营布局，也不进入登录会话；凭据有效性、账号状态与
 * 密码字节长度均由服务端判定，前端只做形态与非空、一致性校验。
 */
const route = useRoute()
const router = useRouter()

/** 凭据固定为 32 字节的十六进制串（64 位小写），与服务端签发格式一致。 */
const TOKEN_PATTERN = /^[a-f0-9]{64}$/

/** 地址栏中的原始凭据；只取字符串形态，数组或缺失一律视为无效。 */
const token = typeof route.query.token === 'string' ? route.query.token : ''

/** 凭据形态不合法时不提交，避免把明显无效的值发给匿名接口。 */
const invalidToken = computed(() => !TOKEN_PATTERN.test(token))

const password = ref('')
const confirmPassword = ref('')
/** 提交进行中标记，阻止重复提交触发二次消费同一凭据。 */
const busy = ref(false)
/** 密码字段本地校验提示。 */
const passwordError = ref('')
const confirmError = ref('')
/** 接口级错误提示（凭据失效、网络异常等）。 */
const error = ref('')
/** 设置成功标记；成功后清空输入并切换卡片内容。 */
const done = ref(false)

const passwordInput = ref<HTMLInputElement | null>(null)

/** 卡片标题随状态变化，避免同一标题下出现互相矛盾的说明。 */
const title = computed(() => {
  if (invalidToken.value) return '开通链接无效'
  if (done.value) return '密码已设置'
  return '设置登录密码'
})

/**
 * 计算字符串的 UTF-8 字节数。
 *
 * 服务端按 72 字节上限校验密码，中文等多字节字符按字符数限定会放过超长输入，
 * 因此在本地先按字节拦一次，减少一次必然失败的请求。
 */
function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length
}

/**
 * 校验并提交密码设置。
 *
 * 失败行为：凭据一次性消费，任何失败都提示「联系管理员重新生成」，不引导用户
 * 重复提交同一链接；本地校验失败只聚焦对应字段，不发起请求。
 */
async function submit(): Promise<void> {
  if (busy.value || invalidToken.value) return
  error.value = ''
  passwordError.value = ''
  confirmError.value = ''

  if (password.value.length < 6 || password.value.length > 64) {
    passwordError.value = '密码长度需为 6 至 64 个字符'
    passwordInput.value?.focus()
    return
  }
  if (utf8Length(password.value) > 72) {
    passwordError.value = '密码过长，请缩短后再试'
    passwordInput.value?.focus()
    return
  }
  if (password.value !== confirmPassword.value) {
    confirmError.value = '两次输入的密码不一致'
    return
  }

  busy.value = true
  try {
    await confirmAccountActivation({ token, newPassword: password.value })
    // 成功即视为凭据已消费，立即清空内存中的密码与确认值。
    password.value = ''
    confirmPassword.value = ''
    done.value = true
  } catch (caught) {
    error.value = caught instanceof Error ? caught.message : '设置失败，请稍后重试'
  } finally {
    busy.value = false
  }
}

/** 回到登录页；用 replace 避免浏览器后退再次落回已消费的链接。 */
function goLogin(): void {
  void router.replace('/login')
}
</script>

<style scoped>
/*
 * 开通链接页与登录页共用同一套单列卡片观感：
 * 暖白画布、磨砂白卡、深赭主按钮。样式按页内作用域独立声明，
 * 不依赖登录页的 scoped 样式，避免两个页面互相牵制。
 *
 * 令牌对齐：局部变量只是给下面的规则一个短名字，
 * 值全部指向 tokens.css / operations.css 的语义令牌。
 */
.login-page {
  --ink-primary: var(--ops-ink);
  --ink-secondary: var(--ops-ink-secondary);
  --ink-muted: var(--ops-muted);
  --surface-well: var(--ops-surface-sunken);
  --hairline: var(--ops-border);
  --hairline-strong: var(--ops-border-strong);
  --accent: var(--ops-primary);
  --accent-hover: var(--ops-primary-hover);
  --honey: var(--ops-honey);
  --honey-strong: var(--ops-honey-strong);
  --danger: var(--ops-danger);
  --danger-bg: var(--ops-danger-soft);
  --danger-line: var(--ops-danger-line);
  --ease-out: var(--ops-ease);

  position: relative;
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  color: var(--ink-primary);
}

.login-stage {
  display: flex;
  width: 100%;
  flex: 1 1 auto;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 20px;
  padding: 40px 20px 56px;
}

.login-intro {
  display: flex;
  width: 100%;
  max-width: 384px;
  align-items: center;
  gap: 10px;
}

.login-intro__mark {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  border-radius: 9px;
  background: linear-gradient(150deg, var(--honey), var(--honey-strong));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 45%),
    0 3px 10px -4px var(--honey-strong);
}

.login-intro__mark svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: var(--ops-ink);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.login-intro__name {
  color: var(--ink-primary);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0;
}

.login-intro__scope {
  color: var(--ink-muted);
  font-size: 13px;
}

/*
 * 认证主卡片：磨砂玻璃，圆角用浮层那档 16px，进场只做一次淡入上浮。
 * 不支持模糊时保持 94% 白兜底；支持模糊时降到 58%–44%，与登录页、运营区同一通光量。
 */
.auth-card {
  width: 100%;
  max-width: 384px;
  padding: 28px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-popover);
  background: linear-gradient(170deg, var(--ops-glass-strong), var(--ops-glass));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 85%),
    var(--ops-shadow-float);
  animation: activate-card-in var(--ops-dur-slow) var(--ease-out) both;
}

@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .auth-card {
    background: linear-gradient(170deg, rgb(255 255 255 / 58%), rgb(255 255 255 / 44%));
    backdrop-filter: blur(26px) saturate(150%);
    -webkit-backdrop-filter: blur(26px) saturate(150%);
  }
}

@media (prefers-reduced-transparency: reduce) {
  .auth-card {
    background: var(--ops-surface);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
}

@keyframes activate-card-in {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.99);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

.card-header {
  padding-bottom: 16px;
  border-bottom: 1px solid var(--hairline);
}

.title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

/* 标题前唯一的装饰笔画：蜂蜜金短竖条，不承载信息。 */
.pass-marker {
  width: 3px;
  height: 18px;
  flex: 0 0 auto;
  border-radius: var(--ops-radius-pill);
  background: linear-gradient(180deg, var(--honey), var(--honey-strong));
}

.card-header h1 {
  margin: 0;
  color: var(--ink-primary);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 20px;
}

/* 无效凭据与成功态同样用纵向排列，与表单保持同一节奏。 */
.form-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 20px;
  padding: 12px;
  border: 1px solid var(--danger-line);
  border-radius: var(--ops-radius-control);
  color: var(--danger);
  background: var(--danger-bg);
  font-size: 13px;
  line-height: 20px;
}

.form-alert svg {
  width: 16px;
  height: 16px;
  margin-top: 2px;
  flex: 0 0 auto;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

/* 状态说明：只讲发生了什么和下一步做什么。 */
.state-note {
  margin: 0;
  color: var(--ink-secondary);
  font-size: 13px;
  line-height: 20px;
}

.field-group {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.field-group label {
  color: var(--ink-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
}

.field-meta {
  color: var(--ink-muted);
  font-size: 11px;
  line-height: 16px;
}

/* 输入框：半透明白底 + 1px 边，聚焦转深赭并加内描边。 */
.control-box {
  display: flex;
  height: 42px;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  border: 1px solid var(--hairline-strong);
  border-radius: var(--ops-radius-control);
  background: rgb(255 255 255 / 82%);
  transition:
    border-color var(--ops-dur-fast) var(--ease-out),
    box-shadow var(--ops-dur-fast) var(--ease-out);
}

.control-box:hover:not(:focus-within) {
  border-color: var(--ink-muted);
}

.control-box:focus-within {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
}

/* 校验失败整框转暖红，底色降一档仍能读清输入。 */
.control-box.is-invalid {
  border-color: var(--danger);
  background: var(--danger-bg);
}

.control-box.is-invalid:focus-within {
  box-shadow: inset 0 0 0 1px var(--danger);
}

.control-box input {
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  color: var(--ink-primary);
  background: transparent;
  font-size: 14px;
  font-weight: 400;
}

.control-box input::placeholder {
  color: var(--ink-muted);
}

.control-box input:focus-visible {
  outline: none;
}

.control-box input:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

/* 密码不一致时在字段旁补一行说明，视焦点位置而定，不打断填写。 */
.field-error {
  color: var(--danger);
  font-size: 12px;
  line-height: 16px;
}

.text-action {
  padding: 0;
  border: 0;
  color: var(--accent);
  background: transparent;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  cursor: pointer;
  transition: color var(--ops-dur-fast) var(--ease-out);
}

.text-action:hover:not(:disabled) {
  color: var(--accent-hover);
  text-decoration: underline;
}

.text-action:disabled {
  color: var(--ink-muted);
  cursor: wait;
}

.aux-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: -4px;
}

/* 主按钮：深赭实心 + 顶部内高光；悬停上浮 1px，按下回缩，只动 transform。 */
.primary-button {
  display: flex;
  height: 42px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
  padding: 0 20px;
  border: 1px solid var(--accent-hover);
  border-radius: var(--ops-radius-control);
  color: #fff;
  background: linear-gradient(180deg, var(--accent), var(--accent-hover));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 18%),
    var(--ops-shadow-panel);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color var(--ops-dur-fast) var(--ease-out),
    box-shadow var(--ops-dur-fast) var(--ease-out),
    transform var(--ops-dur-fast) var(--ease-out);
}

.primary-button:hover:not(:disabled) {
  background: linear-gradient(180deg, var(--accent-hover), var(--accent-hover));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 22%),
    var(--ops-shadow-hover);
  transform: translateY(-1px);
}

.primary-button:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(0) scale(0.98);
}

.primary-button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.button-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgb(255 255 255 / 35%);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 720ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 560px) {
  .login-stage {
    justify-content: flex-start;
    padding: 24px 16px 32px;
  }
}

/* 减少动态：关闭卡片进场与按钮位移，只保留加载指示。 */
@media (prefers-reduced-motion: reduce) {
  .auth-card {
    animation: none;
  }

  .control-box,
  .primary-button,
  .text-action {
    transition: none;
  }

  .primary-button:hover:not(:disabled),
  .primary-button:active:not(:disabled) {
    transform: none;
  }
}
</style>
