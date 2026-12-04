<template>
  <!--
    operations-theme 在这里只用来接入 --ops-* 设计令牌（颜色、圆角、阴影、时长），
    登录页不在运营布局内，不挂这个类就拿不到令牌作用域，只能重复写色值。
    页面结构仍是「单列居中卡片」，不因此获得侧栏或顶栏的任何样式。
  -->
  <main class="login-page operations-theme">
    <div class="login-stage">
      <!-- 品牌块与登录卡片同列居中：页面只有这一列内容，不铺装饰。 -->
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

      <!-- 认证主卡片：页面唯一的高对比容器，承载表单与交互状态。 -->
      <section class="auth-card" aria-labelledby="login-title">
        <!-- 卡片头部：标题前只留一道蜂蜜金短竖条作签名，不堆宣传语或问候语。 -->
        <header class="card-header">
          <div class="title-row">
            <span class="pass-marker" aria-hidden="true"></span>
            <h1 id="login-title">登录管理端</h1>
          </div>
        </header>

        <form
          v-if="!recoveryOpen"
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
            <div class="label-row">
              <label for="account">用户号或邮箱</label>
            </div>
            <div class="control-box" :class="{ 'is-invalid': !!accountError }">
              <svg class="control-icon" viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="10" cy="6.75" r="3" />
                <path d="M4.5 16c.65-2.75 2.75-4.25 5.5-4.25S14.85 13.25 15.5 16" />
              </svg>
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
                placeholder="十位用户号或邮箱"
                :disabled="auth.busy"
                :aria-invalid="!!accountError"
                :aria-describedby="accountError ? 'account-hint' : undefined"
                @input="accountError = ''"
              />
            </div>
            <span v-if="accountError" id="account-hint" class="field-error" aria-live="polite">{{
              accountError
            }}</span>
          </div>

          <!-- 错误提示元素按条件渲染，aria-describedby 必须同步受控，避免引用未挂载的元素 ID。 -->
          <div class="field-group">
            <div class="label-row">
              <label for="password">密码</label>
            </div>
            <div class="control-box" :class="{ 'is-invalid': !!passwordError }">
              <svg class="control-icon" viewBox="0 0 20 20" aria-hidden="true">
                <rect x="4.25" y="9" width="11.5" height="7.5" rx="1.75" />
                <path d="M6.75 9V6.5a3.25 3.25 0 0 1 6.5 0V9" />
              </svg>
              <input
                id="password"
                ref="passwordInput"
                v-model="password"
                name="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                maxlength="64"
                placeholder="输入密码"
                :disabled="auth.busy"
                :aria-invalid="!!passwordError"
                :aria-describedby="passwordError ? 'password-hint' : undefined"
                @input="passwordError = ''"
              />
              <button
                class="icon-action"
                type="button"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                :aria-pressed="showPassword"
                :disabled="auth.busy"
                @click="showPassword = !showPassword"
              >
                <svg v-if="showPassword" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M3 3l14 14" />
                  <path
                    d="M8.8 8.8a1.75 1.75 0 0 0 2.4 2.4M8.3 4.6A8.8 8.8 0 0 1 10 4.4c4 0 6.8 3.4 7.6 5.6a10 10 0 0 1-2 2.9M5.2 5.4A9.6 9.6 0 0 0 2.4 10c.8 2.2 3.6 5.6 7.6 5.6.6 0 1.2-.1 1.7-.2"
                  />
                </svg>
                <svg v-else viewBox="0 0 20 20" aria-hidden="true">
                  <path
                    d="M2.4 10S5.2 4.4 10 4.4 17.6 10 17.6 10 14.8 15.6 10 15.6 2.4 10 2.4 10z"
                  />
                  <circle cx="10" cy="10" r="2.25" />
                </svg>
              </button>
            </div>
            <span v-if="passwordError" id="password-hint" class="field-error" role="status">{{
              passwordError
            }}</span>
          </div>

          <div class="field-group">
            <div class="label-row">
              <label for="captcha">图片验证码</label>
              <button
                class="text-action"
                type="button"
                :disabled="captchaLoading || auth.busy"
                @click="loadCaptcha"
              >
                {{ captchaLoading ? '刷新中' : '换一张' }}
              </button>
            </div>
            <div class="captcha-row">
              <div class="control-box captcha-input" :class="{ 'is-invalid': !!captchaCodeError }">
                <svg class="control-icon" viewBox="0 0 20 20" aria-hidden="true">
                  <path
                    d="M10 3 15.5 5.25v4.3c0 3.35-2.3 5.85-5.5 6.85-3.2-1-5.5-3.5-5.5-6.85v-4.3L10 3z"
                  />
                  <path d="m7.75 10.1 1.5 1.5 3-3.1" />
                </svg>
                <input
                  id="captcha"
                  ref="captchaInput"
                  v-model="captchaCode"
                  name="captcha"
                  type="text"
                  autocomplete="off"
                  inputmode="text"
                  maxlength="8"
                  placeholder="右侧字符"
                  :disabled="auth.busy"
                  :aria-invalid="!!captchaCodeError"
                  :aria-describedby="captchaError || captchaCodeError ? 'captcha-hint' : undefined"
                  @input="captchaCodeError = ''"
                />
              </div>
              <button
                class="captcha-frame"
                type="button"
                :disabled="captchaLoading || auth.busy"
                aria-label="更换图片验证码"
                @click="loadCaptcha"
              >
                <img v-if="captchaImage" :src="captchaImage" alt="图片验证码，点击更换" />
                <span v-else class="captcha-fallback">{{
                  captchaLoading ? '加载中' : '点击重试'
                }}</span>
              </button>
            </div>
            <span
              v-if="captchaError || captchaCodeError"
              id="captcha-hint"
              class="field-error"
              role="status"
              >{{ captchaError || captchaCodeError }}</span
            >
          </div>

          <div v-if="formError" class="form-alert" role="alert">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="7" />
              <path d="M10 6.75v3.75M10 13.25h.01" />
            </svg>
            <span>{{ formError }}</span>
          </div>

          <button class="primary-button" type="submit" :disabled="auth.busy || captchaLoading">
            <span v-if="auth.busy" class="button-spinner" aria-hidden="true"></span>
            <span>{{ auth.busy ? '正在验证' : '登录管理端' }}</span>
          </button>
          <div class="aux-actions">
            <button class="text-action" type="button" @click="openRecovery">忘记密码？</button>
          </div>
        </form>

        <!--
          找回密码：三步流程复用登录卡片的控件样式，不离开当前页，也不建立会话。
          页面只提示「如邮箱已注册」——服务端对未注册邮箱返回同样的成功语义，前端不能断言账号存在。
        -->
        <form v-else class="login-form" novalidate @submit.prevent="submitRecovery">
          <div class="field-group">
            <div class="label-row">
              <label for="recovery-email">注册邮箱</label>
              <span class="field-meta">第 {{ recoveryStepNumber }} / 3 步</span>
            </div>
            <div class="control-box">
              <input
                id="recovery-email"
                v-model="recoveryEmail"
                type="email"
                autocomplete="email"
                :spellcheck="false"
                maxlength="254"
                placeholder="注册时使用的邮箱"
                :disabled="recoveryBusy || recoveryStep !== 'email'"
              />
            </div>
          </div>

          <!-- 第一步：图形验证码，防止发码接口被脚本刷邮件。 -->
          <div v-if="recoveryStep === 'email'" class="field-group">
            <div class="label-row">
              <label for="recovery-captcha">图片验证码</label>
              <button
                class="text-action"
                type="button"
                :disabled="captchaLoading || recoveryBusy"
                @click="loadCaptcha"
              >
                {{ captchaLoading ? '刷新中' : '换一张' }}
              </button>
            </div>
            <div class="captcha-row">
              <div class="control-box captcha-input">
                <input
                  id="recovery-captcha"
                  v-model="recoveryCaptchaCode"
                  type="text"
                  autocomplete="off"
                  maxlength="8"
                  placeholder="右侧字符"
                  :disabled="recoveryBusy"
                />
              </div>
              <button
                class="captcha-frame"
                type="button"
                :disabled="captchaLoading || recoveryBusy"
                aria-label="更换图片验证码"
                @click="loadCaptcha"
              >
                <img v-if="captchaImage" :src="captchaImage" alt="图片验证码，点击更换" />
                <span v-else class="captcha-fallback">{{
                  captchaLoading ? '加载中' : '点击重试'
                }}</span>
              </button>
            </div>
          </div>

          <!-- 第二步：邮件验证码。 -->
          <div v-else-if="recoveryStep === 'code'" class="field-group">
            <div class="label-row">
              <label for="recovery-code">邮箱验证码</label>
              <button
                class="text-action"
                type="button"
                :disabled="recoveryBusy"
                @click="resendRecoveryCode"
              >
                重新发送
              </button>
            </div>
            <div class="control-box">
              <input
                id="recovery-code"
                v-model="recoveryCode"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="8"
                placeholder="邮件中的验证码"
                :disabled="recoveryBusy"
              />
            </div>
          </div>

          <!-- 第三步：设置新密码，规则与服务端一致（6–64 字符）。 -->
          <template v-else>
            <div class="field-group">
              <div class="label-row">
                <label for="recovery-password">新密码</label>
                <span class="field-meta">6–64 个字符</span>
              </div>
              <div class="control-box">
                <input
                  id="recovery-password"
                  v-model="recoveryPassword"
                  type="password"
                  autocomplete="new-password"
                  maxlength="64"
                  :disabled="recoveryBusy"
                />
              </div>
            </div>
            <div class="field-group">
              <label for="recovery-password-confirm">确认新密码</label>
              <div class="control-box">
                <input
                  id="recovery-password-confirm"
                  v-model="recoveryPasswordConfirm"
                  type="password"
                  autocomplete="new-password"
                  maxlength="64"
                  :disabled="recoveryBusy"
                />
              </div>
            </div>
          </template>

          <div v-if="recoveryError" class="form-alert" role="alert">
            <span>{{ recoveryError }}</span>
          </div>
          <div v-if="recoveryNotice" class="form-alert" role="status">
            <span>{{ recoveryNotice }}</span>
          </div>

          <button class="primary-button" type="submit" :disabled="recoveryBusy">
            <span v-if="recoveryBusy" class="button-spinner" aria-hidden="true"></span>
            <span>{{ recoverySubmitLabel }}</span>
          </button>
          <button class="text-action" type="button" :disabled="recoveryBusy" @click="closeRecovery">
            返回登录
          </button>
        </form>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '../../auth/errors.ts'
