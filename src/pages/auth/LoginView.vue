<template>
  <main class="login-page">
    <div class="page-glow" aria-hidden="true"></div>

    <div class="app-window">
      <header class="window-bar">
        <div class="window-brand">
          <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <circle cx="20" cy="21" r="14" stroke="#E4572E" stroke-width="2.2" />
            <circle cx="20" cy="21" r="8" stroke="#E4572E" stroke-width="1.4" opacity="0.6" />
            <path d="M8 6 33 12" stroke="#F2A93B" stroke-width="2.2" stroke-linecap="round" />
          </svg>
          <span>校园点餐 · 管理端</span>
        </div>
        <span class="window-meta">内部系统 · 仅限授权账号</span>
      </header>

      <div class="window-body">
        <section class="notice" aria-labelledby="brand-title">
          <svg class="plate-art" viewBox="0 0 640 640" fill="none" aria-hidden="true">
            <circle pathLength="1" cx="320" cy="338" r="248" stroke="#E4572E" stroke-width="2.4" />
            <circle
              pathLength="1"
              cx="320"
              cy="338"
              r="206"
              stroke="#E4572E"
              stroke-width="1.2"
              opacity="0.5"
            />
            <circle
              pathLength="1"
              cx="320"
              cy="338"
              r="118"
              stroke="#E4572E"
              stroke-width="2"
              opacity="0.85"
            />
            <path
              pathLength="1"
              d="M112 128 570 250"
              stroke="#F2A93B"
              stroke-width="6"
              stroke-linecap="round"
            />
            <path
              pathLength="1"
              d="M126 186 584 308"
              stroke="#F2A93B"
              stroke-width="4"
              stroke-linecap="round"
              opacity="0.85"
            />
            <path
              pathLength="1"
              d="M256 214c8-26 32-42 64-42s56 16 64 42"
              stroke="#E4572E"
              stroke-width="2"
              stroke-linecap="round"
              opacity="0.55"
            />
            <path
              pathLength="1"
              d="M286 158v-38M320 150v-52M354 158v-38"
              stroke="#E4572E"
              stroke-width="2"
              stroke-linecap="round"
              opacity="0.4"
            />
          </svg>

          <header class="brand">
            <svg class="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <circle cx="20" cy="21" r="14" stroke="#E4572E" stroke-width="2.2" />
              <circle cx="20" cy="21" r="8" stroke="#E4572E" stroke-width="1.4" opacity="0.6" />
              <path d="M8 6 33 12" stroke="#F2A93B" stroke-width="2.2" stroke-linecap="round" />
            </svg>
            <span>校园点餐 · 运营管理</span>
          </header>

          <div class="notice-copy">
            <p class="eyebrow">食堂运营 · 岗位入口</p>
            <h1 id="brand-title">食堂运营<br />管理端</h1>
            <p class="notice-deck">
              档口、菜单、取餐核销、退款与评价。登录后按岗位进入对应范围，角色不能在前端切换。
            </p>
            <p class="notice-scope">
              <span>档口</span><i aria-hidden="true"></i><span>餐厅</span><i aria-hidden="true"></i
              ><span>平台</span><em>权限由服务端判定</em>
            </p>
          </div>

          <footer class="notice-footer">
            <span>仅限授权运营账号</span>
            <span>账号由系统管理员开通</span>
          </footer>
        </section>

        <section class="form-side" aria-labelledby="login-title">
          <div class="form-card">
            <div class="form-heading">
              <p class="form-kicker">内部入口</p>
              <h2 id="login-title">登录管理端</h2>
              <p>使用运营账号进入管理工作区</p>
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
                  >{{ accountError || '昵称不能用于登录' }}</span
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
                      :aria-describedby="
                        captchaError || captchaCodeError ? 'captcha-hint' : undefined
                      "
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
            <p class="panel-footer">遇到登录问题？请联系系统管理员</p>
          </div>
        </section>
      </div>
    </div>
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
/*
 * 登录页视觉方向：食堂运营公告板。
 * 桌面端是一个居中的应用窗口：米色标题栏、深绿公告板、米色登录区。
 * 橙色餐盘线稿只负责品牌气氛，登录表单始终留在窗口内，不贴屏幕边缘。
 */
.login-page {
  position: relative;
  display: grid;
  min-height: 100vh;
  place-items: center;
  overflow: hidden;
  padding: 40px 24px;
  color: #f6efe3;
  background: #12241f;
}

