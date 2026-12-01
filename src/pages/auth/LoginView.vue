<template>
  <main class="login-page">
    <!-- 背景建筑基准线框与外缘微点纹理：只在左右外侧显影，中间区域保持纯净留白以突出认证卡片。 -->
    <div class="canvas-backdrop" aria-hidden="true">
      <div class="canvas-dots"></div>
      <div class="canvas-rails">
        <span class="rail-mark rail-mark--tl">+</span>
        <span class="rail-mark rail-mark--tr">+</span>
        <span class="rail-mark rail-mark--bl">+</span>
        <span class="rail-mark rail-mark--br">+</span>
      </div>
    </div>

    <!-- 顶部安静导航栏：仅保留产品标识与访问说明，不放多余按钮或装饰徽章。 -->
    <header class="top-bar">
      <div class="brand-lockup">
        <span class="brand-mark" aria-hidden="true">
          <i></i>
          <i></i>
          <i></i>
        </span>
        <span class="brand-title">点滴食光</span>
        <span class="brand-sep" aria-hidden="true">/</span>
        <span class="brand-sub">运营管理端</span>
      </div>
      <div class="top-status">
        <span class="status-dot" aria-hidden="true"></span>
        <span>仅限授权运营账号</span>
      </div>
    </header>

    <!-- 三栏建筑舞台：左右两侧布置克制的餐饮工程线稿与岗位索引，中央为唯一高对比登录卡片。 -->
    <div class="login-stage">
      <!-- 左侧伴随区：校园档口餐盘与取餐凭单工程线稿，贴合餐饮运营场景且保持低视觉权重。 -->
      <aside class="flank-panel flank-panel--left" aria-hidden="true">
        <div class="flank-kicker">
          <span class="flank-tick"></span>
          <span>履约流程 · 取餐凭单</span>
        </div>

        <figure class="blueprint-figure">
          <svg class="blueprint-svg" viewBox="0 0 260 220" fill="none">
            <!-- 外框基准线与定位十字 -->
            <rect
              x="12"
              y="12"
              width="236"
              height="196"
              rx="12"
              stroke="currentColor"
              stroke-opacity="0.12"
              stroke-dasharray="4 4"
            />
            <!-- 极简餐盘外廓 -->
            <rect
              x="32"
              y="46"
              width="156"
              height="108"
              rx="14"
              stroke="currentColor"
              stroke-opacity="0.26"
              stroke-width="1.4"
            />
            <rect
              x="40"
              y="54"
              width="140"
              height="92"
              rx="9"
              stroke="currentColor"
              stroke-opacity="0.12"
              stroke-width="1"
            />
            <!-- 主餐碗与副碗几何线稿 -->
            <circle
              cx="94"
              cy="104"
              r="30"
              stroke="#0b6b63"
              stroke-opacity="0.52"
              stroke-width="1.5"
            />
            <circle
              cx="94"
              cy="104"
              r="20"
              stroke="#0b6b63"
              stroke-opacity="0.24"
              stroke-width="1.1"
            />
            <circle
              cx="148"
              cy="84"
              r="16"
              stroke="currentColor"
              stroke-opacity="0.28"
              stroke-width="1.3"
            />
            <!-- 筷架与双筷几何线 -->
            <path
              d="M134 114h34M134 122h34"
              stroke="#b57f24"
              stroke-opacity="0.72"
              stroke-width="1.6"
              stroke-linecap="round"
            />
            <!-- 右上角叠加的取餐凭条线稿 -->
            <g transform="translate(154 24)">
              <rect
                width="74"
                height="92"
                rx="8"
                fill="#fffdfa"
                stroke="currentColor"
                stroke-opacity="0.24"
                stroke-width="1.3"
              />
              <path
                d="M14 22h32M14 34h46M14 46h28"
                stroke="currentColor"
                stroke-opacity="0.24"
                stroke-width="1.4"
                stroke-linecap="round"
              />
              <path
                d="M10 60h54"
                stroke="currentColor"
                stroke-opacity="0.14"
                stroke-dasharray="3 3"
              />
              <rect
                x="14"
                y="70"
                width="22"
                height="10"
                rx="3"
                fill="#0b6b63"
                fill-opacity="0.18"
              />
              <circle cx="54" cy="75" r="4" fill="#b57f24" fill-opacity="0.8" />
            </g>
          </svg>
        </figure>

        <dl class="flank-specs">
          <div class="spec-row">
            <dt>01</dt>
            <dd>档口菜单与库存维护</dd>
          </div>
          <div class="spec-row">
            <dt>02</dt>
            <dd>取餐码核销与订单队列</dd>
          </div>
          <div class="spec-row">
            <dt>03</dt>
            <dd>退款审批与经营统计</dd>
          </div>
        </dl>
      </aside>

      <!-- 中央认证主卡片：唯一高对比纸面容器，承载表单与交互状态。 -->
      <section class="auth-card" aria-labelledby="login-title">
        <!-- 卡片头部：用管理端同款麦芽金竖向挂牌标记作为唯一签名细节，不堆砌宣传标语或问候语。 -->
        <header class="card-header">
          <div class="title-row">
            <span class="pass-marker" aria-hidden="true"></span>
            <h1 id="login-title">登录管理端</h1>
          </div>
          <p class="card-subtitle">使用十位用户号或已绑定邮箱进入所属岗位工作区</p>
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
              <span class="field-meta">不支持昵称</span>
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
          <button class="text-action" type="button" @click="openRecovery">忘记密码？</button>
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

        <!-- 卡片底部职责条：真实列举角色与后台判定边界。 -->
        <footer class="card-footer">
          <div class="scope-row">
            <span class="scope-label">开放岗位</span>
            <span class="scope-list">档口负责人 · 餐厅经理 · 总经理 · 系统管理员</span>
          </div>
          <p class="footer-note">
            账号由本人注册后由系统管理员分配角色；忘记密码可在本页通过邮箱验证码自助重置
          </p>
        </footer>
      </section>

      <!-- 右侧伴随区：多级岗位权限层级索引，与左侧履约线稿形成建筑对称。 -->
      <aside class="flank-panel flank-panel--right" aria-hidden="true">
        <div class="flank-kicker">
          <span class="flank-tick flank-tick--teal"></span>
          <span>权限层级 · 岗位范围</span>
        </div>

        <ol class="scope-ladder">
          <li class="ladder-step">
            <span class="ladder-node"></span>
            <div class="ladder-body">
              <strong>档口负责人</strong>
              <span>菜品上下架与核销</span>
            </div>
          </li>
          <li class="ladder-step">
            <span class="ladder-node"></span>
            <div class="ladder-body">
              <strong>餐厅经理</strong>
              <span>档口管理、退款与评价</span>
            </div>
          </li>
          <li class="ladder-step">
            <span class="ladder-node"></span>
            <div class="ladder-body">
              <strong>总经理</strong>
              <span>跨门店报表与公告</span>
            </div>
          </li>
          <li class="ladder-step">
            <span class="ladder-node ladder-node--gold"></span>
            <div class="ladder-body">
              <strong>系统管理员</strong>
              <span>账号授权、范围与工单</span>
            </div>
          </li>
        </ol>

        <div class="flank-rule-note">
          <span>服务端网关鉴权</span>
          <span>数据范围实时隔离</span>
        </div>
      </aside>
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
 * 基于 unslop 规范重构并加入克制的背景基准线与两侧业务索引：
 * - 单一暖调墨绿中性色阶（#f3f4ef 画布 -> #fffdfa 卡片 -> #f7f7f2 输入井）
 * - 背景采用建筑基准轨线 + 仅限左右外缘的微点底纹（无模糊光斑、无毛玻璃、无渐变发光）
 * - 左右两侧分别呈现餐饮履约线稿与四级岗位层级，低对比退居背景配角，中央登录卡保持唯一焦点
 * - 严格 4px 间距网格与嵌套圆角数学（卡片 16px，输入与主按钮 8px，小图标按钮 6px）
 */