import type { Captcha } from '../../auth/contracts.ts'
import { authSession } from '../../auth/runtime.ts'
import {
  confirmPasswordReset,
  sendRecoveryCode,
  verifyRecoveryCode,
} from '../../api/passwordRecovery.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 管理端登录页。
 *
 * 职责：完成登录字段格式校验、获取与刷新一次性图片验证码，并通过认证 Store 建立管理端会话。
 * 输入与输出：接收十位用户号或邮箱、密码与图片验证码；认证成功后跳转到站内合法地址，
 * 失败时在卡片内显示中文恢复提示并自动换取新验证码。
 * 权限与安全边界：不在登录页前端预判角色；AuthSession 拿到双令牌后会向服务端请求当前资料并校验管理角色，
 * 非管理角色立即撤回会话并拒绝进入；密码与验证码仅作瞬时请求载荷，不写入任何持久化存储。
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

/** 用户号或邮箱输入值，提交前统一去除首尾空格并转小写。 */
const account = ref('')
/** 密码输入值；登录成功或失败后立即清空，防止凭据滞留内存。 */
const password = ref('')
/** 图片验证码输入值；每次重新加载验证码时同步清空。 */
const captchaCode = ref('')
/** 服务端下发的一次性验证码对象；请求中或失败时为 null。 */
const captcha = ref<Captcha | null>(null)
/** 验证码请求进行中标记，用于阻断并发刷新和无效提交。 */
const captchaLoading = ref(false)
/** 是否明文显示密码，登录失败清理状态时自动恢复为隐藏。 */
const showPassword = ref(false)
/** 表单级错误提示，承载认证拒绝、限流或验证码未就绪等全局反馈。 */
const formError = ref('')
/** 验证码接口本身的加载失败信息，与用户输入校验区分展示。 */
const captchaError = ref('')
/** 账号字段本地格式校验错误信息。 */
const accountError = ref('')
/** 密码字段本地非空校验错误信息。 */
const passwordError = ref('')
/** 验证码字段本地非空校验错误信息。 */
const captchaCodeError = ref('')

