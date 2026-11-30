<template>
  <main class="ops-page ops-home" aria-labelledby="page-title">
    <section class="ops-page-heading ops-home__heading">
      <div>
        <p class="ops-kicker">校园食堂 · 运营后台</p>
        <h1 id="page-title">运营工作台</h1>
        <p class="ops-page-lead">
          你好，{{ auth.profile?.username }}。以下入口由当前岗位的管理范围决定。
        </p>
      </div>
      <span class="ops-identity-chip">
        <span class="ops-identity-chip__dot" aria-hidden="true"></span>
        {{ roleName }}
      </span>
    </section>

    <section
      v-if="primaryTasks.length"
      class="ops-home__section ops-home__primary"
      aria-labelledby="primary-tasks-title"
    >
      <div class="ops-section-heading">
        <div>
          <p class="ops-kicker">按岗位排序</p>
          <h2 id="primary-tasks-title">常用任务</h2>
        </div>
        <span class="ops-section-heading__count">进入后仍按管理范围校验</span>
      </div>

      <div class="ops-panel ops-task-strip">
        <RouterLink
          v-for="(task, index) in primaryTasks"
          :key="task.name"
          class="ops-task"
          :to="{ name: task.name }"
        >
          <span class="ops-task__index" aria-hidden="true">
            {{ String(index + 1).padStart(2, '0') }}
          </span>
          <span class="ops-task__body">
            <span class="ops-task__label">{{ task.label }}</span>
            <span class="ops-task__description">{{ task.description }}</span>
          </span>
          <svg class="ops-task__arrow" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
          </svg>
        </RouterLink>
      </div>
    </section>

    <section class="ops-home__section" aria-labelledby="available-tools-title">
      <div class="ops-section-heading">
        <div>
          <p class="ops-kicker">工作区</p>
          <h2 id="available-tools-title">可访问的运营模块</h2>
        </div>
        <span class="ops-section-heading__count">{{ navigation.length }} 个模块</span>
      </div>

      <div v-if="navigation.length" class="ops-panel ops-workspace-list">
        <RouterLink
          v-for="(item, index) in navigation"
          :key="item.name"
          class="ops-workspace-row"
          :to="{ name: item.name }"
        >
          <span class="ops-workspace-row__index" aria-hidden="true">
            {{ String(index + 1).padStart(2, '0') }}
          </span>
          <span class="ops-workspace-row__body">
            <span class="ops-workspace-row__title">{{ item.label }}</span>
            <span class="ops-workspace-row__description">{{ item.description }}</span>
          </span>
          <span class="ops-workspace-row__action">
            打开
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
            </svg>
          </span>
        </RouterLink>
      </div>

      <div v-else class="ops-panel ops-empty-capability" role="status">
        <span class="ops-state-rule" aria-hidden="true"></span>
        <h3>当前角色暂无可用的业务管理入口</h3>
        <p>可用功能由后端角色和管理范围决定；如果你认为这是配置问题，请联系系统管理员。</p>
      </div>
    </section>

    <footer class="ops-home__footnote">
      <p>
        页面入口只用于导航。每条餐厅、档口和菜单数据的可见范围及操作权限，仍由对应业务服务实时校验。
      </p>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { navigationForRole, primaryTasksForRole } from '../../admin/permissions.ts'
import { roleLabel } from '../../auth/policy.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 工作台页：把当前角色真正可用的导航入口以清单形式列出。
 *
 * 入口完全由 permissions.ts 的角色矩阵派生，不展示后端尚未提供的功能占位卡，
 * 避免用户点击后进入空页面；具体管理范围仍由服务端逐个接口校验。
 * 页面标题使用工作台语境，不在标题里寒暄；账号问候降级为导语，保持信息层级稳定。
 */
const auth = useAuthStore()
/** 当前角色中文名，仅用于展示。 */
const roleName = computed(() => roleLabel(auth.profile?.roleCode ?? ''))
/** 当前角色可见的业务模块入口；为空表示该角色没有可操作模块。 */
const navigation = computed(() => navigationForRole(auth.profile?.roleCode))
/**
 * 常用任务：按岗位当天优先事项排序，最多三个。
 *
 * 数据仍来自同一份导航矩阵，只调整顺序，不新增后端未提供的快捷操作；
 * 角色无可用入口时返回空数组，模板直接不渲染该区块。
 */
