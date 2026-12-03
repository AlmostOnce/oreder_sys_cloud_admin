# 运营工作台指标接入计划

## 背景

工作台已完成视觉重构：问候区、四项真实概览（可见模块、常用入口、当前角色、登录账号）和按侧栏分组的入口网格。
当前刻意不展示业务 KPI，因为现有管理端接口是游标分页，没有总数，前端无法从首页数据可靠推算“待处理量”，伪造数字比空着更糟。

本计划只解决一个问题：让工作台出现**可点击、可解释、按数据范围收敛**的业务指标。指标不在前端重算，全部来自服务端聚合或计数。

## 实施状态（2026-12-03）

四个汇总/计数接口与前端账号汇总接入已完成，后端仅做源码静态检查，未运行 Maven：

| 接口 | 状态 | 说明 |
| --- | --- | --- |
| `GET /users/admin/directory/summary` | 已实现 | 账号总量、启用/封禁、管理角色、角色分布、近 7 日新增与累计，数据库端聚合 |
| `GET /orders/admin/queue/summary` | 已实现 | 按授权档口统计已支付、制作中、待取货 |
| `GET /orders/refunds/manage/summary` | 已实现 | 档口负责人统计待审批，经理统计争议；总经理全平台范围不限档口 |
| `GET /support/management/tickets/summary` | 已实现 | 按状态统计待受理、处理中、已关闭，口径与工单队列一致 |

账号治理页与系统管理员工作台已改为直接调用 `/users/admin/directory/summary`，不再逐页拉取游标目录本地统计。工作台指标卡尚未全部接入，前端接入步骤见第四节。

## 现状核对（2026-12-03）

已存在、可直接复用的接口：

| 接口 | 位置 | 能力 | 角色 |
| --- | --- | --- | --- |
| `GET /statistics/admin/sales-report` | `statistics-service` `AdminSalesReportController` | 按操作者范围聚合销售额、订单数、客单价、份数、分档口明细与趋势 | 档口负责人、餐厅经理、总经理 |
| `GET /orders/admin/queue` | `order-service` `OrderController` | 游标分页的档口订单队列，可按状态筛选 | 档口负责人、餐厅经理 |
| `GET /orders/refunds/manage` | `order-service` `OrderRefundController` | 游标分页的待审批与争议退款队列 | 档口负责人、餐厅经理、总经理 |
| `GET /support/management/tickets` | `support-service` `SupportManagementController` | 游标分页的工单队列，含状态、类型、档口筛选 | 支持管理角色 |

结论：

- **销售类指标无需新增接口**。用当天 `from`/次日 `to`、`bucket=HOUR`、`compare=PREVIOUS` 调经营报表即可拿到今日销售额、订单数、客单价，并顺带得到环比。
- **待办类指标必须新增轻量计数接口**。订单、退款、工单都只有游标分页，`items.length` 只代表第一页，不能当作待办总数。
- 系统管理员没有销售报表权限，工作台不能给该角色请求销售数据。

## 指标与角色矩阵

只放置“点进去就能处理”的指标，避免纯展示型数字。

| 指标 | 档口负责人 | 餐厅经理 | 总经理 | 系统管理员 | 数据来源 |
| --- | --- | --- | --- | --- | --- |
| 今日销售额 | ✅ 直接授权档口 | ✅ 本餐厅 | ✅ 全平台 | — | 经营报表（复用） |
| 今日已支付订单 | ✅ | ✅ | ✅ | — | 经营报表（复用） |
| 待制作 / 待取餐 | ✅ | ✅ | — | — | 新增订单计数 |
| 待审批退款 | ✅ | ✅ | ✅ | — | 新增退款计数 |
| 待处理工单 | — | ✅ | ✅ | ✅ | 新增工单计数 |
| 待回复评价 | ✅ | ✅ | ✅ | — | 暂缓（见开放问题） |

每张指标卡必须带入口：销售额与订单数跳经营报表，待制作跳订单工作台，退款跳退款审批，工单跳售后工单。
后端无权限或服务暂不可用时，卡片显示 `—` 和“暂不可用”，**不能用 0 代替**，否则会被误读为“没有待办”。

## 一、复用现有销售报表（前端即可完成）

新增 `src/api/workbench.ts`，封装：

```ts
fetchWorkbenchSales(): Promise<SalesReport>
```

请求参数：

- `from`：本地当天 `00:00:00`
- `to`：本地次日 `00:00:00`（接口终点不含，保证当天完整）
- `bucket=HOUR`：工作台只需要今日趋势
- `compare=PREVIOUS`：展示今日相对昨日的销售额变化

约束：

- 仅 `STALL_MANAGER` / `RESTAURANT_MANAGER` / `GENERAL_MANAGER` 发起请求，`SYSTEM_ADMIN` 不发。
- 不传 `windowId`、`restaurantId`，范围完全由服务端从操作者快照解析。
- 失败时卡片进入“暂不可用”，不回退到本地估算。