.page-glow {
  position: absolute;
  top: -20vh;
  left: -10vw;
  width: 64vw;
  height: 64vw;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(228 87 46 / 14%), transparent 62%);
  pointer-events: none;
}

.app-window {
  position: relative;
  z-index: 2;
  display: flex;
  width: min(1140px, 100%);
  height: min(720px, calc(100vh - 80px));
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 18px;
  background: #fdf6f0;
  box-shadow: 0 40px 100px rgb(0 0 0 / 45%);
  animation: window-in 480ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
}

.window-bar {
  display: flex;
  height: 48px;
  flex: 0 0 48px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 0 20px;
  border-bottom: 1px solid #e5d7c8;
  background: #f7ecdf;
}

.window-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #3d4a45;
  font-size: 12px;
  font-weight: 500;
}

.window-brand svg {
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
}

.window-meta {
  color: #8b7f73;
  font-size: 11px;
  white-space: nowrap;
}

.window-body {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(420px, 0.92fr);
  min-height: 0;
  flex: 1;
}

.notice {
  position: relative;
  z-index: 1;
  display: flex;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  padding: 44px 52px 28px;
  background: #1b322c;
}

.plate-art {
  position: absolute;
  top: 50%;
  right: -80px;
  width: 340px;
  height: auto;
  opacity: 0.55;
  pointer-events: none;
  transform: translateY(-50%);
}

.brand {
  display: none;
  align-items: center;
  gap: 12px;
  color: #f6efe3;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.02em;
}

.brand-mark {
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
}

.notice-copy {
  position: relative;
  z-index: 1;
  max-width: 470px;
  margin: auto 0;
}

.eyebrow {
  margin: 0 0 18px;
  color: #f2a93b;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.08em;
}

.notice h1 {
  margin: 0;
  color: #fbf3e6;
  font-size: clamp(44px, 4.4vw, 64px);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.08;
}

.notice-deck {
  max-width: 400px;
  margin: 22px 0 0;
  color: #c3cfc8;
  font-size: 13px;
  line-height: 1.9;
}

.notice-scope {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 26px 0 0;
  color: #e6ddcf;
  font-size: 12px;
  font-weight: 500;
}

.notice-scope i {
  width: 16px;
  height: 1px;
  background: rgb(242 169 59 / 55%);
}

.notice-scope em {
  margin-left: 6px;
  color: #93a79d;
  font-size: 11px;
  font-style: normal;
  font-weight: 400;
}

.notice-footer {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding-top: 20px;
  border-top: 1px solid rgb(255 255 255 / 12%);
  color: #8fa49a;
  font-size: 11px;
}

.form-side {
  position: relative;
  z-index: 2;
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: center;
  overflow-y: auto;
  padding: 40px 44px;
  background: #fdf6f0;
}

.form-card {
  width: 100%;
  max-width: 356px;
}

.form-heading {
  margin-bottom: 26px;
}

.form-kicker {
  margin: 0 0 8px;
  color: #c2410c;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
}

