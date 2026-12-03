<template>
  <div class="donut-chart">
    <div class="donut-chart__ring-wrap">
      <svg class="donut-chart__ring" viewBox="0 0 120 120" role="img" :aria-label="label">
        <circle class="donut-chart__track" cx="60" cy="60" r="44" fill="none" stroke-width="14" />
        <circle
          v-for="segment in arcs"
          :key="segment.label"
          class="donut-chart__arc"
          cx="60"
          cy="60"
          r="44"
          fill="none"
          :stroke="segment.color"
          stroke-width="14"
          :stroke-dasharray="segment.dash"
          :stroke-dashoffset="segment.offset"
        />
      </svg>
      <span class="donut-chart__center">
        <strong>{{ centerValue }}</strong>
        <small>{{ centerLabel }}</small>
      </span>
    </div>

    <ul class="donut-chart__legend">
      <li v-for="segment in segments" :key="segment.label">
        <span
          class="donut-chart__dot"
          :style="{ background: segment.color }"
          aria-hidden="true"
        ></span>
        <span class="donut-chart__name">{{ segment.label }}</span>
        <span class="donut-chart__value">{{ valueFormatter(segment.value) }}</span>
        <span class="donut-chart__percent">{{ percentOf(segment.value) }}</span>
      </li>
      <li v-if="segments.length === 0" class="donut-chart__empty">暂无数据</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

/**
 * 分布环图。
 *
 * 职责：把已按业务口径分好组的数值画成一段圆环，并在右侧列出名称、数值与占比。
 * 输入 segments 的顺序就是环上的顺序；组件只按总和换算弧度，不合并、不重排分组。
 * 所有分组都为 0 时只画灰色轨道，避免出现一条满环造成「有数据」的错觉。
 */
const props = withDefaults(
  defineProps<{
    segments: ReadonlyArray<{ label: string; value: number; color: string }>
    centerValue: string
    centerLabel: string
    /** 图表的无障碍名称；由外层面板标题派生。 */
    label: string
    /** 图例数值的外部格式化；账号用「个」，金额用「元」，组件不猜业务单位。 */
    valueFormatter?: (value: number) => string
  }>(),
  {
    segments: () => [],
    valueFormatter: (value: number) => String(value),
  },
)

const RADIUS = 44
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const total = computed(() => props.segments.reduce((sum, segment) => sum + segment.value, 0))

/** 每段弧的虚线长度与偏移；从 12 点方向开始顺时针排列。 */
const arcs = computed(() => {
  if (total.value <= 0) return []
  let offset = 0
  return props.segments
    .filter((segment) => segment.value > 0)
    .map((segment) => {
      const length = (segment.value / total.value) * CIRCUMFERENCE
      const arc = {
        ...segment,
        dash: `${length} ${CIRCUMFERENCE - length}`,
        offset: -offset,
      }
      offset += length
      return arc
    })
})

/** 图例占比；四舍五入到整数即可，不在这里承担精确统计。 */
function percentOf(value: number): string {
  if (total.value <= 0) return '0%'
  return `${Math.round((value / total.value) * 100)}%`
}
</script>

<style scoped>
.donut-chart {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 16px 4px 4px;
}

.donut-chart__ring-wrap {
  position: relative;
  width: 132px;
  height: 132px;
  flex: 0 0 auto;
}

.donut-chart__ring {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.donut-chart__track {
  stroke: var(--ops-surface-sunken);
}

.donut-chart__arc {
  transition: stroke-dasharray var(--ops-dur-slow) var(--ops-ease);
}

.donut-chart__center {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 1px;
  pointer-events: none;
}

.donut-chart__center strong {
  color: var(--ops-ink);
  font-size: 19px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.donut-chart__center small {
  color: var(--ops-muted);
  font-size: 10.5px;
}

.donut-chart__legend {
  display: grid;
  min-width: 0;
  flex: 1 1 auto;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.donut-chart__legend li {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--ops-ink-secondary);
  font-size: 11.5px;
}

.donut-chart__dot {
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  border-radius: 50%;
}

.donut-chart__name {
  overflow: hidden;
  flex: 1 1 auto;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.donut-chart__value {
  color: var(--ops-ink);
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.donut-chart__percent {
  min-width: 32px;
  color: var(--ops-muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.donut-chart__empty {
  color: var(--ops-muted);
  font-size: 12px;
}

@media (max-width: 1100px) {
  .donut-chart {
    flex-direction: column;
    align-items: flex-start;
  }

  .donut-chart__legend {
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .donut-chart__arc {
    transition: none;
  }
}
</style>