.login-page {
  --ink-primary: #162b2a;
  --ink-secondary: #4a5854;
  --ink-muted: #73807b;
  --surface-canvas: #f3f4ef;
  --surface-card: #fffdfa;
  --surface-well: #f7f7f2;
  --hairline: rgb(22 43 42 / 9%);
  --hairline-strong: rgb(22 43 42 / 14%);
  --accent: #0b6b63;
  --accent-hover: #085750;
  --marker: #b57f24;
  --danger: #a83a32;
  --danger-bg: #f9efee;
  --danger-line: rgb(168 58 50 / 24%);
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);

  position: relative;
  display: flex;
  min-height: 100vh;
  flex-direction: column;
  overflow-x: hidden;
  color: var(--ink-primary);
  background: var(--surface-canvas);
}

/* 背景建筑基准框架：极浅点阵只出现在左右外缘，中央保持干净纸面 */
.canvas-backdrop {
  position: absolute;
  inset: 56px 0 0;
  pointer-events: none;
}

.canvas-dots {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgb(22 43 42 / 11%) 1px, transparent 1px);
  background-size: 20px 20px;
  mask-image: linear-gradient(
    90deg,
    rgb(0 0 0 / 70%) 0%,
    transparent 28%,
    transparent 72%,
    rgb(0 0 0 / 70%) 100%
  );
}

.canvas-rails {
  position: relative;
  width: min(1240px, calc(100% - 48px));
  height: calc(100% - 48px);
  margin: 24px auto 0;
  border-right: 1px solid rgb(22 43 42 / 7%);
  border-left: 1px solid rgb(22 43 42 / 7%);
}

