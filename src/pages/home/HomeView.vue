<template>
  <main class="ops-page ops-home" aria-labelledby="page-title">
    <h1 id="page-title" class="ops-visually-hidden">运营工作台</h1>

    <section v-if="entries.length" class="ops-panel ops-home__panel" aria-labelledby="entries-title">
      <header class="ops-home__panel-head">
        <h2 id="entries-title">常用功能</h2>
        <span class="ops-home__panel-meta">{{ roleName }} · {{ entries.length }} 个可用入口</span>
      </header>

      <div class="ops-entry-grid">
        <RouterLink
          v-for="entry in entries"
          :key="entry.name"
          class="ops-entry"
          :to="{ name: entry.name }"
        >
          <span class="ops-entry__icon" aria-hidden="true">
            <svg viewBox="0 0 20 20">
              <path v-for="path in entry.icon" :key="path" :d="path" />
            </svg>
          </span>
          <span class="ops-entry__text">
            <span class="ops-entry__name">{{ entry.label }}</span>
            <span v-if="entry.description" class="ops-entry__desc">{{ entry.description }}</span>
          </span>
        </RouterLink>
      </div>
    </section>

    <div v-else class="ops-panel ops-empty-capability" role="status">
      <h2>当前角色没有可用模块</h2>
      <p>需要访问权限请联系系统管理员。</p>
    </div>

    <div v-if="entries.length" class="ops-home__bottom">
      <section class="ops-panel" aria-labelledby="account-title">
        <header class="ops-home__panel-head">
          <h2 id="account-title">当前账号</h2>
        </header>
        <dl class="ops-kv">
          <dt>登录账号</dt>
          <dd class="ops-kv__mono">{{ auth.profile?.userNo || '—' }}</dd>
          <dt>角色</dt>
          <dd>{{ roleName }}</dd>
          <dt>可见模块</dt>
          <dd>{{ entries.length }} 个</dd>
          <dt>数据范围</dt>
          <dd>由服务端在每次请求时校验，前端仅按角色隐藏入口</dd>
        </dl>
      </section>

      <section class="ops-panel" aria-labelledby="note-title">
        <header class="ops-home__panel-head">
          <h2 id="note-title">说明</h2>
        </header>
        <p class="ops-home__note">
          侧栏与页签的顺序由角色决定，切换岗位后菜单分组会随之变化；没有权限的模块不会出现在任何入口里。
        </p>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { navigationGroupsForRole, primaryTasksForRole } from '../../admin/permissions.ts'
import { roleLabel } from '../../auth/policy.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 工作台页：把当前角色可用的入口铺成一张功能网格。
 *
 * 入口完全由 permissions.ts 的角色矩阵派生，不展示后端尚未提供的功能占位，
 * 避免用户点击后进入空页面；具体管理范围仍由服务端逐个接口校验。
 * 高频入口排在最前，其余按侧栏分组顺序补齐，两者合并后去重。
 */
const auth = useAuthStore()
const roleName = computed(() => roleLabel(auth.profile?.roleCode ?? ''))
const groups = computed(() => navigationGroupsForRole(auth.profile?.roleCode))

/**
 * 每个模块的线条图标与一句说明。
 *
 * 图标是纯装饰，统一 20 栅格 1.6 描边；说明只描述模块职责，
 * 不放任何"待处理 N 条"这类需要后端聚合才能成立的信息。
 */
const MODULE_META: Record<string, { icon: string[]; description: string }> = {
  restaurants: {
    icon: ['M3 8.5 10 3l7 5.5V17H3Z', 'M8 17v-5h4v5'],
    description: '门店信息与营业状态',
  },
  windows: {
    icon: ['M3 5.5h14v9H3Z', 'M7.5 5.5v9M12.5 5.5v9'],
    description: '档口与商品维护',
  },
  orders: {
    icon: ['M3.5 5.5h13v9h-13Z', 'M6.5 10h7'],
    description: '订单查询与状态跟进',
  },
  pickup: {
    icon: ['M4 10.5 8 14.5 16 6'],
    description: '取餐核销与出餐',
  },
  refunds: {
    icon: ['M4 4h12v12H4Z', 'M7.5 8h5M7.5 12h3'],
    description: '待审退款申请',
  },
  reviews: {
    icon: ['M10 3.2 12 8l5 .4-3.8 3.3 1.2 4.9L10 13.9 5.6 16.6l1.2-4.9L3 8.4 8 8Z'],
    description: '顾客评价与回复',
  },
  tickets: {
    icon: ['M3.5 5.5h13v9h-13Z', 'M3.5 5.5 10 10l6.5-4.5'],
    description: '问题跟进与闭环',
  },
  coupons: {
    icon: ['M3 8h11l3-3v10l-3-3H3Z'],
    description: '券面规则与发放',
  },
  announcements: {
    icon: ['M4 3.5h9l3 3V17H4Z', 'M7 8h6M7 11.5h6'],
    description: '对外公告发布',
  },
  accounts: {
    icon: ['M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M4.5 17c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5'],
    description: '账号与角色分配',
  },
  audit: {
    icon: ['M4 3.5h12v13H4Z', 'M7 8h6M7 11h6M7 14h3'],
    description: '操作与登录记录',
  },
  scopes: {
    icon: ['M10 4a6 6 0 1 0 0 12A6 6 0 0 0 10 4Z', 'M10 6.8v3.4l2.4 1.4'],
    description: '授权门店与数据边界',
  },
  stats: {
    icon: ['M3.5 16.5h13', 'M6 16.5V9M10 16.5V4.5M14 16.5v-5'],
    description: '流水、订单与退款率',
  },
  reports: {
    icon: ['M4 3.5h12v13H4Z', 'M7 8h6M7 11h6M7 14h3'],
    description: '按周期导出对账',
  },
}

