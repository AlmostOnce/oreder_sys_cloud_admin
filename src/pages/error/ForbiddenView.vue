<template>
  <!-- 403 页：路由守卫判定角色无权访问时进入；服务端仍会对每个接口再次校验。 -->
  <!--
    operations-theme 只用来接入 --ops-* 设计令牌（颜色、圆角、阴影、时长与暖金晕背景），
    本页不在运营布局内，不挂这个类就拿不到令牌作用域。它不带来侧栏或顶栏。
  -->
  <main class="state-page operations-theme">
    <section class="state-card">
      <span class="state-code">403</span>
      <h1>当前账号无权访问该页面</h1>
      <p>管理端页面按岗位开放。若这是工作职责所需，请联系系统管理员调整账号角色。</p>
      <BaseButton class="state-action" @click="router.replace({ name: 'home' })">
        返回工作台
      </BaseButton>
    </section>
  </main>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '../../components/BaseButton.vue'

/** 只用于「返回工作台」这一条出口，不做任何鉴权判断。 */
const router = useRouter()
</script>

<style scoped>
/*
 * 状态页：整屏居中、留白与卡片结构来自 main.css 的 .state-page，
 * 这里只做局部升级——一张磨砂玻璃卡 + 蜂蜜金编码 + 一枚主按钮。
 * 路由与鉴权不在此处，本页只负责给出「去哪」的出口。
 */
.state-page {
  padding: 32px 20px;
}

/*
 * 卡片与登录卡同一套玻璃配方：半透明白、16px 浮层圆角、浮层阴影。
 * 403 与 404 保持完全一致的观感，两张状态页之间只有文案不同。
 */
.state-card {
  display: flex;
  width: min(420px, 100%);
  align-items: center;
  flex-direction: column;
  padding: 40px 32px 36px;
  border: 1px solid var(--ops-glass-border);
  border-radius: var(--ops-radius-popover);
  background: linear-gradient(170deg, var(--ops-glass-strong), var(--ops-glass));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 85%),
    var(--ops-shadow-float);
  backdrop-filter: blur(22px) saturate(140%);
  -webkit-backdrop-filter: blur(22px) saturate(140%);
  animation: state-card-in var(--ops-dur-slow) var(--ops-ease) both;
}

@keyframes state-card-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

/*
 * 状态码是装饰性大字（真正说明含义的是下面的一级标题），
 * 所以允许用蜂蜜金这一档；下方补一条短金线，让数字与正文之间有个收束。
 */
.state-code {
  position: relative;
  color: var(--ops-honey-strong);
  font-family: var(--font-mono);
  letter-spacing: -0.03em;
}

.state-code::after {
  display: block;
  width: 28px;
  height: 2px;
  margin: 14px auto 0;
  border-radius: var(--ops-radius-pill);
  background: linear-gradient(90deg, var(--ops-honey), var(--ops-honey-strong));
  content: '';
}

/* 正文压窄一档，避免一行拉满卡片宽度；颜色交给 main.css 的弱色。 */
.state-card p {
  max-width: 320px;
}

/* 出口按钮比默认按钮高一档：这一页只有它可点，值得更明确的目标尺寸。 */
.state-card .state-action {
  min-width: 180px;
  min-height: 40px;
  padding: 0 22px;
}

/* 减少动态：卡片不再位移，只保留必要的不透明度变化。 */
@media (prefers-reduced-motion: reduce) {
  .state-card {
    animation: none;
  }
}
</style>
