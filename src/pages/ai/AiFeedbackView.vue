<template>
  <main class="ops-page feedback-page" aria-labelledby="feedback-title">
    <section class="ops-page-heading">
      <h1 id="feedback-title">AI 反馈统计</h1>
      <div class="feedback-controls">
        <select v-model.number="days" aria-label="统计周期" @change="refresh">
          <option :value="7">近 7 天</option>
          <option :value="30">近 30 天</option>
          <option :value="90">近 90 天</option>
        </select>
        <button type="button" :disabled="loading" @click="refresh">刷新</button>
      </div>
    </section>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="loading && !summary">正在加载…</p>
    <template v-if="summary">
      <section class="feedback-cards" aria-label="反馈概览">
        <article v-for="card in cards" :key="card.label" class="ops-panel feedback-card">
          <span>{{ card.label }}</span><strong>{{ card.value }}</strong>
        </article>
      </section>
      <section class="ops-panel feedback-panel">
        <h2>模型明细</h2>
        <p v-if="summary.items.length === 0">暂无反馈</p>
        <table v-else>
          <thead><tr><th>场景</th><th>提供方</th><th>模型</th><th>赞</th><th>踩</th><th>负面率</th></tr></thead>
          <tbody>
            <tr v-for="row in summary.items" :key="row.sceneCode + ':' + row.provider + ':' + row.model">
              <td>{{ row.sceneCode }}</td><td>{{ row.provider }}</td><td>{{ row.model }}</td>
              <td>{{ row.positiveCount }}</td><td>{{ row.negativeCount }}</td><td>{{ percent(row.negativeRate) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section class="ops-panel feedback-panel">
        <h2>负面原因</h2>
        <p v-if="summary.topReasons.length === 0">暂无原因</p>
        <ol v-else>
          <li v-for="row in summary.topReasons" :key="row.reason">{{ row.reason }} · {{ row.count }}</li>
        </ol>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fetchFeedbackSummary, type FeedbackSummary } from '../../api/ai-feedback.ts'

// 周期变化后只接受最新请求，避免较慢的旧请求覆盖当前统计。
const days = ref(7)
const summary = ref<FeedbackSummary | null>(null)
const loading = ref(false)
const error = ref('')
let requestVersion = 0

/** 将后端 0 到 1 的负面率显示为百分比。 */
function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

const cards = computed(() => [
  { label: '反馈总数', value: summary.value?.totalCount ?? 0 },
  { label: '赞', value: summary.value?.positiveCount ?? 0 },
  { label: '踩', value: summary.value?.negativeCount ?? 0 },
  { label: '负面率', value: percent(summary.value?.negativeRate ?? 0) },
])

/** 拉取选定时间窗，失败时清除旧数据，避免误认统计周期。 */
async function refresh(): Promise<void> {
  const version = ++requestVersion
  loading.value = true
  error.value = ''
  summary.value = null
  try {
    const result = await fetchFeedbackSummary(days.value)
    if (version === requestVersion) summary.value = result
  } catch {
    if (version === requestVersion) error.value = '反馈统计加载失败，请重试'
  } finally {
    if (version === requestVersion) loading.value = false
  }
}
onMounted(refresh)
</script>

<style scoped>
.feedback-controls, .feedback-cards { display: flex; gap: 12px; }
.feedback-controls select, .feedback-controls button { border-radius: var(--ops-radius-control, 8px); padding: 8px 14px; }
.feedback-cards { flex-wrap: wrap; }
.feedback-card { flex: 1; min-width: 130px; display: grid; gap: 8px; padding: 18px; }
.feedback-card strong { font-size: 26px; }
.feedback-panel { padding: 20px; margin-top: 16px; overflow-x: auto; }
.feedback-panel table { width: 100%; border-collapse: collapse; }
.feedback-panel th, .feedback-panel td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }
@media (prefers-reduced-motion: reduce) { .feedback-page * { transition: none; } }
</style>