const accountInput = ref<HTMLInputElement | null>(null)
const passwordInput = ref<HTMLInputElement | null>(null)
const captchaInput = ref<HTMLInputElement | null>(null)

/** 当前验证码请求的取消句柄；用于在连续刷新或离开页面时丢弃过期响应。 */
let captchaRequest: AbortController | null = null

/** 验证码图片的 Data URL，未加载就绪时为空字符串。 */
const captchaImage = computed(() => captcha.value?.imageBase64 ?? '')

onMounted(() => {
  void loadCaptcha()
})

onUnmounted(() => {
  // 页面销毁前中止尚未结束的验证码请求，防止异步回调写入已卸载状态。
  captchaRequest?.abort()
})

/**
 * 获取或刷新一次性图片验证码。
 *
 * 失败行为：立即作废旧验证码标识和输入值，保留可点击的重试状态。
 */
async function loadCaptcha(): Promise<void> {
  captchaRequest?.abort()
  const request = new AbortController()
  captchaRequest = request
  captchaLoading.value = true
  captchaError.value = ''
  // 刷新伊始先清空旧验证码，杜绝竞态条件下误用已失效的 captchaId。
  captcha.value = null
  captchaCode.value = ''
  captchaCodeError.value = ''

  try {
    const nextCaptcha = await authSession.fetchCaptcha(request.signal)
    if (!request.signal.aborted) {
      captcha.value = nextCaptcha
    }
  } catch (error) {
    if (request.signal.aborted) return
    captchaError.value = error instanceof Error ? error.message : '验证码暂时无法加载，请点击重试'
  } finally {
    if (captchaRequest === request) {
      captchaLoading.value = false
    }
  }
}

