<template>
  <main class="ops-page ops-home" aria-labelledby="page-title">
    <h1 id="page-title" class="ops-visually-hidden">运营工作台</h1>

    <section
      v-if="primaryTasks.length"
      class="ops-home__section"
      aria-labelledby="primary-tasks-title"
    >
      <div class="ops-section-heading">
        <h2 id="primary-tasks-title">常用任务</h2>
      </div>

      <div class="ops-task-grid">
        <RouterLink
          v-for="task in primaryTasks"
          :key="task.name"
          class="ops-task-card"
          :to="{ name: task.name }"
        >
          <span class="ops-task-card__label">{{ task.label }}</span>
          <svg class="ops-card-arrow" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
          </svg>
        </RouterLink>
      </div>
    </section>

    <section class="ops-home__section" aria-labelledby="available-tools-title">
      <div class="ops-section-heading">
        <h2 id="available-tools-title">运营模块</h2>
      </div>

      <div v-if="groups.length" class="ops-module-groups">
        <section v-for="group in groups" :key="group.key" class="ops-module-group">
          <h3>{{ group.label }}</h3>
          <div class="ops-module-grid">
            <RouterLink
              v-for="item in group.items"
              :key="item.name"
              class="ops-module-card"
              :to="{ name: item.name }"
            >
              <span>{{ item.label }}</span>
              <svg class="ops-card-arrow" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
              </svg>
            </RouterLink>
          </div>
        </section>
      </div>

      <div v-else class="ops-panel ops-empty-capability" role="status">
        <h3>当前角色没有可用模块</h3>
        <p>需要访问权限请联系系统管理员。</p>
      </div>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { navigationGroupsForRole, primaryTasksForRole } from '../../admin/permissions.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 工作台页：把当前角色可用的入口排成两段——常用任务横排，其余按侧栏分组铺成网格。
 *
 * 入口完全由 permissions.ts 的角色矩阵派生，不展示后端尚未提供的功能占位卡，
 * 避免用户点击后进入空页面；具体管理范围仍由服务端逐个接口校验。
 * 常用任务是运营模块的子集，因此两段用不同的版式区分主次，而不是并排两份同样的清单。
 */
const auth = useAuthStore()
/** 当前角色可见的模块分组；为空表示该角色没有可操作模块。 */
const groups = computed(() => navigationGroupsForRole(auth.profile?.roleCode))
/** 常用任务：按岗位当天优先事项排序，最多三个。 */
const primaryTasks = computed(() => primaryTasksForRole(auth.profile?.roleCode))
</script>

<style scoped>
/*
 * 工作台私有样式：常用任务用三列大卡，模块按分组铺成小卡网格。
 * 卡片共用 1px 边框与 10px 圆角，hover 只换边框色与底色，不加阴影和位移。
 */
.ops-home__section + .ops-home__section {
  margin-top: 28px;
}

.ops-section-heading {
  display: flex;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 10px;
}

.ops-section-heading h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 14px;
  font-weight: 600;
}

.ops-task-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.ops-task-card {
  display: flex;
  min-height: 72px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 16px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-card);
  background: var(--ops-surface);
  color: inherit;
  text-decoration: none;
  transition:
    border-color 140ms ease,
    background-color 140ms ease;
}

.ops-task-card:hover {
  border-color: var(--ops-primary);
  background: var(--ops-surface-sunken);
}

.ops-task-card__label {
  color: var(--ops-ink);
  font-size: 15px;
  font-weight: 600;
}

.ops-card-arrow {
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

.ops-task-card:hover .ops-card-arrow,
.ops-module-card:hover .ops-card-arrow {
  stroke: var(--ops-primary);
}

/* 分组标题用小号弱色，靠组间距把模块分成几块，避免长清单没有停顿。 */
.ops-module-group + .ops-module-group {
  margin-top: 20px;
}

.ops-module-group h3 {
  margin: 0 0 8px;
  color: var(--ops-muted);
  font-size: 12px;
  font-weight: 500;
}

/* 固定列数而不是自适应填充：同一分组内卡片等宽，分组条目少时右侧留白也不拉大单个卡片。 */
.ops-module-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 1180px) {
  .ops-module-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .ops-module-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .ops-module-grid {
    grid-template-columns: 1fr;
  }
}

.ops-module-card {
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 14px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  background: var(--ops-surface);
  color: var(--ops-ink);
  font-size: 13px;
  text-decoration: none;
  transition:
    border-color 140ms ease,
    background-color 140ms ease;
}

.ops-module-card:hover {
  border-color: var(--ops-primary);
  background: var(--ops-surface-sunken);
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
