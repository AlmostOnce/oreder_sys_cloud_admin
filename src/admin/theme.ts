/**
 * 管理端主题注册与持久化。
 *
 * 主题值写到根元素 data-admin-theme 上，由 tokens.css 覆盖对应的 --ops-* 令牌；
 * 放在根节点而不是布局节点，登录页、激活页与 403/404 页也能读到同一套主题。
 * 目前提供「克劳德」（Clawd 橙 + 奶油白）、「大肥鱼」（DeepSeek 蓝 + 冷白）、
 * 「哈基米」（Gemini 蓝紫 + 淡紫白）、「龙娘」（藕粉 + 月白）与
 * 「找片仙人」（金发金饰 + 象牙金白）五个主题，选择器按注册表渲染，
 * 新增主题只需补注册项与 tokens.css 的覆盖块。
 */

/**
 * 可选主题；swatch 只用于选择器里的色点，不承担业务语义。
 * 克劳德取 Clawd 身体橙 #D97757，大肥鱼取 DeepSeek 品牌蓝 #4D6BFE，
 * 哈基米取 Gemini 渐变里的紫色 #9B72CB，龙娘取角色藕粉 #D98CA4，
 * 找片仙人取角色金饰的 #C9A227；色点展示角色与品牌原色，
 * 实际主操作使用压深后的可读色值。
 */
export const ADMIN_THEMES = [
  { id: 'claude', label: '克劳德', swatch: '#d97757' },
  { id: 'dafeiyu', label: '大肥鱼', swatch: '#4d6bfe' },
  { id: 'hakimi', label: '哈基米', swatch: '#9b72cb' },
  { id: 'longniang', label: '龙娘', swatch: '#d98ca4' },
  { id: 'zhaopian', label: '找片仙人', swatch: '#c9a227' },
] as const

/** 主题标识由注册表派生，新增主题时不需要再维护第二份联合类型。 */
export type AdminTheme = (typeof ADMIN_THEMES)[number]['id']

/** 默认主题；本地偏好缺失或值不合法时回退到它。 */
export const DEFAULT_ADMIN_THEME: AdminTheme = 'claude'

/** 本地偏好键；只保存主题标识，不保存色值，避免样式调整后残留旧配色。 */
const STORAGE_KEY = 'admin-theme'

/**
 * 读取已保存的主题。
 *
 * 隐私模式或禁用存储时 localStorage 会抛异常，此处直接回退默认主题；
 * 非注册表内的旧值同样视为无效，防止改版后把未知主题名写进根节点。
 */
export function getStoredAdminTheme(): AdminTheme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return ADMIN_THEMES.some((theme) => theme.id === stored)
      ? (stored as AdminTheme)
      : DEFAULT_ADMIN_THEME
  } catch {
    return DEFAULT_ADMIN_THEME
  }
}

/**
 * 应用主题并记住选择。
 *
 * CSS 只认 data-admin-theme，因此切换不需要重建组件，也不会触发整页刷新；
 * 存储失败只影响下次启动的偏好恢复，当前页面仍按已选主题渲染。
 */
export function applyAdminTheme(theme: AdminTheme): void {
  document.documentElement.dataset.adminTheme = theme
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // 存储不可用时保持本次会话生效即可。
  }
}