/**
 * 执行本地表单校验并提交登录请求。
 *
 * 并发与幂等保护：auth.busy 或验证码加载期间直接阻断重复提交，避免一次性验证码被重复消费。
 * 失败恢复：保留账号方便核对修正，清空密码与显隐状态，并立即拉取新验证码。
 */
async function submitLogin(): Promise<void> {
  if (auth.busy || captchaLoading.value) return

  formError.value = ''
  accountError.value = ''
  passwordError.value = ''
  captchaCodeError.value = ''

  const normalizedAccount = account.value.trim().toLowerCase()
  if (!normalizedAccount) {
    accountError.value = '请输入用户号或邮箱'
    accountInput.value?.focus()
    return
  }
  if (
    !/^\d{10}$/.test(normalizedAccount) &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedAccount)
  ) {
    accountError.value = '请输入十位用户号或有效邮箱，昵称不能用于登录'
    accountInput.value?.focus()
    return
  }
  if (!password.value) {
    passwordError.value = '请输入密码'
    passwordInput.value?.focus()
    return
  }
  if (!captcha.value) {
    formError.value = '图片验证码尚未就绪，请点击刷新后重试'
    return
  }
  if (!captchaCode.value.trim()) {
    captchaCodeError.value = '请输入右侧图片验证码'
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
    // 失败后清空密码并恢复掩码，账号保留以便修正；验证码每次提交都会失效，必须重刷。
    password.value = ''
    showPassword.value = false
    await loadCaptcha()
  }
}

/**
 * 过滤登录回跳路径，防止开放重定向漏洞。
 *
 * 仅放行同源站内相对路径且排除 /login 自身，其余情况统一回到工作台首页。
 */
