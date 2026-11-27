<template>
  <main class="login-page">
    <section class="login-brief" aria-labelledby="brand-title">
      <header class="brief-brand">
        <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
        <span>校园点餐 · 运营管理</span>
      </header>

      <div class="brief-copy">
        <h1 id="brand-title">运营管理端</h1>
        <p>按岗位划分餐厅、档口与平台范围。登录后只进入你负责的部分，角色不能在前端切换。</p>
      </div>

      <ul class="role-list" aria-label="岗位与可见范围">
        <li class="role-row">
          <span class="role-index" aria-hidden="true">01</span>
          <span class="role-body">
            <strong>档口负责人</strong>
            <small>菜单、库存与取餐核销</small>
          </span>
          <span class="role-scope">本档口</span>
        </li>
        <li class="role-row">
          <span class="role-index" aria-hidden="true">02</span>
          <span class="role-body">
            <strong>餐厅经理</strong>
            <small>档口、退款与评价</small>
          </span>
          <span class="role-scope">本餐厅</span>
        </li>
        <li class="role-row">
          <span class="role-index" aria-hidden="true">03</span>
          <span class="role-body">
            <strong>总经理</strong>
            <small>经营报表与优惠券</small>
          </span>
          <span class="role-scope">全平台</span>
        </li>
        <li class="role-row">
          <span class="role-index" aria-hidden="true">04</span>
          <span class="role-body">
            <strong>系统管理员</strong>
            <small>账号、工单与公告</small>
          </span>
          <span class="role-scope">平台治理</span>
        </li>
      </ul>

      <p class="brief-footer">内部运营入口 · 账号由系统管理员开通</p>
    </section>

    <section class="login-panel" aria-labelledby="login-title">
      <div class="panel-inner">
        <div class="mobile-brand">
          <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
          校园点餐 · 运营管理
        </div>
        <div class="form-heading">
          <h2 id="login-title">登录管理端</h2>
          <p>使用十位用户号或邮箱进入你负责的工作区</p>
        </div>

        <form
          class="login-form"
          novalidate
          @submit.prevent="submitLogin"
          @keydown.enter="
            (event) => {
              if (event.isComposing) event.preventDefault()
            }
          "
        >
          <div class="field-group">
            <label for="account">用户号或邮箱</label>
            <div class="input-wrap">
              <span class="field-icon user-icon" aria-hidden="true"></span>
              <input
                id="account"
                ref="accountInput"
                v-model="account"
                name="account"
                type="text"
                autocomplete="username"
                autocapitalize="none"
                :spellcheck="false"
                maxlength="254"
                placeholder="请输入十位用户号或邮箱"
                :disabled="auth.busy"
                :aria-invalid="!!accountError"
                aria-describedby="account-hint"
                @input="accountError = ''"
              />
            </div>
            <span
              id="account-hint"
              class="field-hint"
              :class="{ 'error-text': accountError }"
              aria-live="polite"
              >{{ accountError || '十位用户号或邮箱，昵称不能用于登录' }}</span
            >
          </div>

          <!-- 错误提示元素带 v-if，aria-describedby 必须同步按条件绑定，避免引用未渲染的 id。 -->
          <div class="field-group">
            <div class="label-row"><label for="password">密码</label></div>
            <div class="input-wrap">
              <span class="field-icon lock-icon" aria-hidden="true"></span>
              <input
                id="password"
                ref="passwordInput"
                v-model="password"
                name="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                maxlength="64"
                placeholder="请输入密码"
                :disabled="auth.busy"
                :aria-invalid="!!passwordError"
                :aria-describedby="passwordError ? 'password-hint' : undefined"
                @input="passwordError = ''"
              />
              <button
                class="visibility-button"
                type="button"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                :aria-pressed="showPassword"
                :disabled="auth.busy"
                @click="showPassword = !showPassword"
              >
                <svg v-if="showPassword" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A10.7 10.7 0 0112 5c5 0 8.5 4.2 9.5 7-.4 1.1-1.3 2.5-2.6 3.7M6.2 6.3C3.8 7.8 2.7 10 2.5 12c.5 1.4 2.2 4 5.7 5.8A10.3 10.3 0 0012 19c.7 0 1.4-.1 2-.2"
                  />
                </svg>
                <svg v-else viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            </div>
            <span
              v-if="passwordError"
              id="password-hint"
              class="field-hint error-text"
              role="status"
              >{{ passwordError }}</span
            >
          </div>

          <div class="field-group captcha-group">
            <div class="label-row">
              <label for="captcha">图片验证码</label
              ><span class="field-hint">看不清？点击图片更换</span>
            </div>
            <div class="captcha-row">
              <div class="input-wrap captcha-input-wrap">
                <span class="field-icon captcha-icon" aria-hidden="true"></span>
                <input
                  id="captcha"
                  ref="captchaInput"
                  v-model="captchaCode"
                  name="captcha"
                  type="text"
                  autocomplete="off"
                  inputmode="text"
                  maxlength="8"
                  placeholder="输入验证码"
                  :disabled="auth.busy"
                  :aria-invalid="!!captchaCodeError"
                  :aria-describedby="captchaError || captchaCodeError ? 'captcha-hint' : undefined"
                  @input="captchaCodeError = ''"
                />
              </div>
              <button
                class="captcha-image-button"
                type="button"
                :disabled="captchaLoading || auth.busy"
                aria-label="更换图片验证码"
                @click="loadCaptcha"
              >
                <img v-if="captchaImage" :src="captchaImage" alt="图片验证码，点击更换" />
                <span v-else class="captcha-placeholder">{{
                  captchaLoading ? '正在加载' : '点击重试'
                }}</span>
              </button>
            </div>
            <span
              v-if="captchaError || captchaCodeError"
              id="captcha-hint"
              class="inline-hint error-text"
              role="status"
              >{{ captchaError || captchaCodeError }}</span
            >
          </div>

          <p v-if="formError" class="form-alert" role="alert">
            <span aria-hidden="true">!</span>{{ formError }}
          </p>

          <button class="submit-button" type="submit" :disabled="auth.busy || captchaLoading">
            <span v-if="auth.busy" class="button-spinner" aria-hidden="true"></span>
            {{ auth.busy ? '正在验证…' : '登录管理端' }}
            <svg v-if="!auth.busy" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 10h11M10 5l5 5-5 5" />
            </svg>
          </button>
        </form>

        <div class="security-note">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <rect x="4" y="8.5" width="12" height="8" rx="2" />
            <path d="M7 8.5V6a3 3 0 016 0v2.5" />
          </svg>
          <span>仅限授权运营账号，登录记录会留存</span>
        </div>
        <p class="panel-footer">忘记密码或账号被停用，请联系系统管理员</p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '../../auth/errors.ts'
