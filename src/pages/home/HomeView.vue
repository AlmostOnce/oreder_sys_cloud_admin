<template>
  <main class="ops-page ops-home" aria-labelledby="page-title">
    <section class="ops-page-heading ops-home__heading">
      <div>
        <p class="ops-kicker">CAMPUS DINING · OPERATIONS</p>
        <h1 id="page-title">你好，{{ auth.profile?.username }}</h1>
        <p class="ops-page-lead">以下是当前账号可访问的管理功能。</p>
      </div>
      <div class="ops-identity-chip">
        <span class="ops-identity-chip__dot" aria-hidden="true"></span>
        <span>{{ roleName }}</span>
      </div>
    </section>

    <section class="ops-home__section" aria-labelledby="available-tools-title">
      <div class="ops-section-heading">
        <div>
          <p class="ops-kicker">可用工作区</p>
          <h2 id="available-tools-title">从这里继续处理日常运营</h2>
        </div>
        <span class="ops-section-heading__count"
          >{{ navigation.length + (canOpenCatalog ? 1 : 0) }} 项</span
        >
      </div>

      <div v-if="navigation.length || canOpenCatalog" class="ops-feature-grid">
        <RouterLink
          v-for="item in navigation"
          :key="item.name"
          class="ops-feature-card"
          :to="{ name: item.name }"
        >
          <span class="ops-feature-card__eyebrow">管理模块</span>
          <span class="ops-feature-card__title">{{ item.label }}</span>
          <span class="ops-feature-card__description">{{ item.description }}</span>
          <span class="ops-feature-card__action">打开模块 <span aria-hidden="true">→</span></span>
        </RouterLink>
        <RouterLink
          v-if="canOpenCatalog"
          class="ops-feature-card ops-feature-card--catalog"
          :to="{ name: 'windows' }"
        >
          <span class="ops-feature-card__eyebrow">商品维护</span>
          <span class="ops-feature-card__title">分类与菜品</span>
          <span class="ops-feature-card__description">从档口进入菜单，维护分类、菜品和图片。</span>
          <span class="ops-feature-card__action">先选择档口 <span aria-hidden="true">→</span></span>
        </RouterLink>
      </div>

      <div v-else class="ops-panel ops-empty-capability" role="status">
        <span class="ops-state-rule" aria-hidden="true"></span>
        <h3>当前角色暂无可用的业务管理入口</h3>
        <p>可用功能由后端角色和数据范围决定；如果你认为这是配置问题，请联系系统管理员。</p>
      </div>
    </section>

    <section
      v-if="auth.profile?.roleCode === 'SYSTEM_ADMIN'"
      class="ops-honest-gap"
      aria-labelledby="gap-title"
    >
      <div class="ops-honest-gap__mark" aria-hidden="true">i</div>
      <div>
        <p class="ops-kicker">能力边界</p>
        <h2 id="gap-title">账号管理尚不可用</h2>
        <p>
          后端目前没有管理端用户列表或检索接口。为避免手填用户编号造成误操作，这里暂不提供改角色或停用账号的入口。
        </p>
      </div>
    </section>

    <section class="ops-home__footnote" aria-label="数据安全说明">
      <span class="ops-home__footnote-rule" aria-hidden="true"></span>
      <p>
        页面入口只用于导航。每条餐厅、档口和菜单数据的可见范围及操作权限，仍由对应业务服务实时校验。
      </p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { CATALOG_ALLOWED_ROLES, navigationForRole, roleCanAccess } from '../../admin/permissions.ts'
import { roleLabel } from '../../auth/policy.ts'
import { useAuthStore } from '../../stores/auth.ts'

/**
 * 工作台页：把当前角色真正可用的导航入口以卡片形式列出。
 *
 * 入口完全由 permissions.ts 的角色矩阵派生，不展示后端尚未提供的功能占位卡，
 * 避免用户点击后进入空页面；具体数据范围仍由服务端逐个接口校验。
 */
const auth = useAuthStore()
/** 当前角色中文名，仅用于展示。 */
const roleName = computed(() => roleLabel(auth.profile?.roleCode ?? ''))
/** 当前角色可见的业务模块入口；为空表示该角色没有可操作模块。 */
const navigation = computed(() => navigationForRole(auth.profile?.roleCode))
/** 菜单维护与档口管理共用角色边界，因此单独派生一张“分类与菜品”入口卡。 */
const canOpenCatalog = computed(() => roleCanAccess(auth.profile?.roleCode, CATALOG_ALLOWED_ROLES))
</script>