function safeRedirect(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/'
  try {
    const destination = new URL(value, window.location.origin)
    if (destination.origin !== window.location.origin || destination.pathname === '/login') {
      return '/'
    }
    return `${destination.pathname}${destination.search}${destination.hash}`
  } catch {
    return '/'
  }
}

/** 将 HTTP 认证状态码和网络异常转换成清晰的中文提示，不暴露内部异常详情。 */
function messageFor(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) {
    return '账号或密码不正确，请核对后重试'
  }
  if (error instanceof ApiError && error.status === 429) {
    return '登录尝试过于频繁，请稍后再试'
  }
  return error instanceof Error ? error.message : '登录失败，请稍后重试'
}

// ---- 找回密码：登录前的三步匿名流程 ----

/** 是否处于找回密码视图；与登录表单互斥，避免两套凭据输入同时挂载。 */
const recoveryOpen = ref(false)
/** 当前步骤：邮箱+图形码 → 邮件验证码 → 设置新密码。 */
const recoveryStep = ref<'email' | 'code' | 'password'>('email')
const recoveryEmail = ref('')
const recoveryCaptchaCode = ref('')
const recoveryCode = ref('')
const recoveryPassword = ref('')
const recoveryPasswordConfirm = ref('')
/** 校验通过后拿到的一次性重置令牌，只在第三步使用。 */
const recoveryResetToken = ref('')
const recoveryBusy = ref(false)
const recoveryError = ref('')
const recoveryNotice = ref('')

const RECOVERY_STEP_NUMBER: Record<'email' | 'code' | 'password', number> = {
  email: 1,
  code: 2,
  password: 3,
}

/** 步骤序号，用于「第 n / 3 步」提示。 */
const recoveryStepNumber = computed(() => RECOVERY_STEP_NUMBER[recoveryStep.value])

/** 提交按钮文案随步骤变化，避免一个按钮承担三种动作却只写「提交」。 */
const recoverySubmitLabel = computed(() => {
  if (recoveryStep.value === 'email') return '发送验证码'
  if (recoveryStep.value === 'code') return '验证并继续'
  return '重置密码'
})

// ---- 找回密码：登录前的三步匿名流程 ----

/** 打开找回视图；邮箱预填登录框里已输入的值，减少重复录入。 */
function openRecovery(): void {
  recoveryOpen.value = true
  recoveryStep.value = 'email'
  recoveryEmail.value = account.value.trim().toLowerCase()
  recoveryCaptchaCode.value = ''
  recoveryCode.value = ''
  recoveryPassword.value = ''
  recoveryPasswordConfirm.value = ''
  recoveryResetToken.value = ''
  recoveryError.value = ''
  recoveryNotice.value = ''
  void loadCaptcha()
}

/** 退出找回视图并清空敏感输入，避免新密码留在内存里。 */
function closeRecovery(): void {
  recoveryOpen.value = false
  recoveryStep.value = 'email'
  recoveryCaptchaCode.value = ''
  recoveryCode.value = ''
  recoveryPassword.value = ''
  recoveryPasswordConfirm.value = ''
  recoveryResetToken.value = ''
  recoveryError.value = ''
  recoveryNotice.value = ''
}

/** 重新发送邮件验证码：发码接口要求图形验证码，因此退回第一步重新校验。 */
function resendRecoveryCode(): void {
  recoveryStep.value = 'email'
  recoveryCode.value = ''
  recoveryNotice.value = '重新发送需要先通过图片验证码。'
  void loadCaptcha()
}

/**
 * 按当前步骤推进找回流程。
 *
 * 本地只做格式校验（邮箱、验证码非空、密码长度与两次一致），其余判断全部交给服务端：
 * 邮箱是否存在、验证码是否正确、令牌是否过期，前端都无法也不应该替服务端回答。
 * 因此第一步的成功提示写作「如该邮箱已注册」，不用它反推账号是否存在。
 */
