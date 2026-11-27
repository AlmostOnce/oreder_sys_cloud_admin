import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * 列表页本地关键词与 URL 的 q 参数双向同步。
 *
 * 职责：把“输入即写 URL”和“浏览器前进后退回填输入框”两段容易写错且完全重复的逻辑收敛到一处，
 * 供餐厅管理、档口管理等列表页复用。
 * 输入输出：返回的 searchText 直接绑定搜索框，刷新页面时从 URL 恢复；筛选本身仍由页面本地完成，
 * 不会触发后端查询。
 * 边界：q 为空或非字符串时按空关键词处理；替换当前历史记录而不是新增，避免每输入一个字就多一条历史。
 */
export function useSearchQuery() {
  const route = useRoute()
  const router = useRouter()
  /** 当前关键词；初始值取自 URL，便于复制地址后保留筛选条件。 */
  const searchText = ref(typeof route.query.q === 'string' ? route.query.q : '')

  /** 输入变化后把去空格的关键词写回 URL。 */
  watch(searchText, (value) => {
    const nextQuery = { ...route.query, q: value.trim() || undefined }
    if (route.query.q !== nextQuery.q) void router.replace({ query: nextQuery })
  })

  /** 浏览器历史变化时同步输入框，不额外发起请求。 */
  watch(
    () => route.query.q,
    (value) => {
      const nextValue = typeof value === 'string' ? value : ''
      if (searchText.value !== nextValue) searchText.value = nextValue
    },
  )

  return { searchText }
}