/** 兜底图标：权限矩阵新增页面而这里还没来得及补图标时，仍能占位显示。 */
const FALLBACK_ICON = ['M4 4h12v12H4Z', 'M8 8h4v4H8Z']

interface HomeEntry {
  name: string
  label: string
  icon: string[]
  description: string
}

/** 高频入口在前，其余按分组顺序补齐；同名只保留第一次出现的位置。 */
const entries = computed<HomeEntry[]>(() => {
  const ordered = [
    ...primaryTasksForRole(auth.profile?.roleCode),
    ...groups.value.flatMap((group) => group.items),
  ]
  const seen = new Set<string>()
  const result: HomeEntry[] = []
  for (const item of ordered) {
    if (seen.has(item.name)) continue
    seen.add(item.name)
    const meta = MODULE_META[item.name]
    result.push({
      name: item.name,
      label: item.label,
      icon: meta?.icon ?? FALLBACK_ICON,
      description: meta?.description ?? '',
    })
  }
  return result
})
</script>

<style scoped>
/* 首屏两段：功能网格在上，账号与说明在下，间距与列表页卡片保持一致。 */
.ops-home__bottom {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 14px;
  margin-top: 14px;
}

.ops-home__panel-head {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 16px;
  border-bottom: 1px solid var(--ops-border-soft);
}

.ops-home__panel-head h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 13px;
  font-weight: 600;
}

.ops-home__panel-meta {
  color: var(--ops-muted);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

/* 三列固定：九宫格在 1440 下正好三行，条目少时也不把单个卡片拉宽。 */
.ops-entry-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  padding: 16px;
}

.ops-entry {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 11px;
  padding: 16px 14px;
  border: 1px solid var(--ops-border-soft);
  border-radius: var(--ops-radius-control);
  color: inherit;
  text-decoration: none;
  transition:
    border-color 160ms ease,
    background-color 160ms ease;
}

.ops-entry:hover {
  border-color: var(--ops-border-strong);
  background: var(--ops-surface-sunken);
}

.ops-entry__icon {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 2px;
  color: var(--ops-ink-secondary);
  background: var(--ops-surface-sunken);
  transition:
    color 160ms ease,
    background-color 160ms ease;
}

.ops-entry:hover .ops-entry__icon {
  color: var(--ops-primary);
  background: var(--ops-primary-soft);
}

.ops-entry__icon svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.ops-entry__text {
  display: grid;
  min-width: 0;
  gap: 1px;
}

.ops-entry__name {
  overflow: hidden;
  color: var(--ops-ink);
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ops-entry__desc {
  overflow: hidden;
  color: var(--ops-muted);
  font-size: 11.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 账号信息用两列键值，标签右对齐到同一条线，读起来像一张小档案。 */
.ops-kv {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 14px 16px;
  margin: 0;
  padding: 18px 16px;
  font-size: 12.5px;
}

.ops-kv dt {
  color: var(--ops-muted);
}

.ops-kv dd {
  margin: 0;
  color: var(--ops-ink-secondary);
}

.ops-kv__mono {
  color: var(--ops-ink);
  font-family: var(--font-mono);
  font-size: 12px;
}

.ops-home__note {
  margin: 0;
  padding: 18px 16px;
  color: var(--ops-muted);
  font-size: 12.5px;
  line-height: 1.8;
}

.ops-empty-capability {
  padding: 40px 20px;
  text-align: center;
}

.ops-empty-capability h2 {
  margin: 0 0 4px;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.ops-empty-capability p {
  margin: 0;
  color: var(--ops-muted);
  font-size: 13px;
}

@media (max-width: 1080px) {
  .ops-entry-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .ops-home__bottom {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .ops-entry-grid {
    grid-template-columns: 1fr;
    padding: 12px;
  }
}
</style>