async function submitRecovery(): Promise<void> {
  if (recoveryBusy.value) return
  recoveryError.value = ''
  recoveryNotice.value = ''

  const email = recoveryEmail.value.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    recoveryError.value = '请输入注册时使用的有效邮箱'
    return
  }

  if (recoveryStep.value === 'email') {
    if (!captcha.value) {
      recoveryError.value = '图片验证码尚未就绪，请点击刷新后重试'
      return
    }
    if (!recoveryCaptchaCode.value.trim()) {
      recoveryError.value = '请输入右侧图片验证码'
      return
    }
  } else if (recoveryStep.value === 'code') {
    if (!recoveryCode.value.trim()) {
      recoveryError.value = '请输入邮件中的验证码'
      return
    }
  } else {
    if (recoveryPassword.value.length < 6 || recoveryPassword.value.length > 64) {
      recoveryError.value = '新密码长度需为 6 至 64 个字符'
      return
    }
    if (recoveryPassword.value !== recoveryPasswordConfirm.value) {
      recoveryError.value = '两次输入的新密码不一致'
      return
    }
  }

  recoveryBusy.value = true
  try {
    if (recoveryStep.value === 'email') {
      const current = captcha.value
      if (!current) {
        recoveryError.value = '图片验证码已失效，请重新获取'
        return
      }
      await sendRecoveryCode({
        email,
        captchaId: current.captchaId,
        captchaCode: recoveryCaptchaCode.value.trim(),
      })
      recoveryStep.value = 'code'
      recoveryNotice.value = '如该邮箱已注册，验证码已发送，请查收邮件（10 分钟内有效）。'
    } else if (recoveryStep.value === 'code') {
      const grant = await verifyRecoveryCode({ email, code: recoveryCode.value.trim() })
      recoveryResetToken.value = grant.resetToken
      recoveryStep.value = 'password'
      recoveryNotice.value = '验证通过，请设置新密码。'
    } else {
      await confirmPasswordReset({
        resetToken: recoveryResetToken.value,
        newPassword: recoveryPassword.value,
      })
      closeRecovery()
      formError.value = '密码已重置，请使用新密码登录'
    }
  } catch (error) {
    recoveryError.value = error instanceof Error ? error.message : '操作失败，请稍后重试'
    // 发码失败最常见的原因是图形验证码错误或已过期，换一张再试。
    if (recoveryStep.value === 'email') await loadCaptcha()
  } finally {
    recoveryBusy.value = false
  }
}
</script>

<style scoped>
/*
 * 登录页：单列、居中的表单卡；暖金丝带画布 + 磨砂玻璃卡 + 深赭主按钮。
 * 页面只有一个视觉焦点，不铺装饰线、点阵或两侧业务索引。
 *
 * 令牌对齐：这里的局部变量只是给下面的规则一个短名字，
 * 值全部指向 tokens.css / operations.css 里的语义令牌——
 *   --accent     深赭，承担「可操作」（按钮、链接、焦点）
 *   --honey      蜂蜜金，承担「装饰」（品牌标记、焦点环、悬停描边）
 *   --danger     暖红，承担「危险与失败」
 * 页面内不出现新的十六进制色值，改品牌色只需改令牌。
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
  /*
   * 背景由 .operations-theme 提供：暖白底 + 四团暖金光晕 + 极淡点阵。
   * 玻璃卡半透明，背后那层晕与纹理被模糊后透上来，卡片才有磨砂的厚度。
   */
}

/* 登录舞台：品牌块与表单同列居中，页面只有这一列内容 */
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

/* 品牌块：字标加一行范围说明，是页面上唯一的非表单内容 */
.login-intro {
  display: flex;
  width: 100%;
  max-width: 384px;
  align-items: center;
  gap: 10px;
}

/* 品牌标记：蜂蜜金渐变方块 + 顶部内高光，是页面上唯一的装饰色块。 */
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
 * 中央认证主卡片：磨砂白玻璃，与运营区 .ops-panel 同一手感，
 * 但圆角用浮层那档 16px（DESIGN.md 约定：登录页只有这一块，圆一档更像卡片而不是面板）。
 * 进场只做一次：向下 12px 淡入并回收到 1 倍，时长取令牌的「页面进场」档；
 * 不支持 backdrop-filter 时，底色是 94% 白，仍然读得清；
 * 支持模糊时降到 58%–44%，与运营区面板同一个通光量，登录页也是一块全屏玻璃。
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
  animation: login-card-in var(--ops-dur-slow) var(--ease-out) both;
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