<style scoped>
/* 页面私有样式：仅作用于本页面，公共布局与共享元素样式保留在 src/assets 中。 */
.ops-home__heading {
  align-items: center;
}

.ops-identity-chip {
  display: inline-flex;
  min-height: 34px;
  align-items: center;
  gap: 8px;
  padding: 0 11px;
  border: 1px solid #d6e4df;
  border-radius: 999px;
  color: var(--ops-success);
  background: #f4faf6;
  font-size: 11px;
  font-weight: 680;
  white-space: nowrap;
}

.ops-identity-chip__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ops-success);
}

.ops-home__section {
  margin-top: 48px;
}

.ops-section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 16px;
}

.ops-section-heading h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.025em;
}

.ops-section-heading__count {
  color: var(--ops-muted);
  font-size: 10px;
}

.ops-feature-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.ops-feature-card {
  position: relative;
  display: flex;
  min-height: 202px;
  flex-direction: column;
  align-items: flex-start;
  padding: 22px 22px 18px;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-panel);
  color: inherit;
  background: var(--ops-surface);
  box-shadow: var(--ops-shadow-panel);
  text-decoration: none;
  transition:
    transform 150ms ease,
    border-color 150ms ease,
    box-shadow 150ms ease;
}

.ops-feature-card:hover {
  border-color: #a9c6bd;
  box-shadow: 0 17px 36px rgb(20 43 53 / 9%);
  transform: translateY(-2px);
}

.ops-feature-card::before {
  position: absolute;
  top: -1px;
  right: 21px;
  width: 27px;
  height: 4px;
  border-radius: 0 0 4px 4px;
  background: var(--ops-accent);
  content: '';
}

.ops-feature-card--catalog::before {
  background: var(--ops-primary);
}

.ops-feature-card__eyebrow {
  color: var(--ops-muted);
  font-size: 9px;
  font-weight: 750;
  letter-spacing: 0.1em;
}

.ops-feature-card__title {
  margin-top: 19px;
  color: var(--ops-ink);
  font-size: 19px;
  font-weight: 720;
  letter-spacing: -0.035em;
}

.ops-feature-card__description {
  max-width: 250px;
  margin-top: 7px;
  color: var(--ops-muted);
  font-size: 11px;
  line-height: 1.7;
}

.ops-feature-card__action {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 16px;
  color: var(--ops-primary);
  font-size: 11px;
  font-weight: 700;
}

.ops-feature-card__action span {
  font-size: 15px;
  transition: transform 150ms ease;
}

.ops-feature-card:hover .ops-feature-card__action span {
  transform: translateX(3px);
}

.ops-empty-capability {
  min-height: 200px;
}

.ops-honest-gap {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin-top: 28px;
  padding: 20px 22px;
  border: 1px solid #e6ddc7;
  border-radius: 12px;
  background: #fbf8ef;
}

.ops-honest-gap__mark {
  display: grid;
  width: 25px;
  height: 25px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 50%;
  color: #745812;
  background: #f2e6c7;
  font-family: Georgia, serif;
  font-size: 14px;
  font-style: italic;
  font-weight: 700;
}

.ops-honest-gap .ops-kicker {
  color: #82631b;
}

.ops-honest-gap h2 {
  margin: 0;
  color: var(--ops-ink);
  font-size: 14px;
}

.ops-honest-gap p:last-child {
  max-width: 760px;
  margin: 5px 0 0;
  color: #6f6a5c;
  font-size: 11px;
  line-height: 1.75;
}

.ops-home__footnote {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-top: 38px;
  padding-top: 17px;
  border-top: 1px solid var(--ops-border);
}

.ops-home__footnote-rule {
  width: 3px;
  height: 29px;
  flex: 0 0 auto;
  border-radius: 3px;
  background: var(--ops-primary);
}

.ops-home__footnote p {
  max-width: 760px;
  margin: 0;
  color: var(--ops-muted);
  font-size: 10px;
  line-height: 1.8;
}

@media (max-width: 1000px) {
  .ops-feature-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .ops-feature-grid {
    grid-template-columns: 1fr;
  }

  .ops-feature-card {
    min-height: 177px;
  }

  .ops-home__section {
    margin-top: 36px;
  }
}

@media (max-width: 520px) {
  .ops-home__heading {
    flex-direction: row;
    align-items: flex-start;
  }

  .ops-identity-chip {
    padding: 0 8px;
    font-size: 10px;
  }
}
</style>