## 二、订单服务新增计数接口

### 2.1 档口待办计数

`GET /orders/admin/queue/summary?windowId=`

- 权限：`hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')`，与队列接口一致。
- `windowId` 可选；传值时校验该档口在操作者数据范围内，不传时按操作者全部授权档口汇总。
- 复用 `DefaultDataScopeService` 的范围解析与 `OrderController` 现有角色判断，不新增一套范围逻辑。

响应：

```json
{
  "windowId": 12,
  "paid": 2,
  "preparing": 3,
  "waitingPickup": 5
}
```

实现上新增 `OrderWindowScopeResolver` 统一把餐厅范围经 product-service 展开为档口集合，订单与退款计数共用；远程失败返回 503，不回退为空范围。

### 2.2 退款待办计数

`GET /orders/refunds/manage/summary`

- 权限：`hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER','GENERAL_MANAGER')`，与退款队列一致。
- 范围规则直接复用 `OrderRefundController.queue` 传入的 `manager`、`general` 语义：
  - 档口负责人：直接授权档口的待审批退款；
  - 餐厅经理：授权档口的争议退款；
  - 总经理：持有全平台范围时不限档口，否则按授权档口统计争议退款。

响应：

```json
{
  "pendingApproval": 4,
  "escalated": 1
}
```

两个字段互斥：档口负责人只返回待审批，经理与总经理只返回争议，与退款队列当前可见的状态一致，不把经理看不到的待审批数量计入卡片。

## 三、工单服务新增计数接口

`GET /support/management/tickets/summary`

- 沿用类级 `@PreAuthorize(SupportRole.MANAGEMENT_ACCESS)`，不单独放行新角色。
- 复用 `SupportScopeService` 与现有 `actor(jwt, auth)` 解析，保证与工单列表看到的数据范围一致。
- 状态分类以现有工单状态机为准，返回：

```json
{
  "pending": 6,
  "processing": 2,
  "closed": 1
}
```

- 系统管理员只统计软件工单；餐厅经理只统计授权餐厅的用餐工单；总经理持有全平台范围时统计两类工单。范围查询失败返回 503，不返回全零。

## 四、前端接入方式

1. 工作台并发请求：销售报表 + 角色允许的待办计数，使用 `Promise.allSettled`，单个失败不影响其他卡片。
2. 角色矩阵继续放在 `src/admin/permissions.ts`，新增 `WORKBENCH_METRIC_ALLOWED_ROLES`，页面只消费配置，不在模板里写角色判断。
3. 指标卡复用现有 `.ops-stat-card`，增加加载骨架与失败态；数值使用 `tabular-nums`，变化不做滚动动画，避免干扰阅读。
4. 初始不轮询。工作台顶部“刷新”与页面进入各拉取一次；后续若需要实时待办，再评估轮询间隔与后台标签页暂停策略。
5. 指标卡点击落到对应页面，不携带档口参数；目标页面仍按各自范围选择档口，避免工作台成为越权入口。

## 五、实施顺序与验证

1. 后端：先加订单两个计数接口，再加工单计数接口；计数 SQL 用 `#{}` 绑定，范围条件走现有 Scope 组件。
2. 后端验证：核对现有索引；用不同角色手工调用接口，确认越权档口返回 403/404，计数与列表第一页过滤结果一致。
3. 前端：新增 `workbench.ts` 与指标卡，跑 `npm run type-check`、`npm test`、`npm run build`。
4. 联调：档口负责人、餐厅经理、总经理、系统管理员四个账号各看一次工作台，确认无权限的卡片不出现、失败态显示 `—`。
5. 本计划遵守仓库约定：**不运行 Maven**，后端只做源码与 SQL 静态检查；需要启动服务验证时单独征得确认。

## 六、验收标准

- 工作台不出现伪造 KPI；每个数字都能在对应列表页找到同口径结果。
- 四个角色只看到自己可处理的指标；系统管理员不请求销售报表。
- 单个计数接口失败时，其他卡片正常显示，失败卡片明确标注暂不可用。
- 指标卡点击后落到真实页面，不出现空链接或未实现页面。

## 七、开放问题

- **待回复评价**：现有评价接口没有“是否已官方回复”的聚合字段，逐条判断会产生 N+1。需要先确认官方回复的存储结构，再决定是否加计数；在此之前工作台不放该指标。
- **工单状态命名**：以 `support-service` 现有状态枚举为准，实施时从枚举生成响应字段，避免计划里的 `pendingCustomer` 与代码不一致。
- **缓存**：待办计数是高频低延迟查询，数据量小，第一版不加缓存；若工作台成为常驻页面，再评估 15–30 秒短缓存与失效策略。