@keyframes login-card-in {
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

/*
 * 标题前的蜂蜜金短竖条：整张卡片唯一的装饰笔画。
 * 3px 宽、圆角胶囊，只做视觉起点，不承载信息，因此模板里标了 aria-hidden。
 */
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

/* 输入框：半透明白底 + 1px 边，聚焦时描边转深赭并加一圈蜂蜜金焦点环。 */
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

/* 校验失败时整框转暖红：底色只降一档，仍能读清输入内容。 */
.control-box.is-invalid {
  border-color: var(--danger);
  background: var(--danger-bg);
}

/* 校验失败时的焦点同样走内描边，暖红外框不会超出输入框轮廓。 */
.control-box.is-invalid:focus-within {
  box-shadow: inset 0 0 0 1px var(--danger);
}

.control-icon {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  fill: none;
  stroke: var(--ink-muted);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
  transition: stroke var(--ops-dur-fast) var(--ease-out);
}

.control-box:focus-within .control-icon {
  stroke: var(--accent);
}

.control-box.is-invalid .control-icon {
  stroke: var(--danger);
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

.icon-action {
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: var(--ink-muted);
  background: transparent;
  cursor: pointer;
  transition:
    color var(--ops-dur-fast) var(--ease-out),
    background-color var(--ops-dur-fast) var(--ease-out);
}

.icon-action:hover:not(:disabled) {
  color: var(--ink-primary);
  background: var(--surface-well);
}

.icon-action:disabled {
  cursor: not-allowed;
}

.icon-action svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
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

/* 登录按钮下方的两条辅助入口：左右分开，避免挤成一段连续文字。 */
.aux-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: -4px;
}

.captcha-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.captcha-input {
  flex: 1 1 auto;
}

/* 验证码图框：与输入框同高同圆角，图未到时显示可点击的重试文案。 */
.captcha-frame {
  display: grid;
  width: 120px;
  height: 42px;
  flex: 0 0 120px;
  place-items: center;
  overflow: hidden;
  padding: 0;
  border: 1px solid var(--hairline-strong);
  border-radius: var(--ops-radius-control);
  background: var(--surface-well);
  cursor: pointer;
  transition: border-color var(--ops-dur-fast) var(--ease-out);
}

.captcha-frame:hover:not(:disabled) {
  border-color: var(--accent);
}

.captcha-frame:disabled {
  cursor: wait;
}

.captcha-frame img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.captcha-fallback {
  color: var(--ink-muted);
  font-size: 12px;
  font-weight: 500;
}

.field-error {
  color: var(--danger);
  font-size: 12px;
  line-height: 16px;
}

/* 提示条：暖红描边 + 浅红底，图标与文字同色，只说明失败原因。 */
.form-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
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

/*
 * 主按钮：深赭实心 + 顶部内高光，像一颗有厚度的键。
 * 悬停上浮 1px 并浮出一层暖影，按下回缩到 0.98；
 * 只动 transform 与阴影，宽度不变，所以忙碌转圈时按钮不会跳。
 */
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

/* 窄屏：舞台改为顶部对齐，验证码缩窄以免挤掉输入框。 */
@media (max-width: 560px) {
  .login-stage {
    justify-content: flex-start;
    padding: 24px 16px 32px;
  }

  .captcha-frame {
    width: 108px;
    flex-basis: 108px;
  }
}

/* 减少动态：只保留加载指示，其余过渡退化为瞬时切换，卡片不再位移缩放。 */
@media (prefers-reduced-motion: reduce) {
  .auth-card {
    animation: none;
  }

  .control-box,
  .primary-button,
  .icon-action,
  .text-action,
  .captcha-frame {
    transition: none;
  }

  .primary-button:hover:not(:disabled),
  .primary-button:active:not(:disabled) {
    transform: none;
  }
}
</style>