.rail-mark {
  position: absolute;
  color: rgb(22 43 42 / 26%);
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1;
  user-select: none;
}

.rail-mark--tl {
  top: -7px;
  left: -4px;
}

.rail-mark--tr {
  top: -7px;
  right: -4px;
}

.rail-mark--bl {
  bottom: -6px;
  left: -4px;
}

.rail-mark--br {
  right: -4px;
  bottom: -6px;
}

/* 顶部安静导航栏 */
.top-bar {
  position: relative;
  z-index: 2;
  display: flex;
  height: 56px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 24px;
  border-bottom: 1px solid var(--hairline);
  background: var(--surface-card);
}

.brand-lockup {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.brand-mark {
  display: inline-flex;
  width: 28px;
  height: 28px;
  align-items: center;
  justify-content: center;
  gap: 2px;
  flex: 0 0 auto;
  border-radius: 6px;
  background: var(--ink-primary);
}

.brand-mark i {
  width: 3px;
  height: 10px;
  border-radius: 2px;
  background: #fffdfa;
}

.brand-mark i:nth-child(2) {
  height: 14px;
}

.brand-mark i:nth-child(3) {
  height: 7px;
  background: #d3a447;
}

.brand-title {
  color: var(--ink-primary);
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
}

.brand-sep {
  color: var(--hairline-strong);
  font-size: 13px;
}

.brand-sub {
  color: var(--ink-muted);
  font-size: 13px;
  font-weight: 400;
  white-space: nowrap;
}

.top-status {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--ink-muted);
  font-size: 12px;
  white-space: nowrap;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

/* 三栏建筑舞台 */
.login-stage {
  position: relative;
  z-index: 1;
  display: grid;
  width: min(1160px, 100%);
  flex: 1 1 auto;
  margin: 0 auto;
  grid-template-columns: minmax(220px, 1fr) minmax(0, 420px) minmax(220px, 1fr);
  align-items: center;
  gap: 40px;
  padding: 32px 24px 48px;
}

/* 左右两侧低对比业务区：退后一阶，与中央高对比卡片拉开主次 */
.flank-panel {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: rgb(255 253 250 / 56%);
}

.flank-kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--hairline);
  color: var(--ink-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
}

.flank-tick {
  width: 8px;
  height: 2px;
  border-radius: 1px;
  background: var(--marker);
}

.flank-tick--teal {
  background: var(--accent);
}

.blueprint-figure {
  margin: 0;
}

.blueprint-svg {
  display: block;
  width: 100%;
  height: auto;
  color: var(--ink-primary);
}

.flank-specs {
  display: grid;
  gap: 12px;
  margin: 0;
}

