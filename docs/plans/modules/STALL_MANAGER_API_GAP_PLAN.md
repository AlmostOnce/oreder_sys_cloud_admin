# 档口负责人页面接口齐全度核对

> 状态：核对完成，待排期（2026-12-07）
> 范围：管理端档口负责人（店主）全部 11 个页面 × 后端 auth / user / order / product / comment / statistics / notification
> 关联文档：`ADMIN_ROLE_STALL_MANAGER.md`、`RESTAURANT_MANAGER_MENU_BOUNDARY_PLAN.md`
> 核对方式：按页面列出所需操作，逐个比对 Controller 的 `@PreAuthorize`、Service 的数据范围校验与返回 VO；未做浏览器走查。

---

## 0. 结论

**11 个页面里，7 个可以直接落地，2 个必须先补后端字段，2 个受前端未接影响。**

| 分类 | 数量 | 页面 |
|---|---|---|
| 接口齐全，可直接实现 | 7 | 登录、工作台、评价管理、经营报表、通知中心、通知设置、菜单管理（不含库存） |
| 缺关键返回字段，页面不可用 | 2 | 订单工作台（无菜品明细）、取餐核销（无核销后明细） |
| 后端齐全，前端未接 | 1 | 退款审批（不传 `windowId`，打开即 400） |
| 可落地但缺展示字段 | 1 | 档口管理（列表无餐厅名） |

后端缺口共 4 个：**P0 两个（订单明细、核销明细）、P1 两个（餐厅名、库存/限量）**。
另有 3 处前端未接、4 项能力缺口（实时提醒、商家聊天、评价改删、菜品规格）。

**2026-12-07 进展**：P0-1、P0-2、P1-1 已补齐；退款页档口选择器、队列/核销明细渲染、
待办角标与首页待办卡均已接上；`updateWindow` 403 与报表档口筛选也已修复。
P1-2（库存）按本文结论本期不做；§5 四项能力缺口仍为独立需求。

---

## 1. 逐页核对

| 页面 | 关键接口 | 结论 |
|---|---|---|
| 登录 | `GET /auth/captcha`、`POST /auth/login`、`POST /auth/refresh`、`POST /auth/logout`、`GET /users/me/profile` | 齐全 |
| 工作台 | `GET /statistics/admin/sales-report`（今日 + 近 7 日） | 齐全；待办计数接口存在但未使用 |
| 订单工作台 | `GET /products/admin/windows`、`GET /orders/admin/queue`、`PATCH /orders/{orderId}/status`、`GET /orders/admin/queue/summary` | **缺菜品明细**，见 §2.1 |
| 取餐核销 | `POST /orders/pickup/verify` | **缺核销后明细**，见 §2.2 |
| 退款审批 | `GET /orders/refunds/manage`、`POST /orders/refunds/{refundId}/decision`、`GET /orders/refunds/manage/summary` | 后端齐全；前端不传 `windowId`，见 §4.1 |
| 档口管理 | `GET/PUT/DELETE /products/admin/windows`、`PUT /products/admin/windows/{id}/images` | 齐全；列表缺餐厅名，见 §3.1 |
| 菜单管理 | 分类与菜品 CRUD、`PUT /products/admin/products/{id}/image`、档口图接口 | 齐全；无库存/限量，见 §3.2 |
| 评价管理 | `GET /comments/window-reviews/windows/{id}`（评分、带图筛选）、`.../rating`、讨论列表、回复、隐藏 | 齐全 |
| 经营报表 | `GET /statistics/admin/sales-report`（含档口明细、趋势、同比） | 齐全 |
| 通知中心 | `GET /notifications`、`/unread-count`、`POST /{id}/read`、`POST /read-all` | 齐全 |
| 通知设置 | `GET/PUT /notifications/preferences` | 齐全 |

### 1.1 已存在但前端未使用的接口

| 接口 | 现状 |
|---|---|
| `GET /orders/admin/queue/summary` | 按状态返回已支付/制作中/待取货计数；侧栏与工作台均未展示 |
| `GET /orders/refunds/manage/summary` | 返回待审批与争议计数；未展示 |
| `GET/PUT /products/admin/products/{id}/specifications` | 菜品规格读写；管理端无入口 |
| `POST /notifications/socket-ticket` | 推送票据；管理端未接入长连接 |

