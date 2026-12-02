---
version: alpha
name: 点滴食光管理端
description: 冷中性、信息优先的校园餐饮运营后台
colors:
  primary: '#1E293B'
  brand: '#0F172A'
  ink: '#111827'
  muted: '#64748B'
  surface: '#FFFFFF'
  background: '#F6F7F8'
  border: '#E2E5E9'
  danger: '#B42318'
  success: '#15803D'
  panel: '#0F172A'
typography:
  sans:
    fontFamily: 'system-ui, -apple-system, "Segoe UI", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif'
  mono:
    fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, monospace'
rounded:
  DEFAULT: '6px'
  lg: '8px'
spacing:
  page-max: '1440px'
  section-gap: '24px'
components:
  button: {}
  field: {}
  notice: {}
---

# 点滴食光管理端设计约定

## Overview

面向国内校园食堂的档口负责人、餐厅经理、总经理和系统管理员。中文产品型界面，以桌面日常运营为主，窄屏可用；非营销页、不做大屏炫技。

视觉取向是 Swiss 式的信息优先：冷灰工作面、白色内容面板、1px 边框划分区域，不使用暖色纸张质感、渐变、玻璃、悬浮光效。颜色只承担两种职责——石墨表示可操作，绿色表示正常状态，红色表示危险与失败。界面不出现装饰性插画、点阵背景与品牌标语。

页面只承担操作与反馈：不写功能说明、设计意图和实现细节。规则、边界与取舍写在代码注释与文档里。

## Colors

运行时 `src/assets/tokens.css` 是唯一 CSS 值所有者，本文件镜像已接受的值。

| 语义 | 变量 | 色值 | 用途 |
| --- | --- | --- | --- |
| 导航底色 | `--ops-nav` | #0F172A | 左侧栏 |
| 导航当前项 | `--ops-nav-raised` | #1E293B | 选中项背景 |
| 主要操作 | `--ops-primary` | #1E293B | 主按钮、链接、焦点 |
| 状态强调 | `--ops-accent` | #16A34A | 成功、启用、在线 |
| 页面底色 | `--ops-background` | #F6F7F8 | 内容区背景 |
| 内容表面 | `--ops-surface` | #FFFFFF | 面板、表格、卡片 |
| 次级表面 | `--ops-surface-sunken` | #F3F5F7 | 表头、只读字段、悬停 |
| 主文字 | `--ops-ink` | #111827 | 标题与主要数据 |
| 次级文字 | `--ops-ink-secondary` | #334155 | 正文、字段标签 |
| 辅助文字 | `--ops-muted` | #64748B | 说明、表头、占位 |
| 边框 | `--ops-border` | #E2E5E9 | 面板与控件边界 |
| 弱分隔 | `--ops-border-soft` | #EDF0F2 | 表格行线 |
| 危险 | `--ops-danger` | #B42318 | 删除、封禁、错误 |
| 成功 | `--ops-success` | #15803D | 已启用、成功反馈 |
| 警告 | `--ops-warning` | #92400E | 待处理、提醒 |

绿色只用于状态，不用作按钮主色：主操作统一石墨，避免页面出现第二个"主色"。中性色统一向蓝灰偏移，页面里不出现互不相关的灰。

第一版仅浅色；强制高对比模式保留系统焦点和边框。滚动条使用 muted/border，hover 使用 ink，不隐藏。

## Typography

`sans` 映射 `--font-body`，`mono` 映射 `--font-mono`。不下载网络字体，中英文都走系统栈；金额、编号、时间等数字列用等宽字并开启 `tabular-nums`，保证列内对齐。

| 用途 | 字号 | 字重 |
| --- | --- | --- |
| 顶栏页面名 | 14px | 600 |
| 页面内 h1（视觉隐藏，供读屏） | 20px | 600 |
| 区块标题 | 13–14px | 600 |
| 表头 | 12px | 500 |
| 正文与表格 | 13px | 400 |
| 字段标签 | 12px | 500 |
| 辅助与说明 | 11–12px | 400 |
| 指标数字 | 20–22px | 600 |

