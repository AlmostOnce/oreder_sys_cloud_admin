<template>
  <main class="ops-page ops-home" aria-labelledby="page-title">
    <section class="ops-page-heading">
      <h1 id="page-title">运营工作台</h1>
    </section>

    <section
      v-if="primaryTasks.length"
      class="ops-home__section"
      aria-labelledby="primary-tasks-title"
    >
      <div class="ops-section-heading">
        <h2 id="primary-tasks-title">常用任务</h2>
      </div>

      <div class="ops-panel ops-task-strip">
        <RouterLink
          v-for="task in primaryTasks"
          :key="task.name"
          class="ops-task"
          :to="{ name: task.name }"
        >
          <span class="ops-task__label">{{ task.label }}</span>
          <svg class="ops-task__arrow" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
          </svg>
        </RouterLink>
      </div>
    </section>

    <section class="ops-home__section" aria-labelledby="available-tools-title">
      <div class="ops-section-heading">
        <h2 id="available-tools-title">运营模块</h2>
      </div>

      <div v-if="navigation.length" class="ops-panel ops-workspace-list">
        <RouterLink
          v-for="item in navigation"
          :key="item.name"
          class="ops-workspace-row"
          :to="{ name: item.name }"
        >
          <span class="ops-workspace-row__title">{{ item.label }}</span>
          <span class="ops-workspace-row__action" aria-hidden="true">
            <svg viewBox="0 0 16 16">
              <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
            </svg>
          </span>
        </RouterLink>
      </div>

      <div v-else class="ops-panel ops-empty-capability" role="status">
        <span class="ops-state-rule" aria-hidden="true"></span>
        <h3>当前角色没有可用模块</h3>
        <p>需要访问权限请联系系统管理员。</p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { navigationForRole, primaryTasksForRole } from '../../admin/permissions.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 工作台页：把当前角色真正可用的导航入口以清单形式列出。
 *
 * 入口完全由 permissions.ts 的角色矩阵派生，不展示后端尚未提供的功能占位卡，
 * 避免用户点击后进入空页面；具体管理范围仍由服务端逐个接口校验。
 * 页面只承担导航，不解释权限模型：角色名在顶栏账号区展示，这里不再重复。
 */
const auth = useAuthStore()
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
 * 工作台私有样式：常用任务与模块都排成账页式清单，
 * 行高、分割线与箭头共用一套 4px 节奏，避免同构卡片阵列带来的模板感。
 */
.ops-home__section + .ops-home__section {
  margin-top: 32px;
}

.ops-task-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  overflow: hidden;
}

.ops-task {
  display: flex;
  min-height: 52px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 16px;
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

/* 窄屏折行时改为单列，避免第三项单独占一行却保留左边框。 */
@media (max-width: 1000px) {
  .ops-task-strip {
    grid-template-columns: 1fr;
  }

  .ops-task {
    border-bottom: 1px solid var(--ops-border-soft);
    border-left: 0;
  }

  .ops-task:last-child {
    border-bottom: 0;
  }
}

.ops-task__label {
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 500;
}

.ops-task__arrow,
.ops-workspace-row__action svg {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  fill: none;
  stroke: var(--ops-muted);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
  transition: stroke 140ms ease;
}

.ops-task:hover .ops-task__arrow,
.ops-workspace-row:hover .ops-workspace-row__action svg {
  stroke: var(--ops-primary);
}

.ops-workspace-list {
  overflow: hidden;
}

.ops-workspace-row {
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 16px;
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

.ops-workspace-row__title {
  color: var(--ops-ink);
  font-size: 14px;
}

.ops-workspace-row__action {
  display: inline-flex;
  align-items: center;
  color: var(--ops-muted);
}

.ops-section-heading {
  display: flex;
  align-items: baseline;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 12px;
}

.ops-section-heading h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 15px;
  font-weight: 600;
}

.ops-section-heading__count {
  color: var(--ops-muted);
  font-family: var(--font-mono);
  font-size: 12px;
}

.ops-empty-capability {
  padding: 32px 20px;
  text-align: center;
}

.ops-empty-capability h3 {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
}

.ops-empty-capability p {
  margin: 0;
  color: var(--ops-muted);
  font-size: 13px;
}
</style>