> 2026-12-07 追加：`PUT /products/admin/windows/{id}/images`（完整替换图库，最多 5 张，第一张为封面）此前只有兼容的单图入口 `/image` 在用，现已由菜单管理页的图库编辑器消费；后端接口本身无需改动。

---

## 2. P0 缺口（不补则页面不可用）

### 2.1 已修复：订单队列不返回菜品明细

**现象**

`OrderServiceImpl#pageByWindow` 第 1468 行：

```java
List<OrderDetailVO> items = rows.stream().limit(limit).map(OrderDetailVO::from).toList();
```

`OrderDetailVO.from(orderDO)` 是不带明细的重载，内部把 `items` 置为 `null`。因此 `GET /orders/admin/queue` 每行只有订单号、金额、状态、备注、时间，**没有任何菜品行**。

前端 `AdminOrderSummary` 类型也没有声明明细字段，表格列只有「订单 / 金额 / 状态 / 学生备注 / 下单时间 / 履约」。

**影响**

店主看到「已支付 ¥23.00」无法知道要做什么，只能凭订单号去别处查；「开始制作」按钮实际不可用。这是档口负责人最核心的页面，属阻塞级。

**修法**

1. `OrderItemMapper` 增加按订单批量查询：

```java
@Select("""
        <script>
        SELECT * FROM order_items
        WHERE order_id IN
          <foreach collection="orderIds" item="id" open="(" separator="," close=")">#{id}</foreach>
        ORDER BY order_id ASC, item_id ASC
        </script>
        """)
List<OrderItemDO> selectByOrderIds(@Param("orderIds") List<Long> orderIds);
```

2. `pageByWindow` 在分页结果出来后，收集本页 `orderId`，**一次**查出明细并按 `orderId` 分组，再用 `OrderDetailVO.from(order, null, items)` 装配。一页最多 20 单，`IN` 列表可控，禁止逐单查询。

3. 前端 `AdminOrderSummary` 增加 `items: OrderItemSummary[]`（`productName`、`specificationText`、`quantity`），表格增加「菜品」列，展示形如「黄焖鸡 ×2、米饭 ×1」；超过三条折叠为「等 N 项」。

4. 明细取 `product_name_snapshot`、`specification_text_snapshot`、`quantity`，**不返回学生姓名与取餐码**，避免把顾客信息带到出餐屏。

**验收**

- 队列每行能看到菜品与份数，规格不为空时一并展示；
- 一页 20 单只产生 2 次查询（订单 + 明细），无 N+1；
- 已退款/部分退款订单的明细仍按原份数展示（退款数量不在队列里表达）。

### 2.2 已修复：核销成功不返回菜品明细

**现象**

`OrderStatusVO` 只有 `orderId` 与 `status`。核销页成功卡片现在显示「订单 123 已更新为已完成」，没有任何菜品信息。

`GET /orders/{orderId}` 虽然返回完整详情（含 `items`），但该接口按「当前登录用户是订单所有者」校验，商家调用会被当作订单不存在。

**影响**

交付环节无法核对「这一单该给什么」，只能看单号；错拿、漏拿无法在核销时发现。

**修法（二选一，推荐 A）**

| 方案 | 做法 | 优点 | 代价 |
|---|---|---|---|
| A | 新增 `PickupVerifyVO(orderId, orderNo, status, items)`，核销接口返回该 VO | 一次请求拿到全部信息，与状态变更原子 | 改返回类型，前端同步 |
| B | 新增 `GET /orders/admin/{orderId}`（带档口范围校验） | 通用，后续详情页可复用 | 核销页多一次请求 |

推荐 A：核销是一个原子动作，返回结果自带明细最直接；B 可作为后续「商家订单详情」需求单独做。

**验收**

- 核销成功后展示订单号、菜品与份数、总份数；
- 越权核销仍返回 404「取餐码无效或订单不可核销」，不泄露明细；
- 明细只含菜品快照，不含学生信息。

---

## 3. P1 缺口（影响可读性/能力，不阻塞上线）

### 3.1 档口列表没有餐厅名

**现象**