.form-heading h2 {
  margin: 0;
  color: #252b29;
  font-size: 28px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.form-heading > p:last-child {
  margin: 8px 0 0;
  color: #64716b;
  font-size: 13px;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.field-group {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 7px;
}

.field-group label {
  color: #3d4a45;
  font-size: 12px;
  font-weight: 500;
}

.input-wrap {
  display: flex;
  height: 44px;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  border: 1px solid #e0d3c5;
  border-radius: 10px;
  background: #fffdfa;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease;
}

.input-wrap:focus-within {
  border-color: #c2410c;
  box-shadow: 0 0 0 3px rgb(194 65 12 / 14%);
}

.input-wrap input {
  width: 100%;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  color: #252b29;
  background: transparent;
  font-size: 14px;
}

.input-wrap input::placeholder {
  color: #a99c90;
}

.input-wrap input:focus-visible {
  outline: none;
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
  color: #a99c90;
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
    7px 7px 0 -1px #fffdfa,
    7px 7px 0 0 currentcolor;
}

.captcha-icon::after {
  right: 2px;
  bottom: 2px;
}

.field-hint,
.inline-hint {
  color: #8b7f73;
  font-size: 11px;
}

.label-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.visibility-button {
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  place-items: center;
  border: 0;
  border-radius: 6px;
  color: #a99c90;
  background: transparent;
  cursor: pointer;
}

.visibility-button:hover {
  color: #c2410c;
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
  width: 118px;
  height: 44px;
  flex: 0 0 118px;
  place-items: center;
  overflow: hidden;
  padding: 0;
  border: 1px solid #e0d3c5;
  border-radius: 10px;
  background: #fffdfa;
  cursor: pointer;
  transition: border-color 140ms ease;
}

.captcha-image-button:hover {
  border-color: #c2410c;
}

.captcha-image-button img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.captcha-placeholder {
  color: #8b7f73;
  font-size: 11px;
}

.error-text {
  color: #b42318;
}

.form-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: -2px 0 0;
  padding: 10px 12px;
  border: 1px solid #eccfc8;
  border-radius: 8px;
  color: #b42318;
  background: #fbeeea;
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
  background: #b42318;
  font-size: 11px;
  font-weight: 500;
}

.submit-button {
  min-height: 48px;
  margin-top: 4px;
  border-color: #c2410c;
  border-radius: 10px;
  background: #c2410c;
  font-size: 14px;
  letter-spacing: 0.02em;
}

.submit-button:hover:not(:disabled) {
  border-color: #9f340a;
  background: #9f340a;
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
  margin-top: 24px;
  color: #8b7f73;
  font-size: 11px;
  line-height: 1.6;
}

.security-note svg {
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.panel-footer {
  margin: 8px 0 0;
  color: #8b7f73;
  font-size: 11px;
  line-height: 1.6;
}

/* 餐盘线稿按笔画描出，登录卡随后上浮；只做一次入场。 */
.plate-art :is(circle, path) {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: draw 1.1s 120ms ease forwards;
}

.plate-art :is(circle, path):nth-child(2) {
  animation-delay: 220ms;
}

.plate-art :is(circle, path):nth-child(3) {
  animation-delay: 320ms;
}

.plate-art :is(circle, path):nth-child(n + 4) {
  animation-delay: 420ms;
}

@keyframes draw {
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes window-in {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.992);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes card-in {
  from {
    opacity: 0;
    transform: translateY(14px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .plate-art :is(circle, path) {
    stroke-dashoffset: 0;
    animation: none;
  }

  .app-window,
  .form-card {
    animation: none;
  }
}

@media (max-width: 1180px) {
  .login-page {
    padding: 28px 20px;
  }

  .app-window {
    height: min(700px, calc(100vh - 56px));
  }

  .window-body {
    grid-template-columns: minmax(0, 1fr) minmax(390px, 0.9fr);
  }

  .notice {
    padding: 40px 44px 26px;
  }

  .plate-art {
    right: -90px;
    width: 320px;
  }

  .form-side {
    padding: 32px 36px;
  }
}

@media (max-width: 960px) {
  .login-page {
    display: block;
    min-height: 100svh;
    overflow: auto;
    padding: 0;
    background: #1b322c;
  }

  .app-window {
    width: 100%;
    height: auto;
    min-height: 100svh;
    overflow: visible;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    animation: none;
  }

  .window-bar {
    display: none;
  }

  .window-body {
    display: block;
  }

  .notice {
    min-height: auto;
    overflow: visible;
    padding: 24px 24px 88px;
  }

  .brand {
    display: flex;
  }

  .notice-copy {
    margin: 40px 0 0;
  }

  .notice h1 {
    font-size: 42px;
  }

  .notice-deck {
    max-width: 360px;
  }

  .notice-footer {
    display: none;
  }

  .plate-art {
    top: 100px;
    right: -160px;
    width: 460px;
    opacity: 0.32;
    transform: none;
  }

  .form-side {
    position: relative;
    z-index: 3;
    display: block;
    overflow: visible;
    padding: 0 20px 32px;
    margin-top: -64px;
    background: transparent;
  }

  .form-card {
    max-width: 420px;
    margin: 0 auto;
    padding: 28px 24px 24px;
    border-radius: 20px;
    background: #fdf6f0;
    box-shadow: 0 24px 60px rgb(0 0 0 / 28%);
    animation: card-in 520ms 120ms cubic-bezier(0.2, 0.7, 0.3, 1) both;
  }
}

@media (max-width: 480px) {
  .notice h1 {
    font-size: 38px;
  }

  .notice-scope {
    gap: 8px;
    font-size: 11px;
  }

  .notice-scope em {
    display: none;
  }

  .captcha-image-button {
    width: 112px;
    flex-basis: 112px;
  }
}
</style>
