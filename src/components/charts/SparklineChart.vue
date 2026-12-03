<template>
  <svg class="sparkline" viewBox="0 0 96 30" preserveAspectRatio="none" aria-hidden="true">
    <path v-if="areaPath" class="sparkline__area" :d="areaPath" />
    <path v-if="linePath" class="sparkline__line" :d="linePath" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'

/**
 * 指标卡里的迷你折线。
 *
 * 职责：只把一组数值压进固定视口，不显示坐标轴或标签；
 * 输入为空、全为 0 或只有一个点时退回一条中线，避免出现无法解释的斜线。
 * 颜色由父级 currentColor 决定，组件本身不绑定某个业务色。
 */
const props = defineProps<{ values: readonly number[] }>()

const WIDTH = 96
const HEIGHT = 30

/** 把原始值归一化到 3–27 的纵向区间，顶部与底部各留一点余量。 */
const coordinates = computed<Array<{ x: number; y: number }>>(() => {
  const values = props.values
  if (values.length === 0) return []
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min
  const step = values.length > 1 ? WIDTH / (values.length - 1) : WIDTH
  return values.map((value, index) => ({
    x: values.length > 1 ? index * step : WIDTH / 2,
    y: span === 0 ? HEIGHT / 2 : HEIGHT - 3 - ((value - min) / span) * (HEIGHT - 6),
  }))
})

/** 折线路径；单点无法成线时返回空串。 */
const linePath = computed(() => {
  const points = coordinates.value
  if (points.length < 2) return ''
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ')
})

/** 折线下方的浅色面积，收口到视口底边，让迷你图有轻微重量。 */
const areaPath = computed(() => {
  const points = coordinates.value
  if (points.length < 2) return ''
  const first = points[0]
  const last = points[points.length - 1]
  if (!first || !last) return ''
  return `${linePath.value} L${last.x} ${HEIGHT} L${first.x} ${HEIGHT} Z`
})
</script>

<style scoped>
.sparkline {
  width: 96px;
  height: 30px;
  overflow: visible;
  color: var(--ops-honey);
}

.sparkline__line {
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.7;
  vector-effect: non-scaling-stroke;
}

.sparkline__area {
  fill: currentcolor;
  opacity: 0.1;
}

@media (prefers-reduced-motion: reduce) {
  .sparkline {
    transition: none;
  }
}
</style>
