# 管理端页面代码审查报告

审查范围：`src/pages`、`src/components`、`src/api`、`src/layouts`、`src/router`、`src/admin`、`src/stores`。

审查方式：逐文件静态审查 + 现有 `npm run build`（含 vue-tsc）与 `npm run lint` 结果作为基线。当前环境没有启动网关和数据库，未做真实角色登录、403、并发点击的运行验证，下文结论均来自代码路径推演。

结论：`npm run build` 与 `npm run lint` 通过；发现 4 个必须修复的问题，集中在"部分失败拖垮整页""切换档口后图片可能绑错对象""重复 DOM id""同一文件无法重选"。

---

## 一、必须修复

### 1. 档口列表与餐厅候选被绑成一次请求，任一失败整页不可用

- 位置：`src/pages/windows/WindowsView.vue:377-397`
- 问题：`loadRecords` 使用 `Promise.all([listWindows(), roleCode === 'RESTAURANT_MANAGER' ? listRestaurants() : []])`。餐厅候选只是新建档口时的下拉数据，与档口列表相互独立，但任一请求失败都会抛错，`windows` 列表也不会写入。
- 触发场景：餐厅经理已成功取得档口列表，但餐厅候选接口超时或返回 503。页面显示"档口列表加载失败"，已有档口也无法查看和编辑，只能整页重试。
- 最小修复：两次请求分开处理。档口失败才算页面失败；餐厅失败只置一个局部标记，用于禁用"新建档口"并提示"暂时无法读取可选餐厅"。
- 影响：局部故障被放大成整页不可用，运营无法继续处理已授权档口。

### 2. 切换档口时未清空已选图片，可能把 A 档口的图绑到 B 档口

- 位置：`src/pages/windows/WindowCatalogView.vue:516-518`、`600-601`、`824-835`
- 问题：`windowImageFile` 由页面持有，路由参数变化只触发 `loadRecords()` 重新拉数据，没有重置该文件。档口图片上传用的是当前 `routeWindowId`，因此用户在档口 A 选好文件后，通过列表进入档口 B，再点"更新图片"，文件会被上传并绑定到 B。
- 触发场景：在 A 档口选中一张图但未提交，返回档口列表，进入 B 档口，点击档口图片更新。B 档口被换成 A 的图片。
- 最小修复：在 `watch(routeWindowId)` 或 `loadRecords` 开头同时清空 `windowImageFile`、`productImageFile`、`windowImageError`，并关闭已打开的分类/菜品对话框。
- 影响：图片绑定到错误档口，属于数据写错；清理需要重新上传正确图片。

### 3. 餐厅页重复渲染同一个 DOM id

- 位置：`src/pages/restaurants/RestaurantsView.vue:170-178`
- 问题：`FormField` 的 `description` 会渲染 `<p id="restaurant-imageUrl-hint">`，而插槽内又写了一个 `<p id="restaurant-imageUrl-hint">`，同一文档出现两个相同 id。
- 触发场景：打开餐厅编辑对话框即可复现。`label for` 与 `aria-describedby` 只能命中其中一个元素，读屏器播报内容取决于浏览器选择哪一个是第一个。
- 最小修复：删除插槽内 `<p>` 的 `id` 属性（它只是只读展示，不需要被引用）。
- 影响：无障碍关联错乱，且属于无效 HTML。

### 4. 上传组件无法重新选择同一个文件

- 位置：`src/components/ImageUpload.vue:92-115`
- 问题：`chooseFile` 成功后没有清空原生 `<input type="file">` 的 `value`。浏览器对同一路径文件不会再次触发 `change`。
- 触发场景：选中 `cat.jpg` 后发现选错尺寸，点击"重新选择图片"再次选同一张 `cat.jpg`，`change` 不触发，预览和待上传文件仍是旧的，用户以为已重新选择。
- 最小修复：在 `chooseFile` 处理完成后统一执行 `input.value = ''`（成功和失败分支都执行），`clearSelection` 中的重复赋值可以保留。
- 影响：用户无法用同一文件覆盖上一次选择，只能先清除再选，或改名文件。

---

## 二、应该修复

### 5. 工作台出现指向同一页面的重复入口

- 位置：`src/pages/home/HomeView.vue:26-47`
- 问题：`navigation` 对档口负责人和餐厅经理已经包含"档口管理"，`canOpenCatalog` 又为同一批角色追加一张"分类与菜品"卡，两者的 `to` 都是 `{ name: 'windows' }`。
- 触发场景：档口负责人登录后看到两张卡：一张"档口管理"、一张"分类与菜品"（文案写"先选择档口"），点进去是同一页面；右上角计数还把重复项算成两项。
- 最小修复：只有当 `navigation` 中没有 `windows` 时才追加这张卡；或直接删除该卡，在"档口管理"卡描述里说明可从档口进入菜单。
- 影响：入口重复、计数失真，用户无法判断两个入口的差别。

### 6. 登录页 aria-describedby 指向未渲染的提示元素

- 位置：`src/pages/auth/LoginView.vue:106-107`、`157-158`（描述引用）与 `129-135`、`175-181`（提示元素均带 `v-if`）
- 问题：`aria-describedby="password-hint"`、`aria-describedby="captcha-hint"` 恒定输出，但对应元素只在有错误时渲染。无错误时引用的是不存在的 id。
- 触发场景：打开登录页不输入任何内容，用读屏器聚焦密码框或验证码框。
- 最小修复：错误提示容器始终渲染（无错误时为空），或把 `aria-describedby` 改成按条件绑定。
- 影响：无效 ARIA 引用，部分读屏器会静默；不影响视觉。

