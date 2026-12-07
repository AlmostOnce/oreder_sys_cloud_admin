# 餐厅经理菜单权限收口方案（只读 + 紧急下架）

> 状态：方案已定，待实施（2026-12-07 决策，方案 B）
> 涉及仓库：`order_system_cloud`（product-service）、`oreder_sys_cloud_admin`
> 关联文档：`ADMIN_ROLE_STALL_MANAGER.md` §1.3 / §4.5、`ADMIN_ROLE_GENERAL_MANAGER.md` §5、
> `ADMIN_ROLE_PAGE_PLAN.md` 第四章矩阵、`order_system_cloud/docs/services/file/FILE_MEDIA_INTEGRATION.md`

---

## 0. 结论

**餐厅经理对下属档口的菜单从"可读可写"收口为"可读 + 单品下架"，新建、编辑、改价、改分类、换菜品图、停用分类全部只留给档口负责人（店主）。**

| 能力 | 改前 | 改后 |
|---|---|---|
| 查看分类、菜品、售价、售卖状态 | 经理可 | 经理可（不变） |
| 下架单个菜品 | 经理可 | 经理可（保留，作为安全阀） |
| 新建 / 编辑分类 | 经理可 | 仅店主 |
| 停用分类 | 经理可 | 仅店主 |
| 新建 / 编辑菜品（含价格、分类、排序） | 经理可 | 仅店主 |
| 更换菜品图片 | 经理可 | 仅店主 |
| 档口资料、启停、营业状态、门头图片 | 经理可 | 经理可（不变，属档口属性） |

不改数据库、不加新接口、不动订单/退款/评价/工单。下架复用现有 `DELETE /products/admin/products/{productId}`（软下架，不是物理删除）。

---

## 1. 为什么改

### 1.1 现状是"能进页面就能改价"

`ProductAdministrationController` 与 `ProductImageController` 都是**类级** `@PreAuthorize("hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')")`，没有动作级区分。结果是经理只要进了菜单页，就同时拥有：

- 新建分类、改分类名、停用分类；
- 新建菜品、改名称/简介/分类/**价格**/排序；
- 换菜品图片。

这不是实现偏差——`ADMIN_ROLE_PAGE_PLAN.md` 当初就把菜单管理标成经理 `◐`。现在要改的是设计。

### 1.2 三个理由

| 问题 | 说明 |
|---|---|
| 定价责任 | 谁定价谁承担毛利。经理能改价，档口承包/抽成的账算不清，出问题追不到人 |
| 经营自主 | 卖什么、卖多少钱、什么时候上新，是店主的经营决定；经理介入会让"店主"失去实质 |
| 责任边界 | 经理对门店秩序与食安负责，但这不等于要替店主配菜单 |

### 1.3 为什么不是"完全收回"

遇到违规菜品、食材问题，经理需要立刻止损。若一点写权限都没有，唯一手段会退化成"停用整个档口"——代价过大，而且会连带影响该档口所有正常菜品。

保留"单品下架"是刻意留的安全阀：影响面最小、可逆（店主可重新上架）、有审计。

### 1.4 为什么不是"维持现状"

维持现状等于承认经理可以定价，与"店主负责经营"的角色定位冲突；也会让后续按档口结算、考核的设计失去清晰的责任主体。

---

## 2. 目标边界

图例：**●** 可操作；**○** 只读；**↓** 仅可下架；**—** 不开放。

| 动作 | 店主（STALL_MANAGER） | 餐厅经理（RESTAURANT_MANAGER） |
|---|---|---|
| 进入菜单页（`/windows/:id/catalog`） | ● | ○ |
| 查看分类 / 菜品 / 售价 / 售卖状态 | ● | ○ |
| 下架单个菜品 | ● | ↓ |
| 恢复在售（上架） | ● | — |
| 新建 / 编辑分类 | ● | — |
| 停用分类 | ● | — |
| 新建 / 编辑菜品（名称、简介、分类、价格、排序） | ● | — |
| 更换菜品图片 | ● | — |
| 更换档口门头图片 | ● | ●（属档口属性） |
| 编辑档口资料 / 启停 / 营业状态 | ●（依赖 §6.1 修复） | ● |
| 新建 / 停用档口 | — / ● | ● / ● |
| 订单队列、取餐核销、退款争议、评价、用餐工单 | 见档口负责人文档 | ● |

### 2.1 经理在菜单页看到什么