import type { Captcha } from '../../auth/contracts.ts'
import { authSession } from '../../auth/runtime.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 管理端登录页。
 *
 * 职责：完成字段校验、获取一次性验证码，并通过认证 Store 建立会话。
 * 角色门禁不在页面内判断：登录成功后 AuthSession 会用服务端资料校验角色，
 * 非管理角色会被清会话并抛出错误，因此这里只需展示服务端返回的失败原因。
 * 边界：每次登录尝试都会消费验证码，失败后必须重新获取；密码与验证码不会留存。
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
/** 用户号或邮箱输入值，提交前会去空格并转小写。 */
const account = ref('')
/** 密码输入值，登录失败或成功后立即清空，不写入任何持久化存储。 */
const password = ref('')
/** 用户输入的验证码文本，切换验证码时必须清空。 */
const captchaCode = ref('')
/** 服务端下发的一次性验证码，包含 ID 与图片；加载失败时为 null。 */
const captcha = ref<Captcha | null>(null)
/** 验证码请求进行中标记，用于禁用提交和更换按钮。 */
const captchaLoading = ref(false)
/** 是否明文显示密码，仅影响输入框类型。 */
const showPassword = ref(false)
/** 表单级错误：登录失败、验证码缺失等无法归属到单个字段的提示。 */
const formError = ref('')
/** 验证码接口本身的错误，与用户输入错误分开提示。 */
const captchaError = ref('')
/** 账号字段的本地校验错误。 */
const accountError = ref('')
/** 密码字段的本地校验错误。 */
const passwordError = ref('')
/** 验证码字段的本地校验错误。 */
const captchaCodeError = ref('')
const accountInput = ref<HTMLInputElement | null>(null)
const passwordInput = ref<HTMLInputElement | null>(null)
const captchaInput = ref<HTMLInputElement | null>(null)
/** 当前验证码请求的取消句柄；重新加载或离开页面时用它丢弃过期响应。 */
let captchaRequest: AbortController | null = null
/** 验证码图片的 data URL，未加载成功时为空串。 */
const captchaImage = computed(() => captcha.value?.imageBase64 ?? '')