.spec-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.spec-row dt {
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.spec-row dd {
  margin: 0;
  color: var(--ink-secondary);
  font-size: 12px;
  line-height: 1.5;
}

/* 右侧权限层级索引 */
.scope-ladder {
  position: relative;
  display: grid;
  gap: 16px;
  margin: 0;
  padding: 4px 0 4px 4px;
  list-style: none;
}

.scope-ladder::before {
  position: absolute;
  top: 12px;
  bottom: 12px;
  left: 7px;
  width: 1px;
  background: var(--hairline-strong);
  content: '';
}

.ladder-step {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.ladder-node {
  position: relative;
  z-index: 1;
  width: 7px;
  height: 7px;
  margin-top: 5px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3px #f6f6f2;
}

.ladder-node--gold {
  background: var(--marker);
}

.ladder-body {
  display: grid;
  gap: 2px;
}

.ladder-body strong {
  color: var(--ink-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.35;
}

.ladder-body span {
  color: var(--ink-muted);
  font-size: 12px;
  line-height: 1.4;
}

.flank-rule-note {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 12px;
  border-top: 1px solid var(--hairline);
  color: var(--ink-muted);
  font-size: 11px;
  line-height: 1.5;
}

/* 中央认证主卡片 */
.auth-card {
  width: 100%;
  max-width: 420px;
  padding: 32px;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  background: var(--surface-card);
  box-shadow:
    0 1px 2px rgb(22 43 42 / 5%),
    0 12px 32px rgb(22 43 42 / 5%);
  animation: card-rise 320ms var(--ease-out) both;
}

.card-header {
  padding-bottom: 20px;
  border-bottom: 1px solid var(--hairline);
}

.title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 麦芽金竖向标记：管理端唯一的签名细节 */
.pass-marker {
  width: 3px;
  height: 20px;
  flex: 0 0 auto;
  border-radius: 2px;
  background: var(--marker);
}

.card-header h1 {
  margin: 0;
  color: var(--ink-primary);
  font-size: 24px;
  font-weight: 600;
  line-height: 1.25;
}

.card-subtitle {
  margin: 8px 0 0 15px;
  color: var(--ink-secondary);
  font-size: 13px;
  line-height: 1.55;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin-top: 24px;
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
  color: var(--ink-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 16px;
}

.field-meta {
  color: var(--ink-muted);
  font-size: 12px;
  line-height: 16px;
}

/* 凹陷输入框：#f7f7f2 表面阶梯 + 1px 细线，聚焦时抬升至卡片白面 */
.control-box {
  display: flex;
  height: 44px;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  border: 1px solid var(--hairline-strong);
  border-radius: 8px;
  background: var(--surface-well);
  transition:
    border-color 140ms var(--ease-out),
    background-color 140ms var(--ease-out),
    box-shadow 140ms var(--ease-out);
}

.control-box:hover:not(:focus-within) {
  border-color: rgb(22 43 42 / 24%);
}

.control-box:focus-within {
  border-color: var(--accent);
  background: var(--surface-card);
  box-shadow: 0 0 0 3px rgb(11 107 99 / 12%);
}

.control-box.is-invalid {
  border-color: var(--danger);
  background: var(--danger-bg);
}

.control-box.is-invalid:focus-within {
  box-shadow: 0 0 0 3px rgb(168 58 50 / 12%);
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
  transition: stroke 140ms var(--ease-out);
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
  border-radius: 6px;
  color: var(--ink-muted);
  background: transparent;
  cursor: pointer;
  transition:
    color 140ms var(--ease-out),
    background-color 140ms var(--ease-out);
}

.icon-action:hover:not(:disabled) {
  color: var(--ink-primary);
  background: rgb(22 43 42 / 6%);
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
  transition: color 140ms var(--ease-out);
}

.text-action:hover:not(:disabled) {
  color: var(--accent-hover);
  text-decoration: underline;
}

.text-action:disabled {
  color: var(--ink-muted);
  cursor: wait;
}

.captcha-row {
  display: flex;
  align-items: stretch;
  gap: 8px;
}

.captcha-input {
  flex: 1 1 auto;
}

.captcha-frame {
  display: grid;
  width: 120px;
  height: 44px;
  flex: 0 0 120px;
  place-items: center;
  overflow: hidden;
  padding: 0;
  border: 1px solid var(--hairline-strong);
  border-radius: 8px;
  background: var(--surface-well);
  cursor: pointer;
  transition: border-color 140ms var(--ease-out);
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

.form-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--danger-line);
  border-radius: 8px;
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

/* 主按钮：克制实心色 + 顶部 1px 细高光，零渐变、零彩色阴影 */
.primary-button {
  display: flex;
  height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
  padding: 0 20px;
  border: 1px solid var(--accent-hover);
  border-radius: 8px;
  color: #fffdfa;
  background: var(--accent);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 14%);
  transition:
    background-color 140ms var(--ease-out),
    transform 120ms var(--ease-out);
}

.primary-button:hover:not(:disabled) {
  background: var(--accent-hover);
}

.primary-button:active:not(:disabled) {
  transform: scale(0.985);
}

.primary-button:disabled {
  opacity: 0.6;
  cursor: wait;
}

.button-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid rgb(255 253 250 / 35%);
  border-top-color: #fffdfa;
  border-radius: 50%;
  animation: spin 720ms linear infinite;
}

/* 卡片底部 */
.card-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--hairline);
}

.scope-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  line-height: 16px;
}

.scope-label {
  color: var(--ink-muted);
}

.scope-list {
  color: var(--ink-secondary);
  font-weight: 500;
}

.footer-note {
  margin: 0;
  color: var(--ink-muted);
  font-size: 12px;
  line-height: 16px;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes card-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .auth-card {
    animation: none;
  }

  .primary-button:active:not(:disabled) {
    transform: none;
  }
}

/* 中等宽度：收窄左右伴随区并保持居中主卡舒适呼吸 */
@media (max-width: 1120px) {
  .login-stage {
    gap: 24px;
  }

  .flank-panel {
    padding: 16px;
  }
}

/* 平板与移动端：隐藏两侧伴随区，保留背景基准线框并确保首屏直达登录表单 */
@media (max-width: 960px) {
  .login-stage {
    grid-template-columns: minmax(0, 420px);
    justify-content: center;
  }

  .flank-panel {
    display: none;
  }
}

@media (max-width: 560px) {
  .canvas-backdrop {
    display: none;
  }

  .top-bar {
    padding: 0 16px;
  }

  .top-status {
    display: none;
  }

  .login-stage {
    align-items: flex-start;
    padding: 24px 16px 32px;
  }

  .auth-card {
    padding: 24px 20px;
    border-radius: 14px;
  }

  .captcha-frame {
    width: 108px;
    flex-basis: 108px;
  }
}
</style>