`WindowAdminVO` 只有 `restaurantId`，没有 `restaurantName`。前端 `WindowsView` 试图用餐厅候选列表补名称，但档口负责人没有餐厅接口权限，候选为空，于是「所属餐厅」列固定显示占位文案「所属餐厅」加餐厅 ID。

**修法**

`listWindows` 收集本页餐厅 ID，批量查 `restaurant` 表补 `restaurantName`；VO 增加该字段。前端改为直接展示，去掉回退逻辑。

**验收**：列表显示真实餐厅名；餐厅被停用或删除时显示空或「—」，不报错。

### 3.2 没有库存 / 每日限量维护

**现象**

`stock-service` 只有内部接口（查询、扣减、回补、推荐批量），没有任何管理端写入口；菜品只有「在售 / 下架」，没有「今天限量多少份」。

**影响**

售罄只能手动下架，卖完再上架；无法按天设量，也无法解释「为什么这道菜突然没了」。

**修法（需先定产品口径）**

- 若采用「每日限量」：需要 `stock` 表增加每日额度来源与重置规则，新增 `PUT /products/admin/products/{id}/stock`，内部转调 stock-service 设置额度；
- 若采用「总量库存」：需要入库与补货流程，成本更高；
- 若暂不做：明确「售罄用下架表达」，在角色文档中写清。

本期建议**先不做**，等产品确认口径；不在页面里放一个不可用的库存字段。

---

## 4. 前端未接（后端已就绪，不用改接口）

### 4.1 已修复：退款队列没有档口选择器

`api/orders.ts#listManagedRefunds` 只传游标，不传 `windowId`；`RefundQueueView` 打开即调 `listManagedRefunds(null)`。服务端对非平台范围账号要求 `windowId` 必填，返回 400「请选择权限范围内的店铺」。

结果：**档口负责人与餐厅经理打开退款页都加载不出来**，只有持全平台范围的总经理可用。

修法：页面增加档口下拉（复用 `GET /products/admin/windows`），切换时丢弃旧游标；`listManagedRefunds(windowId, cursor)` 透传。

已按此修法完成（`a72f225`）：店主与经理先读档口再查队列，默认选中第一个；总经理走顾客侧档口列表并支持「全部档口」；未选中档口时不发请求。新增 `refund-queue.test.ts` 固定传参契约。

### 4.2 已修复：待办计数没有展示

**原问题**：订单与退款两个 summary 接口都已实现且按角色口径返回计数，但侧栏只有「举报受理」角标（系统管理员），工作台没有「本档口待办」卡片。

**修复方式**（`a990c84`）：侧栏给订单与退款入口加角标（超过 99 显示 99+），首页加待办卡；订单推进、核销与退款审批成功后派发 `admin-todo-changed` 刷新计数。角标读取失败保留旧值，不打断导航。

### 4.3 已修复：队列与核销明细展示（后端已就绪）

依赖 §2.1 / §2.2。后端已返回：`OrderPageVO.items[].items`（队列，`94090ed`）与 `PickupVerifyVO.items`（核销，`ce2a92d`）。

**修复方式**（`3896e5b`）：`AdminOrderSummary.items` / `PickupVerifyResult` 补齐类型；订单表格加「菜品」列（菜名、规格、可履约份数），核销成功卡展示订单号、总份数与交付清单；历史订单缺明细显示占位而不是报错。

---

## 5. 能力缺口（非接口问题）

| 缺口 | 现状 | 影响 | 建议 |
|---|---|---|---|
| 新单实时提醒 | 通知服务没有面向商家的订单通知类型；工作台只能手点刷新 | 出餐高峰容易漏单 | 需新增通知类型与收件人解析（按档口范围找店主），再决定是否接长连接；本期可先用待办角标缓解 |
| 商家聊天无入口 | `ChatController` 已按会话归属放行商家侧，开关默认开启；管理端没有页面 | 学生从订单发起的会话店主看不到；通知设置里的「商家聊天」开关没有消费场景 | 补会话列表与聊天窗，或明确暂不开放并从设置中说明 |
| 评价可改可删但无按钮 | `PUT/DELETE /comments/window-reviews/{id}` 对店主放行 | 隐性权限，审计看不到；页面只有回复与隐藏 | 要么开放并标注为内容治理，要么后端收口只留回复与隐藏 |
| 菜品规格有接口无入口 | `GET/PUT /products/admin/products/{id}/specifications` | 规格只能由顾客端选择，店主无法维护 | 要么补表单，要么删除接口避免误用 |