onMounted(() => {
  void loadCaptcha()
})

onUnmounted(() => {
  // 离开登录页后取消验证码请求，防止过期响应继续更新已经卸载的表单。
  captchaRequest?.abort()
})

/** 获取一次性图片验证码；失败时保留可操作的重试入口。 */
async function loadCaptcha(): Promise<void> {
  captchaRequest?.abort()
  const request = new AbortController()
  captchaRequest = request
  captchaLoading.value = true
  captchaError.value = ''
  // 旧验证码不可继续提交，加载失败时也不能留下旧图片和旧标识。
  captcha.value = null
  captchaCode.value = ''
  captchaCodeError.value = ''
  try {
    const nextCaptcha = await authSession.fetchCaptcha(request.signal)
    if (!request.signal.aborted) captcha.value = nextCaptcha
  } catch (error) {
    if (request.signal.aborted) return
    captchaError.value = error instanceof Error ? error.message : '验证码暂时无法加载。'
  } finally {
    if (captchaRequest === request) captchaLoading.value = false
  }
}

/** 先完成字段校验，再通过认证状态统一入口提交。 */
async function submitLogin(): Promise<void> {
  // 同一表单只允许一个登录请求，避免一次性验证码被连续消费。
  if (auth.busy || captchaLoading.value) return
  formError.value = ''
  accountError.value = ''
  passwordError.value = ''
  captchaCodeError.value = ''

  const normalizedAccount = account.value.trim().toLowerCase()
  if (!normalizedAccount) {
    accountError.value = '请输入用户号或邮箱。'
    accountInput.value?.focus()
    return
  }
  if (
    !/^\d{10}$/.test(normalizedAccount) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedAccount)
  ) {
    accountError.value = '请输入十位用户号或有效邮箱，昵称不能用于登录。'
    accountInput.value?.focus()
    return
  }
  if (!password.value) {
    passwordError.value = '请输入密码。'
    passwordInput.value?.focus()
    return
  }
  if (!captcha.value) {
    formError.value = '请先获取图片验证码。'
    return
  }
  if (!captchaCode.value.trim()) {
    captchaCodeError.value = '请输入图片中的验证码。'
    captchaInput.value?.focus()
    return
  }

  try {
    await auth.signIn({
      account: normalizedAccount,
      password: password.value,
      captchaId: captcha.value.captchaId,
      captchaCode: captchaCode.value.trim(),
    })
    password.value = ''
    await router.replace(safeRedirect(route.query.redirect))
  } catch (error) {
    formError.value = messageFor(error)
    // 失败后保留账号便于纠正输入，但不保留密码；下一次必须重新填写验证码。
    password.value = ''
    showPassword.value = false
    // 后端每次登录尝试都会消费验证码，失败后必须重新获取。
    await loadCaptcha()
  }
}

/** 仅允许站内相对路径作为登录后的跳转地址。 */
function safeRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/'
  try {
    const destination = new URL(value, window.location.origin)
    if (destination.origin !== window.location.origin || destination.pathname === '/login')
      return '/'
    return `${destination.pathname}${destination.search}${destination.hash}`
  } catch {
    return '/'
  }
}