| 区域 | 经理可见 | 经理可点 |
|---|---|---|
| 档口图片 | 是 | 上传、保存（档口属性） |
| 概览卡（分类数、在售、已下架） | 是 | — |
| 分类表 | 是 | 无操作按钮 |
| 菜品表 | 是（含已下架） | 在售菜品显示「下架」，已下架菜品无操作 |
| 顶部「新建分类 / 新建菜品」 | 否 | — |

页面不加"你只能查看"之类的说明文字，遵循前端文案克制约定：按钮不出现即表达权限。

---

## 3. 现状实现盘点

### 3.1 后端

| 文件 | 位置 | 现状 |
|---|---|---|
| `product-service/.../controller/ProductAdministrationController.java` | 第 37 行 | 类级 `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')`，14 个方法共用 |
| `product-service/.../controller/ProductImageController.java` | 第 24 行 | 类级同上，3 个方法共用 |
| `product-service/.../controller/ProductSpecificationController.java` | 第 26 行 | 类级同上，`GET`/`PUT` 两个方法 |
| `ProductAdministrationServiceImpl#disableProduct` | 第 575–588 行 | 软下架：`sale_status=0`，已幂等，已校验档口范围，已失效菜单缓存 |
| `ProductAdministrationController#disableProduct` | 第 318–322 行 | 已带 `@Audited(action = "PRODUCT_DISABLE")` |

结论：**下架能力已经存在且合规**，不需要新增接口；需要做的只是把"写"从经理手里拿走。

### 3.2 前端

| 文件 | 现状 |
|---|---|
| `src/admin/permissions.ts` | `CATALOG_ALLOWED_ROLES = WINDOW_ALLOWED_ROLES`，店主与经理共用，只用于路由 |
| `src/pages/windows/WindowCatalogView.vue` | 无角色分支：新建分类、新建菜品、编辑、停用分类、下架、菜品图上传全部对两种角色显示 |
| `src/pages/windows/WindowsView.vue` | 行内「管理菜单」链接对所有可见档口显示 |
| `src/api/catalog.ts` | `takeProductOffSale` 走 `DELETE /products/admin/products/{id}`；`disableCategory` 走 `DELETE /categories/{id}` |

### 3.3 测试

`product-service/src/test/.../ProductAdministrationControllerTest.java` 直接断言**类级**注解值：

```java
assertEquals("hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')",
        ProductAdministrationController.class.getAnnotation(PreAuthorize.class).value());
```

拆分注解后该测试必然失败，必须同步改造为"逐方法断言"，否则会挡住构建。

---

## 4. 目标实现

### 4.1 后端：去掉类级注解，逐方法标注

`ProductAdministrationController` 删除类级 `@PreAuthorize`，按下表补到方法上：

| 方法 | 路由 | 目标注解 |
|---|---|---|
| `listWindows` | `GET /windows` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `createWindow` | `POST /windows` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `updateWindow` | `PUT /windows/{windowId}` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `disableWindow` | `DELETE /windows/{windowId}` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `listCategories` | `GET /windows/{windowId}/categories` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `createCategory` | `POST /windows/{windowId}/categories` | `hasRole('STALL_MANAGER')` |
| `updateCategory` | `PUT /categories/{categoryId}` | `hasRole('STALL_MANAGER')` |
| `disableCategory` | `DELETE /categories/{categoryId}` | `hasRole('STALL_MANAGER')` |
| `listProducts` | `GET /windows/{windowId}/products` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `getProduct` | `GET /products/{productId}` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `createProduct` | `POST /windows/{windowId}/products` | `hasRole('STALL_MANAGER')` |
| `updateProduct` | `PUT /products/{productId}` | `hasRole('STALL_MANAGER')` |
| `disableProduct` | `DELETE /products/{productId}` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')`（下架） |

`ProductImageController` 同样去类级注解：

| 方法 | 路由 | 目标注解 |
|---|---|---|
| `gallery` / `window` | `PUT /windows/{windowId}/images`、`PUT /windows/{windowId}/image` | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `product` | `PUT /products/{productId}/image` | `hasRole('STALL_MANAGER')` |

`ProductSpecificationController`（管理端暂无入口，接口层同步收口）：

| 方法 | 目标注解 |
|---|---|
| `GET`（规格列表） | `hasAnyRole('STALL_MANAGER','RESTAURANT_MANAGER')` |
| `PUT`（保存规格） | `hasRole('STALL_MANAGER')` |

### 4.2 服务层

