<template>
  <div class="trend-chart">
    <div v-if="points.length === 0" class="trend-chart__empty">暂无数据</div>
    <template v-else>
      <div class="trend-chart__plot">
        <svg
          class="trend-chart__svg"
          viewBox="0 0 640 200"
          preserveAspectRatio="none"
          role="img"
          :aria-label="label"
        >
          <defs>
            <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style="stop-color: var(--ops-honey); stop-opacity: 0.28" />
              <stop offset="100%" style="stop-color: var(--ops-honey); stop-opacity: 0" />
            </linearGradient>
          </defs>
          <line
            v-for="grid in gridLines"
            :key="`grid-${grid.index}`"
            class="trend-chart__grid"
            x1="0"
            x2="640"
            :y1="grid.y"
            :y2="grid.y"
            vector-effect="non-scaling-stroke"
          />
          <path :d="areaPath" :fill="`url(#${gradientId})`" />
          <path
            :d="linePath"
            class="trend-chart__line"
            fill="none"
            vector-effect="non-scaling-stroke"
          />
          <g v-for="point in plotPoints" :key="point.label">
            <circle
              class="trend-chart__dot"
              :cx="point.x"
              :cy="point.y"
              r="3.4"
              vector-effect="non-scaling-stroke"
            />
            <circle class="trend-chart__hit" :cx="point.x" :cy="point.y" r="12">
              <title>{{ point.label }}：{{ formatValue(point.value) }}</title>
            </circle>
          </g>
        </svg>
        <div class="trend-chart__axis" aria-hidden="true">
          <span
            v-for="grid in gridLines"
            :key="`axis-${grid.index}`"
            :style="{ top: `${grid.percent}%` }"
          >
            {{ grid.label }}
          </span>
        </div>
      </div>
      <div class="trend-chart__labels" aria-hidden="true">
        <span v-for="point in points" :key="point.label">{{ point.label }}</span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'

/**
 * 趋势面积图。
 *
 * 职责：把按时间升序的数值画成一条折线加浅色面积，并提供横轴标签与悬停提示。
 * 输入 points 已由页面按时间排好序；组件不重排、不补零，也不改变任何业务口径。
 * 只有一组数据，所以不画图例；标题由外层面板负责。
 */
const props = withDefaults(
  defineProps<{
    points: ReadonlyArray<{ label: string; value: number }>
    /** 图表的无障碍名称；由外层面板标题派生。 */
    label: string
    formatValue?: (value: number) => string
  }>(),
  {
    formatValue: (value: number) => String(value),
  },
)

const WIDTH = 640
const HEIGHT = 200
const TOP_PADDING = 16
const BOTTOM_PADDING = 10
const gradientId = `trend-area-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

/** 曲线的纵向最大值；全为 0 时用 1 兜底，避免除零。 */
const maxValue = computed(() => Math.max(1, ...props.points.map((point) => point.value)))

/** 每个时间点的坐标；只有一个点时放在视口中央。 */
const plotPoints = computed(() =>
  props.points.map((point, index) => ({
    ...point,
    x: props.points.length > 1 ? (index / (props.points.length - 1)) * WIDTH : WIDTH / 2,
    y:
      HEIGHT -
      BOTTOM_PADDING -
      (point.value / maxValue.value) * (HEIGHT - TOP_PADDING - BOTTOM_PADDING),
  })),
)

/** 折线路径；不足两个点时返回空串，避免画出误导性的单点线。 */
const linePath = computed(() => {
  if (plotPoints.value.length < 2) return ''
  return plotPoints.value
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`)
    .join(' ')
})

/** 面积路径：折线末尾落到底边，再回到起点闭合。 */
const areaPath = computed(() => {
  if (plotPoints.value.length < 2) return ''
  const first = plotPoints.value[0]
  const last = plotPoints.value[plotPoints.value.length - 1]
  if (!first || !last) return ''
  return `${linePath.value} L${last.x} ${HEIGHT} L${first.x} ${HEIGHT} Z`
})

/** 三条横向参考线；标签放在左侧，用紧凑数字避免挤压绘图区。 */
const gridLines = computed(() => {
  const steps = [0, 0.5, 1]
  return steps
    .slice()
    .reverse()
    .map((ratio, index) => ({
      index,
      y: TOP_PADDING + ratio * (HEIGHT - TOP_PADDING - BOTTOM_PADDING),
      percent: ((TOP_PADDING + ratio * (HEIGHT - TOP_PADDING - BOTTOM_PADDING)) / HEIGHT) * 100,
      label: compact(maxValue.value * ratio),
    }))
})

/** 参考线标签用「万 / 亿」压缩，数值本身仍由 title 提供完整值。 */
function compact(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)}亿`
  if (value >= 10_000) return `${(value / 10_000).toFixed(1)}万`
  return String(Math.round(value))
}
</script>

<style scoped>
.trend-chart {
  padding: 10px 4px 2px;
}

.trend-chart__empty {
  display: grid;
  min-height: 200px;
  place-items: center;
  color: var(--ops-muted);
  font-size: 12px;
}

.trend-chart__plot {
  position: relative;
  padding-left: 38px;
}

.trend-chart__svg {
  display: block;
  width: 100%;
  height: 200px;
  overflow: visible;
}

.trend-chart__grid {
  stroke: var(--ops-border-soft);
  stroke-dasharray: 3 5;
  stroke-width: 1;
}

.trend-chart__line {
  stroke: var(--ops-honey-strong);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.2;
}

.trend-chart__dot {
  fill: var(--ops-surface);
  stroke: var(--ops-honey-strong);
  stroke-width: 1.8;
}

.trend-chart__hit {
  fill: transparent;
  cursor: default;
}

.trend-chart__axis {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 34px;
}

.trend-chart__axis span {
  position: absolute;
  right: 0;
  color: var(--ops-nav-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  transform: translateY(-50%);
}

.trend-chart__labels {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin: 8px 0 0 38px;
  color: var(--ops-muted);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.trend-chart__labels span {
  flex: 1 1 0;
  text-align: center;
}

.trend-chart__labels span:first-child {
  text-align: left;
}

.trend-chart__labels span:last-child {
  text-align: right;
}
</style>