/** 将认证、限流和网络错误转换成表单内的中文恢复提示。 */
function messageFor(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return '账号或密码不正确，请重新输入。'
  if (error instanceof ApiError && error.status === 429) return '尝试次数过多，请稍后再试。'
  return error instanceof Error ? error.message : '登录失败，请稍后重试。'
}
</script>

<style scoped>
/* 页面私有样式：仅作用于本页面，公共布局与共享元素样式保留在 src/assets 中。 */
.login-page {
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(430px, 0.88fr);
  min-height: 100vh;
  background: var(--color-surface);
}

.login-brief {
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  padding: clamp(28px, 3.5vw, 48px) clamp(32px, 5vw, 72px);
  border-right: 1px solid #ded8c9;
  background: #f2eee3;
}

.brief-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--color-panel);
  font-size: 13px;
  font-weight: 500;
}

.brand-mark {
  position: relative;
  display: inline-flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  gap: 2px;
  flex: 0 0 auto;
  border-radius: var(--radius-control);
  background: var(--color-panel);
}

.brand-mark span {
  width: 3px;
  height: 12px;
  border-radius: 2px;
  background: #f2eee3;
}

.brand-mark span:nth-child(2) {
  height: 17px;
}

.brand-mark span:nth-child(3) {
  height: 8px;
}

.brief-copy {
  max-width: 540px;
  margin: clamp(48px, 9vh, 96px) 0 0;
}