**不改。** 所有写方法已有的 `checkWindowAccess` 继续作为第二道防线：即使注解被绕过，经理也无法写别人档口的菜单。`disableProduct` 的幂等、缓存失效、`PRODUCT_DISABLE` 审计全部复用。

需要注意的一处语义：`DELETE /products/{productId}` 的实际效果是**下架**（`sale_status=0`），不是物理删除。方法名与路径保持不动（改路径会破坏既有契约与前端），但在接口注释中写明"这是下架语义，餐厅经理也可调用"。

### 4.3 前端

**权限常量**（`src/admin/permissions.ts`）：

```ts
/** 菜单路由访问：店主与经理都可进入（经理为只读视图）。 */
export const CATALOG_ALLOWED_ROLES = WINDOW_ALLOWED_ROLES

/** 菜单写权限：新建/编辑/改价/改分类/换菜品图只给店主。 */
export const CATALOG_WRITE_ALLOWED_ROLES: readonly AdminRole[] = ['STALL_MANAGER']
```

**页面**（`WindowCatalogView.vue`）按 `roleCanAccess(roleCode, CATALOG_WRITE_ALLOWED_ROLES)` 计算 `canWriteCatalog`：

| 元素 | 经理时的行为 |
|---|---|
| 「新建分类」「新建菜品」按钮 | 不渲染 |
| 分类行「编辑」「停用」 | 不渲染，操作列留空 |
| 菜品行「编辑」 | 不渲染 |
| 菜品行「下架」 | 保留，仅在 `saleStatus === 1` 时显示 |
| 菜品图片上传 | 不渲染（表单本身也不会打开） |
| 档口图片区 | 保留 |
| 空状态 | 去掉"创建菜品后…"这类引导语，只保留"这个档口还没有菜品" |
| `openCategoryForm` / `openProductForm` | 入口加 `canWriteCatalog` 守卫，防止通过控制台或残留事件打开写表单 |

**档口页**（`WindowsView.vue`）：「管理菜单」链接保留，文案不变——经理进去仍有用（看卖什么、下架违规品）。

### 4.4 缓存与审计

- 下架继续触发 `searchOutbox.recordProduct` 与 `evictWindowMenuAfterCommit`，学生端菜单即时更新。
- 审计沿用 `PRODUCT_DISABLE`，不新增动作码。
- 经理调用被收口的写接口时，由 Spring Security 直接 403「无权访问」，不进 Service、不落审计——这与现有越权行为一致。

### 4.5 错误语义

| 场景 | HTTP | 提示 |
|---|---|---|
| 经理调新建/编辑分类、新建/编辑菜品、菜品图 | 403 | 无权访问 |
| 经理调停用分类 | 403 | 无权访问 |
| 经理下架越权档口的菜品 | 403 | 没有管理该档口数据的权限 |
| 经理重复下架同一菜品 | 200 | 幂等成功，不重复写库 |
| 经理尝试"上架" | 403 | 无权访问（上架只能走 `PUT /products/{id}`） |
| 店主全部动作 | 不变 | 不变 |

---

## 5. 兼容与影响

| 项 | 影响 |
|---|---|
| 已登录会话 | JWT 角色不变；注解在每次请求时判定，无需清缓存，发布即生效 |
| 现有经理账号 | 页面按钮消失；直接调接口 403。需要在发布说明中告知"菜单由店主维护" |
| 新建档口 | 经理仍可新建，但新档口的菜单只能由店主配置；这是预期行为，不是缺口 |
| 紧急场景 | 经理可下架单品，或停用整个档口；两条路径都保留 |
| 审计 | 经理的下架仍有 `PRODUCT_DISABLE`；被拒的写操作无审计（未进 Service） |
| 前端路由 | 经理仍可进入菜单页，不需要改路由守卫 |
| 旧版前端 | 若前端未同步，经理仍会看到按钮，点击后 403——可接受，但发布应前后端一起上 |

### 5.1 需要同步的文档

| 文档 | 改动 |
|---|---|
| `docs/plans/foundation/ADMIN_ROLE_PAGE_PLAN.md` | 矩阵"菜单管理"行：经理 `◐` → `○`（只读 + 下架） |
| `docs/roles/general-manager/ADMIN_ROLE_GENERAL_MANAGER.md` | §5.1 差异表"档口管理 / 菜单管理"行；§5.2 第 6 条 |
| `docs/roles/stall-manager/ADMIN_ROLE_STALL_MANAGER.md` | §1.3 对照表、§4.5 菜单管理、§1.1 职责表述 |
| `order_system_cloud/docs/services/file/FILE_MEDIA_INTEGRATION.md` | "窗口/菜品图片仅档口负责人和餐厅经理可修改" → 菜品图仅店主，档口图两者 |