### 7. 启动恢复失败被永久缓存为"已初始化"

- 位置：`src/stores/auth.ts:24-40`
- 问题：`initialize()` 在 `finally` 中无条件把 `initialized` 置为 `true`。`restore()` 对网络错误与"服务端明确拒绝"返回同样的 `false`。
- 触发场景：首次打开页面时网关尚未启动，恢复请求失败，进入登录页；随后网关启动，用户刷新前不会再尝试用已有会话恢复，只能重新登录。
- 最小修复：区分失败原因。网络错误（`status === 0`）或 5xx 时不置 `initialized`，允许下次导航重试；明确 401/角色不符才置为已初始化并清会话。
- 影响：一次瞬时故障导致可用会话被放弃，增加无谓的重新登录。

### 8. 关键认证与图片对账逻辑没有自动化测试

- 位置：`package.json`（无 `test` 脚本）、`src/auth/session.ts`、`src/api/files.ts:47-56`、`src/api/http.ts`
- 问题：以下高风险逻辑完全没有测试：
  - `AuthSession` 的 401 刷新单飞、绝对期限到期清会话、非管理角色登录被撤销；
  - 图片绑定结果不确定时的"回读对账"分支（`isAmbiguousBindFailure` + `reconcile*`）；
  - `imageUrlUsesFileKey` 的路径比较、`describeApiError` 的 403/404/409 覆盖。
- 触发场景：后续改动刷新逻辑或错误映射时，没有任何失败信号，只能靠人工点页面发现。
- 最小修复：引入 vitest，先写针对 `AuthSession`（注入假 `FetchLike` 与内存 `SessionStorage`）与 `imageUrlUsesFileKey`/`describeApiError` 的少量用例，不追求覆盖率。
- 影响：认证回归只能在联调时暴露，回归成本高。

### 9. 保存函数缺少显式忙碌守卫，只靠按钮禁用兜底

- 位置：`src/pages/restaurants/RestaurantsView.vue:429`、`src/pages/windows/WindowsView.vue:455`、`src/pages/announcements/AnnouncementsView.vue:349`、`src/pages/windows/WindowCatalogView.vue:619`、`719`
- 问题：这些函数都直接执行校验和请求，没有 `if (busy.value) return`。当前避免重复提交依赖 `BaseButton` 的 `disabled/loading`，而 Enter 隐式提交、脚本触发 `requestSubmit`、未来把按钮换成普通元素都会绕过这层保护。
- 触发场景：在菜品保存过程中（先保存资料、再上传图片）如果再次触发 `submit` 事件，会重复创建上传文件并二次绑定。
- 最小修复：每个保存函数第一行加忙碌判断，与 `LoginView.submitLogin` 的写法保持一致。
- 影响：重复写请求与多余文件，服务端通常能兜住，但会产生脏文件记录。

---

## 三、死代码与重复

### 10. `expireSession` 没有调用方

- 位置：`src/stores/auth.ts:62-67`、`80`
- 说明：会话失效的跳转实际由 `AdminLayout` 监听 `isAuthenticated` 完成，该 Store 方法无人调用。删除即可，不要保留"以后可能用"的出口。

### 11. `is-loading` 类没有样式

- 位置：`src/components/BaseButton.vue:4`
- 说明：模板输出 `is-loading`，全部样式中没有该选择器；加载态只靠 spinner 和 `disabled`。删除这个类绑定。

### 12. `ops-field--invalid` 类没有样式

- 位置：`src/components/FormField.vue:2`
- 说明：无效态样式并未定义，实际的红色提示来自 `.ops-field__error`。删除该动态类，或补上确实需要的视觉规则。

### 13. 按钮组件里写了页面布局选择器

- 位置：`src/components/BaseButton.vue:120-130`
- 说明：`.ops-page-heading > .ops-button`、`.ops-dialog__actions .ops-button` 是页面/对话框的布局规则，却放在按钮组件的 scoped 样式里。按钮组件因此反向依赖页面结构。应移到 `operations.css` 的对应布局区块。

### 14. 两个页面重复同一套 URL 筛选同步逻辑

- 位置：`src/pages/restaurants/RestaurantsView.vue:353-365`、`src/pages/windows/WindowsView.vue:400-412`
- 说明：`searchText` → `router.replace({ query })` 与路由回填的双向 watch 完全重复。可抽一个 `useSearchQuery()`（约 20 行）供两个页面复用；第三个页面出现时再抽也合理，目前属于可接受的重复。

### 15. 公告状态用浏览器本地时间推断

- 位置：`src/pages/announcements/AnnouncementsView.vue:429-438`
- 说明：`new Date(record.startAt)` 会把不带时区的后端时间按浏览器本地时区解析。运营人员浏览器时区与服务端不一致时，"待生效/已过期"标签会提前或延后。仅影响展示，服务端展示判定仍正确；如要修，应让后端直接返回计算好的展示状态。

---

## 四、未检查项

- `WindowCatalogView` 与 `AnnouncementsView` 的模板与样式未逐行核对，本轮结论来自脚本逻辑与接口调用路径。
- 未执行真实四角色登录、越权 URL、403 文案、并发点击的运行验证；需要网关与数据库。
- 未验证后端 DTO 与前端类型的实际字段差异（如金额精度、时间格式），需要联调时抽查真实响应。

## 五、处理建议

先修 1~4，都属于写错数据或让页面不可用的问题，且改动小。5~7 安排在阶段 1 开始前处理，避免新页面沿用同样的模式。8 建议在阶段 1 第一个页面落地前搭好最小测试基线。10~15 可以随手清理，不单独排期。
