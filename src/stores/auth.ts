import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { AdminProfile, LoginCredentials } from '../auth/contracts.ts'
import { authSession } from '../auth/runtime.ts'

/** 页面共享的认证状态；Pinia 中只保存资料，不保存 JWT 字符串。 */
export const useAuthStore = defineStore('auth', () => {
  const profile = ref<AdminProfile | null>(null)
  const initialized = ref(false)
  const busy = ref(false)
  const errorMessage = ref('')
  let initialization: Promise<boolean> | null = null

  // 认证协调器只向 Pinia 推送不含令牌的快照。
  authSession.subscribe((snapshot) => {
    profile.value = snapshot.profile
  })

  /**
   * 在路由判权前恢复一次服务端确认的身份。
   *
   * 只有“已恢复”或“服务端明确拒绝”（无会话、401、角色不符）才算初始化完成；
   * 网络中断或 5xx 时 restore 返回 unavailable，此时保留本地会话但不置 initialized，
   * 让下一次导航再次尝试恢复，避免一次瞬时故障就丢弃仍可用的会话。
   */
  async function initialize(): Promise<boolean> {
    if (initialized.value) return profile.value !== null
    if (initialization) return initialization

    const task = authSession
      .restore()
      .then((outcome) => {
        if (outcome !== 'unavailable') initialized.value = true
        return outcome === 'authenticated'
      })
      .finally(() => {
        if (initialization === task) initialization = null
      })
    initialization = task
    return task
  }

  /** 登录并从服务端确认角色，防止顾客账号进入管理端。 */
  async function signIn(credentials: LoginCredentials): Promise<AdminProfile> {
    busy.value = true
    errorMessage.value = ''
    try {
      return await authSession.signIn(credentials)
    } catch (error) {
      errorMessage.value =
        error instanceof Error ? error.message : '登录失败，请检查账号信息后重试。'
      throw error
    } finally {
      busy.value = false
    }
  }

  /** 注销操作失败时保留现有会话，并展示可恢复错误。 */
  async function signOut(): Promise<void> {
    busy.value = true
    errorMessage.value = ''
    try {
      await authSession.signOut()
    } catch (error) {
      errorMessage.value = error instanceof Error ? error.message : '注销未完成，请重试。'
      throw error
    } finally {
      busy.value = false
    }
  }

  /** 读取登录成功后的身份资料。 */
  const isAuthenticated = computed(() => profile.value !== null)

  /**
   * 用服务端返回的字段覆盖本地资料。
   *
   * 目前只用于修改昵称：令牌与角色未变，不需要重新登录，但顶栏、账号菜单
   * 和页面标题都读同一份 profile，必须在原对象上同步，否则要刷新页面才更新。
   */
  function updateProfile(partial: Partial<AdminProfile>): void {
    if (!profile.value) return
    profile.value = { ...profile.value, ...partial }
  }

  /**
   * 仅清理本地令牌与资料，不请求注销接口。
   *
   * 改密成功后服务端已递增凭据版本，旧令牌全部失效，再调注销只会得到 401；
   * 此时直接在本地清空并回登录页，避免残留令牌让路由误判为已登录。
   */
  function clearLocalSession(): void {
    authSession.clear()
  }

  return {
    profile,
    initialized,
    busy,
    errorMessage,
    isAuthenticated,
    initialize,
    signIn,
    signOut,
    updateProfile,
    clearLocalSession,
  }
})