### 5.2 需要改造的测试

| 测试 | 改动 |
|---|---|
| `ProductAdministrationControllerTest` | 删除类级断言，改为逐方法断言：`createProduct`/`updateProduct`/`createCategory`/`updateCategory`/`disableCategory` 仅 `STALL_MANAGER`；`listProducts`/`disableProduct`/`createWindow` 两者均可 |
| 新增（建议） | `ProductImageController` 的同类注解断言：菜品图仅店主，档口图两者 |
| 前端（可选） | `permissions` 的 `roleCanAccess` 对 `CATALOG_WRITE_ALLOWED_ROLES` 的判定用例 |

---

## 6. 验收清单

| 检查项 | 期望结果 |
|---|---|
| 经理进入 `/windows/{id}/catalog` | 正常加载，能看到分类、菜品、售价、售卖状态 |
| 经理页面按钮 | 无「新建分类」「新建菜品」「编辑」「停用分类」，在售菜品有「下架」 |
| 经理下架菜品 | 二次确认后成功；学生端菜单立即不再展示该菜品 |
| 经理重复下架 | 幂等成功，无重复审计 |
| 经理下架越权档口菜品 | 403「没有管理该档口数据的权限」 |
| 经理直接调 `POST /windows/{id}/products` | 403「无权访问」 |
| 经理直接调 `PUT /products/{id}` | 403 |
| 经理直接调 `POST/PUT/DELETE /categories/**` | 403 |
| 经理直接调 `PUT /products/{id}/image` | 403 |
| 经理更换档口门头图片 | 成功（档口属性保留） |
| 经理编辑档口资料 / 营业状态 | 成功（依赖 §6.1 的 403 修复，属另一项改动） |
| 经理停用档口 | 成功；学生端整档口不再展示 |
| 店主菜单页 | 全部按钮恢复，功能与改前一致 |
| 店主把已下架菜品恢复在售 | 成功 |
| 店主改价 / 新建菜品 / 换菜品图 | 成功 |
| 总经理、系统管理员访问菜单页 | 仍 403（不受本次改动影响） |
| 审计 | 下架有 `PRODUCT_DISABLE`；被拒的写操作无审计 |
| 缓存 | 下架后学生端菜单与搜索索引在缓存失效后一致 |

---

## 7. 实施顺序与提交拆分

1. **后端**：拆 `ProductAdministrationController` / `ProductImageController` / `ProductSpecificationController` 注解 → 改 `ProductAdministrationControllerTest` → 离线编译与单测。
   提交：`商品权限：餐厅经理菜单写权限收口为只读与下架`
2. **前端**：新增 `CATALOG_WRITE_ALLOWED_ROLES` → `WindowCatalogView` 只读态与守卫 → 空状态文案。
   提交：`菜单管理：餐厅经理只读视图与单品下架入口`
3. **文档**：同步 §5.1 四份文档。
   提交：`文档：同步餐厅经理菜单边界`
4. **联调**：分别用店主、经理、总经理账号走一遍 §6。

---

## 8. 明确不做

| 不做 | 原因 |
|---|---|
| 字段级权限（经理可改名不可改价） | 没有业务价值，反而让"谁负责"更模糊 |
| 经理改价走店主审批 | 引入审批流与状态机，成本远超收益；直接不给改价更简单 |
| 经理可停用分类 | 停用分类会连带影响整类可见性，属经营结构；单品下架已够止损 |
| 经理可恢复在售 | 上架是经营决定，必须由店主做 |
| 改 `DELETE` 的路径或语义 | 会破坏既有契约与前端；在注释中说明"下架"即可 |
| 动订单、退款、评价、工单、档口属性 | 本次只收口菜单写权限 |

---

## 9. 待确认

1. **分类停用**是否也要留给经理？当前方案是不给，理由见 §8；若实际运营中"整类违规"更常见，可再评估。
2. 经理下架菜品时是否需要填写原因（便于店主复核）？当前复用 `PRODUCT_DISABLE` 审计，无原因字段；若需要，得加请求体与表字段。
3. 是否需要在菜单页给经理一个"只读"标识？按前端文案克制约定，当前倾向不加，靠按钮缺失表达。