## Layout

侧栏 240px，深石墨常驻；顶栏 56px，白底，左侧是「分组 / 页面名」面包屑。页面标题只在顶栏出现一次，内容区不再重复标题，`h1` 保留在 DOM 中供 `aria-labelledby` 使用。

页面内容最大 1440px，左右留白 20–32px，顶部 20px，底部 40px。区块之间 24px，面板内边距 14–18px。窄屏 760px 以下侧栏变为抽屉，顶栏只留菜单按钮与账号。

## Elevation & Depth

层级靠边框和底色表达，不靠投影：面板 `0 1px 2px rgba(15,23,42,0.04)`，对话框 `0 20px 48px rgba(15,23,42,0.18)` 配 40% 遮罩。卡片悬停只换边框颜色，不位移、不缩放、不加发光。

## Shapes

控件圆角 6px，面板与卡片 8px。状态标签 4px。所有圆角来自 `--ops-radius-control` / `--ops-radius-card` / `--ops-radius-panel`，页面不写死数值。

## Components

- **表格**：13px 正文，单元格 10/14px 内边距，表头 12px 弱色并吸附在滚动容器顶部，行悬停换 `--ops-surface-sunken`，金额与编号右对齐。
- **状态标签**：小圆点 + 11px 文字，20px 高，4px 圆角；启用态浅绿，停用态浅灰，待处理浅黄。颜色只做辅助，文字本身说明状态。
- **按钮**：主按钮石墨实心，次按钮白底描边，安静按钮无底色；高度 36px，页头操作 32px；hover、focus-visible、active、disabled、busy 都有明确状态，忙碌不改变宽高。
- **表单**：字段标签 12px 次级色，控件 36px 高、6px 圆角，聚焦时边框加深并加 3px 低透明度焦点环；错误提示贴近字段，`aria-invalid` 与 `aria-describedby` 关联。
- **提示条**：左侧 2px 竖线标识严重程度，正文用次级色，不整块染色。
- **空态**：短横线 + 标题 + 一句可执行指引，高度 200px；有创建权限时提供主操作。
- **对话框**：标题 17px，正文 12px，底部操作右对齐；不使用浏览器原生 alert/confirm。
- **图标**：内联 SVG 线形图标，1.5px 描边，不用 Unicode 符号或 emoji 冒充控件。
- **动效**：140ms 颜色与边框过渡；减少动态偏好下关闭过渡，只保留加载指示。

## Information architecture

- 顶栏面包屑 = 侧栏分组 + 页面名，页面内不再出现同名标题。
- 工作台分两段：常用任务横排三张卡，其余入口按侧栏分组铺成等宽网格。
- 列表页统一结构：页面级操作 → 筛选工具栏 → 表格/列表 → 分页。筛选与搜索同高，搜索框吸收剩余宽度。
- 菜单只展示实际已实现页面，入口由 `permissions.ts` 的角色矩阵派生，最终授权仍由服务端逐接口校验。

## Do's and Don'ts

- 颜色一律通过语义变量引用，页面与组件不写十六进制色值。
- 页面不放解释性语句：口径、边界、实现原因写在注释或本文档。
- 不伪造 KPI、在线状态、未实现菜单；不用模拟成功替代真实接口。
- 不在页面展示异常栈、令牌、HTTP 状态码中的内部细节。
- 不保存密码，不将令牌放入 URL、日志或 localStorage。

## References

控件与表格的交互契约见 `UX-CONTRACT.md`；页面结构、角色边界与后端接口见 `docs/ADMIN_STRUCTURE.md`。设计参考来自项目级 skill `ui-ux-pro-max`（Minimalism & Swiss Style + 高密度仪表盘），落地时按本系统的品牌与业务做了取舍。