.brief-copy h1 {
  margin: 0;
  color: var(--color-panel);
  font-size: clamp(36px, 4vw, 56px);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.brief-copy p {
  max-width: 460px;
  margin: 20px 0 0;
  color: #5c6b64;
  font-size: 14px;
  line-height: 1.9;
}

.role-list {
  max-width: 560px;
  margin: 48px 0 0;
  padding: 0;
  list-style: none;
}

.role-row {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  padding: 14px 0;
  border-top: 1px solid #ded8c9;
}

.role-row:last-child {
  border-bottom: 1px solid #ded8c9;
}

.role-index {
  color: #8b8f86;
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.role-body strong {
  display: block;
  color: #1f2a26;
  font-size: 14px;
  font-weight: 500;
}

.role-body small {
  display: block;
  margin-top: 2px;
  color: #6b756f;
  font-size: 12px;
  line-height: 1.6;
}

.role-scope {
  color: #6b5a33;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}

.brief-footer {
  margin: auto 0 0;
  padding-top: 32px;
  color: #8b8f86;
  font-size: 12px;
}

.login-panel {
  display: flex;
  min-height: 100vh;
  align-items: center;
  justify-content: center;
  padding: 48px clamp(24px, 5vw, 72px);
  background: var(--color-surface);
}

.panel-inner {
  width: min(100%, 380px);
}

.mobile-brand {
  display: none;
}

.form-heading {
  margin-bottom: 32px;
}

.form-heading h2 {
  margin: 0;
  color: var(--color-panel);
  font-size: 32px;
  font-weight: 500;
  letter-spacing: -0.01em;
}

.form-heading > p:last-child {
  margin: 10px 0 0;
  color: var(--color-muted);
  font-size: 14px;
  line-height: 1.6;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.field-group {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
}

.field-group label {
  color: var(--color-ink);
  font-size: 13px;
  font-weight: 500;
}

.input-wrap {
  display: flex;
  height: 44px;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.input-wrap:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 16%, transparent);
}

.input-wrap input {
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  color: var(--color-ink);
  background: transparent;
  font-size: 14px;
}

.input-wrap input::placeholder {
  color: var(--color-muted);
}

.input-wrap input:focus-visible {
  outline: none;
}

.input-wrap:has(input:focus-visible) {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.input-wrap input:disabled {
  cursor: not-allowed;
}

.field-icon {
  position: relative;
  display: block;
  width: 17px;
  height: 17px;
  flex: 0 0 auto;
  color: var(--color-muted);
}

.user-icon::before {
  position: absolute;
  top: 1px;
  left: 5px;
  width: 7px;
  height: 7px;
  border: 1.5px solid currentcolor;
  border-radius: 50%;
  content: '';
}

.user-icon::after {
  position: absolute;
  bottom: 0;
  left: 2px;
  width: 13px;
  height: 7px;
  border: 1.5px solid currentcolor;
  border-radius: 9px 9px 4px 4px;
  content: '';
}

.lock-icon::before {
  position: absolute;
  top: 7px;
  left: 2px;
  width: 13px;
  height: 9px;
  border: 1.5px solid currentcolor;
  border-radius: 3px;
  content: '';
}

.lock-icon::after {
  position: absolute;
  top: 1px;
  left: 5px;
  width: 7px;
  height: 9px;
  border: 1.5px solid currentcolor;
  border-bottom: 0;
  border-radius: 7px 7px 0 0;
  content: '';
}

.captcha-icon::before,
.captcha-icon::after {
  position: absolute;
  width: 6px;
  height: 6px;
  border: 1.4px solid currentcolor;
  border-radius: 2px;
  content: '';
}

.captcha-icon::before {
  top: 2px;
  left: 2px;
  box-shadow:
    7px 7px 0 -1px white,
    7px 7px 0 0 currentcolor;
}

.captcha-icon::after {
  right: 2px;
  bottom: 2px;
}

.field-hint,
.inline-hint {
  color: var(--color-muted);
  font-size: 12px;
}

.label-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.visibility-button {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 auto;
  place-items: center;
  border: 0;
  border-radius: var(--radius-control);
  color: var(--color-muted);
  background: transparent;
  cursor: pointer;
}

.visibility-button:hover {
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--color-surface));
}

.visibility-button:disabled,
.captcha-image-button:disabled {
  cursor: wait;
}

.visibility-button svg {
  width: 19px;
  height: 19px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.captcha-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
}

.captcha-input-wrap {
  flex: 1 1 auto;
}

.captcha-image-button {
  display: grid;
  width: 128px;
  height: 44px;
  flex: 0 0 128px;
  place-items: center;
  overflow: hidden;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-surface);
  cursor: pointer;
}

.captcha-image-button:hover {
  border-color: var(--color-primary);
}

.captcha-image-button img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.captcha-placeholder {
  color: var(--color-muted);
  font-size: 12px;
}

.error-text {
  color: var(--color-danger);
}

.form-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: -4px 0 0;
  padding: 10px 12px;
  border: 1px solid #e5cfcb;
  border-radius: 8px;
  color: var(--color-danger);
  background: #faf1ef;
  font-size: 12px;
  line-height: 1.6;
}

.form-alert > span {
  display: grid;
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  background: var(--color-danger);
  font-size: 11px;
  font-weight: 500;
}

.button-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgb(255 255 255 / 42%);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 720ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.security-note {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 28px;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.6;
}

.security-note svg {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.panel-footer {
  margin: 10px 0 0;
  color: var(--color-muted);
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 980px) {
  .login-page {
    grid-template-columns: minmax(0, 1fr) minmax(400px, 0.92fr);
  }

  .login-brief {
    padding: 32px;
  }

  .brief-copy h1 {
    font-size: 36px;
  }
}

@media (max-width: 860px) {
  .login-page {
    display: block;
    min-height: 100svh;
  }

  .login-brief {
    display: none;
  }

  .login-panel {
    min-height: 100svh;
    padding: 32px 24px;
  }

  .panel-inner {
    max-width: 430px;
    margin: auto;
  }

  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 40px;
    color: var(--color-panel);
    font-size: 13px;
    font-weight: 500;
  }

  .mobile-brand .brand-mark {
    width: 32px;
    height: 32px;
  }
}

@media (max-width: 480px) {
  .login-panel {
    padding: 28px 22px;
  }

  .form-heading {
    margin-bottom: 28px;
  }

  .form-heading h2 {
    font-size: 27px;
  }

  .captcha-image-button {
    width: 116px;
    flex-basis: 116px;
  }
}
</style>