const primaryTasks = computed(() => primaryTasksForRole(auth.profile?.roleCode))
</script>

<style scoped>
/*
 * 工作台私有样式：模块入口用清单行而不是等宽卡片阵列，
 * 行高、编号与按钮都落在同一套 4px 节奏内，避免三张同构卡片带来的模板感。
 */
.ops-home__heading {
  align-items: center;
}

.ops-identity-chip {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-ink-secondary);
  background: var(--ops-surface);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}

.ops-identity-chip__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ops-success);
}

.ops-home__section {
  margin-top: 40px;
}

/* 常用任务紧跟页头，页头已有下边距，这里不再叠加顶部间距。 */
.ops-home__primary {
  margin-top: 0;
}

/*
 * 常用任务用一条横向清单，而不是三张等权卡片：
 * 同一块面板内用发丝线分隔，悬停才出现底色，保持工作台的安静层次。
 */
.ops-task-strip {
  display: grid;
  /* 任务不足三项时（如系统管理员）自动均分剩余宽度，不留下空白列。 */
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  overflow: hidden;
}

.ops-task {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 10px;
  padding: 16px 18px;
  border-left: 1px solid var(--ops-border-soft);
  color: inherit;
  text-decoration: none;
  transition: background-color 140ms ease;
}

.ops-task:first-child {
  border-left: 0;
}

.ops-task:hover {
  background: var(--ops-surface-sunken);
}

.ops-task__index {
  color: var(--ops-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  line-height: 1.9;
}

.ops-task__body {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.ops-task__label {
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.ops-task__description {
  display: -webkit-box;
  overflow: hidden;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.ops-task__arrow {
  width: 14px;
  height: 14px;
  margin-top: 3px;
  fill: none;
  stroke: var(--ops-primary);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.ops-section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}

.ops-section-heading h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 0;
}

.ops-section-heading__count {
  color: var(--ops-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.ops-workspace-list {
  overflow: hidden;
}

.ops-workspace-row {
  display: grid;
  min-height: 72px;
  grid-template-columns: 40px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--ops-border-soft);
  color: inherit;
  text-decoration: none;
  transition: background-color 140ms ease;
}

.ops-workspace-row:last-child {
  border-bottom: 0;
}

.ops-workspace-row:hover {
  background: var(--ops-surface-sunken);
}

.ops-workspace-row__index {
  color: var(--ops-muted);
  font-family: var(--font-mono);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.ops-workspace-row__body {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.ops-workspace-row__title {
  color: var(--ops-ink);
  font-size: 15px;
  font-weight: 600;
}

.ops-workspace-row__description {
  color: var(--ops-muted);
  font-size: 13px;
  line-height: 1.6;
}

.ops-workspace-row__action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--ops-primary);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
}

.ops-workspace-row__action svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.ops-empty-capability {
  display: grid;
  min-height: 200px;
  align-content: center;
  justify-items: center;
  gap: 8px;
  padding: 32px;
  color: var(--ops-muted);
  text-align: center;
}

.ops-empty-capability h3 {
  margin: 4px 0 0;
  color: var(--ops-ink);
  font-size: 15px;
  font-weight: 600;
}

.ops-empty-capability p {
  max-width: 460px;
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
}

.ops-home__footnote {
  margin-top: 32px;
  padding-top: 16px;
  border-top: 1px solid var(--ops-border);
}

.ops-home__footnote p {
  max-width: 760px;
  margin: 0;
  color: var(--ops-muted);
  font-size: 12px;
  line-height: 1.7;
}

@media (max-width: 760px) {
  .ops-home__section {
    margin-top: 32px;
  }

  .ops-home__primary {
    margin-top: 0;
  }

  /* 窄屏改为纵向清单，分隔线从左侧转到顶部，避免三项被压成过窄的列。 */
  .ops-task-strip {
    grid-template-columns: 1fr;
  }

  .ops-task {
    border-top: 1px solid var(--ops-border-soft);
    border-left: 0;
    padding: 14px 16px;
  }

  .ops-task:first-child {
    border-top: 0;
  }

  .ops-workspace-row {
    grid-template-columns: 32px minmax(0, 1fr);
    padding: 14px 16px;
  }

  .ops-workspace-row__action {
    display: none;
  }
}

@media (max-width: 520px) {
  .ops-home__heading {
    flex-direction: row;
    align-items: flex-start;
  }
}
</style>