---

## 6. 权限与数据范围核对

| 服务 | 关键注解 / 机制 | 结论 |
|---|---|---|
| order | 队列、状态推进、核销、退款均为 `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER', ...)` | 覆盖 |
| product | `ProductAdministrationController` / `ProductImageController` 类级含 `STALL_MANAGER` | 覆盖（方案 B 收口后店主写权限不变） |
| comment | 评价列表公开；回复、隐藏含 `STALL_MANAGER` | 覆盖 |
| statistics | `AdminSalesReportController` 含 `STALL_MANAGER` | 覆盖 |
| notification | 无角色注解，按 JWT 用户收敛数据 | 覆盖 |
| user | `GET /users/me/profile`；范围由内部接口提供给各服务 | 覆盖 |

数据范围：订单、商品、评论、统计四个服务都通过 `DataScopeService` 读取 user-service 的范围快照，档口负责人的 `WINDOW` 记录可直接生效；没有发现「注解放行但范围不认」的接口。

---

## 7. 实施顺序与提交拆分

| 顺序 | 内容 | 提交建议 | 状态 |
|---|---|---|---|
| 1 | 队列批量明细 + `OrderPageVO` 装配 | `订单队列：补菜品明细，按页批量查询` | 已完成 `94090ed` |
| 2 | 核销返回 `PickupVerifyVO` | `取餐核销：返回订单号与菜品明细` | 已完成 `ce2a92d` |
| 3 | 档口列表补 `restaurantName` | `档口管理：列表补餐厅名称` | 已完成 `ab172c0`（后端）+ `372e7c3`（前端） |
| 4 | 前端：明细列、退款档口选择器、待办角标 | `工作台与退款：接明细、档口选择器与待办计数` | 已全部完成：`3896e5b` 明细、`a72f225` 退款选择器、`a990c84` 待办 |
| 5 | 文档同步（角色文档 §6、接口文档） | `文档：同步档口负责人接口核对结果` | 已完成 |
| 6 | 库存、实时提醒、商家聊天、评价改删、规格 | 另立需求，不混在本次 | 未开始（P1-2 明确本期不做） |

另两项不在本文范围、但与档口负责人直接相关的修复已一并完成：

- `updateWindow` 无条件校验餐厅范围导致店主保存档口一律 403（`70f46b9`）；
- 经营报表补档口维度筛选（`97b602b`），原先多档口店主只能看合计。

---

## 8. 验收清单

| 检查项 | 期望结果 |
|---|---|
| 队列每行 | 显示菜品名、规格、份数；无学生姓名与取餐码 |
| 队列查询次数 | 一页 20 单为 2 次查询，日志中无逐单查询 |
| 空明细订单 | 历史脏数据无明细时显示「—」，不报错 |
| 核销成功 | 展示订单号、菜品、份数 |
| 核销越权 | 404「取餐码无效或订单不可核销」，不返回明细 |
| 档口列表 | 显示真实餐厅名，停用餐厅不报错 |
| 退款页 | 出现档口选择器，切换后队列与游标重置，能正常加载 `PENDING` |
| 工作台待办 | 四项计数与服务端 summary 一致；处置后刷新 |
| 侧栏角标 | 订单与退款待办数正确，超过 99 显示 99+ |
| 报表档口筛选 | 店主与经理可切换档口，总经理可看全部；数字随服务端返回更新 |
| 权限 | 店主全部可用；经理按方案 B 只读 + 下架（方案 B 待实施）；总经理、系统管理员仍 403 |

---

## 9. 明确不做（本期）

| 不做 | 原因 |
|---|---|
| 库存/每日限量 | 产品口径未定，先不放入口，避免"有字段不可用" |
| 新单实时推送 | 需要新增通知类型与收件人解析，工作量大；先用待办计数缓解 |
| 商家聊天页面 | 独立模块，涉及会话列表、未读、撤回，另立需求 |
| 评价改删入口 | 与总经理侧同一处待决策，需先定"开放还是收口" |
| 菜品规格表单 | 当前无页面使用，先保留接口 |
| 订单详情页 | 核销用方案 A 已够；独立详情页等有明确需求再做 |
