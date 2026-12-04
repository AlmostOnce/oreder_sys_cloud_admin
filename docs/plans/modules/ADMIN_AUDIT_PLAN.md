# 管理操作审计（系统日志）实施方案

> 状态：主体已实施；2026-12-01 审计的消费与查询已从 `statistics-service` 拆分到独立 `audit-service`。
> 涉及仓库：`order_system_cloud`（后端）、`oreder_sys_cloud_admin`（管理端）。

---

## 0. 结论

> **2026-12-01 决策变更（推翻本轮「不新建服务」）**：审计的消费、落库与查询已拆为独立
> `audit-service`（端口 9115，全平台唯一持有 `audit_db`，消费组 `audit-v1`），
> 查询路径改为 `GET /api/audit/admin/logs`，前端 `src/api/audit.ts` 已同步。
> 拆分理由见 `order_system_cloud/docs/AUDIT_SERVICE_IMPL.md` §0：数据生命周期、访问主体
> 与演进节奏三条判据都不与统计读模型同域。本节及后续章节保留原始决策过程作为背景，
> 当前事实以该实施文档为准。

**不需要新建服务。** 缺的四样东西——审计表、事件消费者、只读查询接口、查看页面——全部可以挂在已有服务里：

| 能力 | 落点 | 理由 |
|---|---|---|
| 审计表 `management_audit_log` | **独立 `audit_db`** | 统计服务已是「跨域读模型 + MQ 消费 + admin 查询接口」的角色，落点复用它；但表必须独立成库，理由见 5.1.1 |
| 事件消费者 | `statistics-service` | 已有 `SalesStatisticsMessaging` 消费范式可直接照抄 |
| 查询接口 | `statistics-service` 新增 `AdminAuditLogController` | 与 `AdminSalesReportController` 同构 |
| 查看页面 | 管理端 `/audit` | 挂进现有 `permissions.ts` 导航矩阵 |

分三期走，**每一期都能独立上线**：

1. **一期**：统一埋点 + 独立审计日志文件。不建表、不新建服务，先把「动作有没有被记下来」解决。
2. **二期**：落表 + 只读查询接口。管理端还没有页面，但已经能用接口查。
3. **三期**：管理端「系统日志」页。

如果将来审计上升为合规硬要求，再把表和消费者整体迁到独立 `audit-service`——**生产者不用改**，因为跨服务契约是 HTTP 接口而不是表。

### 实施状态（2026-11-30）

已落地的是**基础设施**，不是全部埋点。清单如下：

| 项 | 状态 | 落点 |
|---|---|---|
| 建库、建账号、建表 | ✅ | `docs/database/migrations/audit_db/V1__create_management_audit_log.sql` |
| 事件模型与上报器 | ✅ | `common-web`：`AuditEvent`、`AuditProperties`、`AuditPublisher` |
| 记录器双写（日志 + 入库） | ✅ | `common-web`：`ManagementAuditLogger` 改造，原有调用点签名不变 |
| 请求串联标识 | ✅ | `common-web`：`RequestIdFilter`，读 `X-Request-Id`，缺失时生成 |
| AUDIT 通道分流 | ✅ | `common-web` 的 `audit-logback.xml`，各服务 4 行 include 引用 |
| 入库与幂等 | ✅ | 2026-12-01 起由 `audit-service` 承担（MyBatis-Plus），`statistics-service` 已移除该职责 |
| 接收接口 | ⛔ 已删除 | 原 `POST /internal/audit/events`，v2 改走 RocketMQ 消费 |
| 查询接口 | ✅ | `GET /api/audit/admin/logs`（原 `/statistics/admin/audit-logs`，拆分后改路径） |
| 管理端页面 | ✅ | `/audit`，导航归「账号与安全」，仅 `SYSTEM_ADMIN` |
| **全量埋点** | ⏳ **未做** | 目前仍只有原有的 6 处调用会被记录 |

埋点缺口是下一步的主要工作：全平台 143 个写接口、管理类约 40 个，当前只有改角色、启停账号、范围授予/撤销、订单状态推进、取餐核销这 5 类有记录。优先级按 §2 的顺序补：账号与范围 → 商品与档口 → 退款与券 → 评价与工单 → 自助安全操作。

### v2 重构方案（2026-11-30 复盘并已实施）

对已落地实现的复查结论：**管道选型错了，埋点缺口也没补**。五个问题按严重度排列：

1. **埋点没有扩大**。40 个管理类写接口依旧无审计，管道建好了但「水龙头」还是原来的 6 处——溯源问题本身没解决。
2. **审计可能拖慢业务请求**。`AuditPublisher.publish` 在业务线程执行；队列（1024）满后走 `appendFallback`，它是「读整个 pending.log（最多 5000 行）+ 全量重写」，一次 O(n) 磁盘操作直接挂在管理员的请求上。
3. **兜底文件是假 at-least-once**。超 5000 行丢最旧、静默丢失；实例磁盘损坏即全部丢失。接收端宕机期间，单线程逐条 HTTP × 3 次重试 × 2 秒超时，积压按小时计。
4. **AUDIT 日志通道被污染**。`AuditPublisher` 的传输告警（队列满、投递失败、兜底失败）也写 `getLogger("AUDIT")`，与审计事实混在同一个文件，翻审计时一半是运维噪声。
5. **requestId 断链 + 16 份 logback 拷贝**。网关是 WebFlux，用不了 servlet 版 `RequestIdFilter`，`X-Request-Id` 到第一个业务服务才生成、内部调用也不透传，跨服务对不上；16 份相同的 `logback-spring.xml` 改一处要动 16 个文件。

**根因**：v1 以「auth、file、payment、support 四个服务没有 RocketMQ 依赖」为由选了 HTTP 逐条上报，并手写了队列 / 重试 / 兜底文件 / 回放共约 380 行——等于手写了一个劣化版 MQ。走 MQ 同样只有一套实现（`StreamBridge.send` 一行），成本只是 4 个 pom 补 binder 依赖，理由不成立。

**重构三步**（管理端零改动，查询接口与页面不动）：

| 步骤 | 内容 | 删除 | 新增 |
|---|---|---|---|
| ① 埋点注解化 | `@Audited(action, targetType, targetIdSpEL)` 注解 + common-web 环绕切面；身份、结果、errorCode、requestId、IP/UA 的采集逻辑全部进切面，业务方法一行不写；约 40 个管理写接口加注解 | — | `Audited` + `AuditAspect`（约 200 行）；现有 6 处手写调用签名保持不变 |
| ② 传输换 MQ | 发送改为 `StreamBridge.send("auditEvents-out-0", event)`；statistics-service 照 `SalesStatisticsMessaging` 范式新增消费者，落库走现有 `AuditLogServiceImpl`（`event_id` 幂等已就绪）；缺 MQ 的服务补 binder 依赖；切换完成后删 HTTP 接收接口 | `AuditPublisher` 的队列 / 重试 / 兜底 / 回放（约 380 行）、`AuditIngestController` | 消费者（约 80 行）、各 pom 一行依赖 + binder 配置 |
| ③ 日志收敛 | common-web 放一份 `audit-logback.xml`，各服务 logback 缩成一行 `<include>`；传输告警改走独立 `AUDIT_TRANSPORT` logger | 16 份完整拷贝 | 1 份 include + 16 个 4 行文件 |

**可选二期**（主线跑通后再评估）：
- **outbox 表**：真要一条不丢，各业务库事务内插 outbox 行、relay 转发——平台已有此模式；审计量小，broker 持久化 + 消费重试对内部运营审计已够。
- **网关边缘生成 requestId**：WebFlux `GlobalFilter` 生成 `X-Request-Id` + 内部调用透传，改动面较大，放最后。

#### 实施结果

- **埋点**：`@Audited` 新增 `roles` 属性，只在指定角色操作时记录——评价修改一类接口学生本人也能调，
  不设限会把审计表刷满。已标注 5 个服务共 24 个写接口：

  | 服务 | 动作 |
  |---|---|
  | product | 窗口/分类/菜品增改停 9 个、餐厅增改停与门面图 4 个、窗口图与菜品图 3 个、规格替换 1 个、公告增改/发布/下线 4 个 |
  | order | 退款审批 1 个 |
  | coupon | 模板创建/发布/停领/停用 4 个 |
  | comment | 菜品评价改删、店铺评价改删、评论屏蔽 5 个（带角色限制） |
  | support | 工单受理/回复/内部备注/关闭 4 个 |

- **传输**：`AuditPublisher` 从 380 行降到约 130 行，队列、重试、兜底文件、回放全部删除；
  绑定配置放在 common-web 的 `audit-mq.yml`，各服务 `spring.config.import` 一行引入。
  不写 `output-bindings`，让 `StreamBridge` 在首次发送时惰性建绑定——不审计的服务不会连 Broker。
- **依赖**：实际缺 MQ 的是 5 个服务（`auth`、`cart`、`file`、`payment`、`support`），不是原估的 4 个；
  `cart-service` 虽然不做管理审计，但 `ManagementAuditLogger` 需要 `AuditPublisher`，所以一并补上。
- **日志**：15 个服务（网关不依赖 common-web，保留独立配置）的 `logback-spring.xml` 缩成 4 行 include。
- **降级**：投递失败不再重试三次，直接写 `AUDIT` 通道的 `audit-undelivered {JSON}`，事实不丢、业务不卡。
- **验证**：未执行 Maven。用 javac + 各模块 `startup-classpath.txt` 离线编译了 common-web、
  statistics、order、product、comment、coupon、support 七个模块，全部通过。
- **仍缺**：自助安全操作（改密码、换绑邮箱、注销账号、支付密码重置）尚未埋点，属下一批。

---

## 1. 先纠正一个前提：这不是「只针对管理端」

你问「这个应该是只针对管理端吧」，严格讲**不是**。需要拆成两件事：

- **记录动作**必须在服务端。管理端只是**查看者**。
- **前端埋点不可信**：审计的第一诉求是防内部人，而内部人完全可以绕过页面直接 `curl` 接口。前端日志只能作为体验分析，不能作为审计证据。

所以判据不是「请求从哪个端来」，而是**「这个动作是不是管理类写操作」**。同一个接口顾客也调得到时，也要记——只是 `actorRole` 会是 `CUSTOMER`。

范围上建议分两层：

- **管理操作**（第一优先）：账号、范围、商品、订单、退款、券、评价、工单、公告、文件的写操作。
- **安全敏感的自助操作**（第二优先）：改密码、换绑邮箱、注销账号、支付密码重置。这类动作出问题时要能回答「是谁、什么时候、从哪个 IP 做的」。

---

## 2. 现状盘点（实测，不是推测）

### 2.1 已经有的

`common-web` 里有一个 `ManagementAuditLogger`，写 `AUDIT` 日志通道，字段固定为 `actorUserId / roleCode / action / targetType / targetId / before / after / result`。

**但全平台只有 6 处调用，覆盖 4 类动作：**

| 位置 | 动作 | 覆盖 |
|---|---|---|
| `UserServiceImpl:499` | 角色调整 | ✅ |
| `UserServiceImpl:585` | 账号启用/禁用 | ✅ |
| `UserScopeAdministrationServiceImpl:203/260` | 范围授予 / 撤销 | ✅ |
| `OrderServiceImpl:755/772` | 订单状态推进 | ✅ |
| `OrderPickupServiceImpl:108/113` | 取餐核销（成功/失败） | ✅ |

另有 `coupon_db.coupon_admin_action_record` 一张**独立审计表**（模板创建/发布/停领/停用），但它没走统一 logger，字段也不一样。

### 2.2 缺的东西（按严重度）

| 缺口 | 实测证据 | 后果 |
|---|---|---|
| **审计日志没有独立落点** | 全仓库没有任何 `logback*.xml`；`AUDIT` logger 没有专属 appender，混在 root 控制台输出里 | 重启即丢，无法检索，与业务日志互相淹没 |
| **没有审计表** | `docs/database/migrations/` 下 11 个库均无 `*audit*` 表（`coupon_db` 那张是券专用） | 无法长期留存，无法按操作人/目标反查 |
| **没有请求串联标识** | 网关只有 `LoginRateLimitGlobalFilter`，没有 requestId/traceId 过滤器 | 「这一次点击到底改了哪几行」串不起来 |
| **登录无留痕** | `auth-service` 只记刷新锁异常，登录成功/失败/锁定均无审计 | 撞库、异地登录查不出来 |
| **管理写接口大面积无埋点** | 全平台 143 个写接口，管理类约 40 个，仅 5 个有审计 | 改菜单、改档口、批退款、隐藏评价、关工单、发公告、删文件全部无痕 |

### 2.3 缺埋点的模块清单

| 模块 | 未审计的写操作 |
|---|---|
| 商品 | 餐厅增改、档口增改/启停/营业状态、菜单增改删/上下架、规格、图片 |
| 订单 | 退款决定（`OrderRefundController:84` `/refunds/{id}/decision`）、争议申诉处理、退款撤回 |
| 评价 | 隐藏/恢复违规评价、官方回复、讨论管理 |
| 工单 | 关闭工单、公开回复、内部备注 |
| 公告 | 发布、编辑、下线 |
| 文件 | 删除文件（`FileController`，对系统管理员不校验归属） |
| 账号 | 登录成功/失败（`auth-service` 整体） |
| 券 | 有独立表，但未接入统一查询 |

### 2.4 已有的设计意图（之前写过但没实现）

- `docs/superpowers/specs/2026-10-13-role-authority-design.md` §8：Phase 1 结构化日志，**Phase 2 落 `authorization_audit_log` 表**，并写明「审计只提供写入与查询入口，不提供修改与删除入口」。
- `docs/COMMENT_REPLY_DESIGN.md:363`：「本期只写应用日志……不新建审计表」。

也就是说这不是新想法，是**欠账**。本方案就是把当初的 Phase 2 补上，并统一命名。

---

## 3. 设计原则

1. **只追加**：不提供 update / delete 接口；登录账号 `audit_writer` 只授 `INSERT` / `SELECT`，`UPDATE`、`DELETE`、DDL 一律不给（见 5.1.2）。
2. **审计失败不影响业务**：写入异步化，失败落本地兜底文件 + 告警，业务照常成功。
3. **操作者以服务端解析的 JWT 为准**，绝不采用请求体里的 `operatorId`。
4. **不落敏感明文**：密码、令牌、验证码、支付凭证一律不进 `before/after`；手机号、邮箱按掩码存。
5. **`before/after` 只存白名单字段**，不整包序列化 DTO——否则字段一改就是全表脏数据，还会夹带隐私。
6. **审计本身可查不可改**；「谁看了审计」属于二期之后的话题（见 §9）。

---

## 4. 一期：统一埋点 + 独立日志（不建表）

目标：**任何管理写操作都能在日志里查到一行结构化记录**，且这一行能定位到具体请求。

### 4.1 新增 `@Audit` 注解 + 切面

`common-web` 新增：

```
common-web/src/main/java/com/hbue/ordering/common/web/audit/
  Audit.java              // @Audit(action="WINDOW_UPDATE", targetType="WINDOW", targetId="#windowId")
  AuditAspect.java        // 环绕通知，采集 actor/role/args/result/耗时/异常
  AuditEvent.java         // 统一事件对象
  AuditFieldSanitizer.java// 脱敏与白名单
```

切面取操作者：优先 `@AuthenticationPrincipal Jwt`，退回 `SecurityContextHolder`。取不到操作者时 `actorRole=ANONYMOUS`，并标记 `actorResolved=false`（登录失败这类场景就是它）。

**兼容**：现有 6 处 `auditLogger.record(...)` 签名保留，内部转发到新事件对象，不改业务代码即可继续工作。新代码一律用注解。

### 4.2 日志落点

每个服务加一份 `logback-spring.xml`（模板一致），把 `AUDIT` 通道单独输出：

- 文件：`logs/audit/{serviceName}.audit.log`
- 格式：**JSON 一行一条**，便于后续直接喂给二期消费者或日志系统
- 滚动：按天 + 单文件上限 + 保留 180 天
- 同时保留一份到 stdout，避免容器部署时文件拿不到

> 之所以不用 `application.yml` 的 `logging.file.name`：它只能配一个文件，做不到「业务日志和审计日志分流」。

### 4.3 请求串联

`gateway-service` 新增 `RequestIdGlobalFilter`：

- 无 `X-Request-Id` 时生成 ULID，有则透传
- 写入 MDC，并在响应头回传
- 下游服务通过 `common-web` 的 MDC 过滤器继承，审计行里带 `requestId`

### 4.4 一期埋点范围（P0，12 个动作）

只做「出问题最难解释」的：

| 动作码 | 目标 | 位置 |
|---|---|---|
| `ACCOUNT_ROLE_ASSIGN` | USER | 已有 |
| `ACCOUNT_STATUS_TOGGLE` | USER | 已有 |
| `SCOPE_GRANT` / `SCOPE_REVOKE` | USER | 已有 |
| `ORDER_STATUS_ADVANCE` | ORDER | 已有 |
| `ORDER_PICKUP_VERIFY` | ORDER | 已有 |
| `REFUND_DECIDE` | REFUND | **新增**（金额相关，最敏感） |
| `REVIEW_HIDE` / `REVIEW_DELETE` | REVIEW | **新增**（内容合规） |
| `TICKET_CLOSE` | TICKET | **新增** |
| `ANNOUNCEMENT_PUBLISH` / `ANNOUNCEMENT_OFFLINE` | ANNOUNCEMENT | **新增** |
| `FILE_DELETE` | FILE | **新增**（无归属校验，风险最高） |
| `AUTH_LOGIN` / `AUTH_LOGIN_FAILED` | SESSION | **新增**（撞库排查） |

一期到此为止就能回答「谁在什么时候干了什么」，只是要靠 `grep`。

---

## 5. 二期：落表 + 只读查询接口

### 5.1 表结构草案

`docs/database/migrations/audit_db/V1__create_management_audit_log.sql`

```sql
CREATE TABLE IF NOT EXISTS management_audit_log
(
    audit_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '审计流水主键',
    event_id        CHAR(26)        NOT NULL COMMENT '事件唯一标识（ULID），幂等键',
    request_id      CHAR(26)        NULL     COMMENT '同一次请求的串联标识',
    occurred_at     DATETIME(3)     NOT NULL COMMENT '动作发生时间（服务端时钟）',
    service_name    VARCHAR(32)     NOT NULL COMMENT '产生事件的服务',
    actor_user_id   BIGINT UNSIGNED NULL     COMMENT '操作者用户 ID；匿名场景为空',
    actor_role      VARCHAR(32)     NOT NULL COMMENT '操作者角色编码，未解析为 ANONYMOUS',
    action          VARCHAR(48)     NOT NULL COMMENT '动作码，如 REFUND_DECIDE',
    target_type     VARCHAR(32)     NOT NULL COMMENT '目标类型，如 REFUND',
    target_id       VARCHAR(64)     NULL     COMMENT '目标标识',
    outcome         VARCHAR(16)     NOT NULL COMMENT 'SUCCESS / FAILURE',
    error_code      VARCHAR(64)     NULL     COMMENT '失败时的业务错误码',
    before_state    JSON            NULL     COMMENT '变更前关键字段（白名单）',
    after_state     JSON            NULL     COMMENT '变更后关键字段（白名单）',
    client_ip       VARCHAR(45)     NULL     COMMENT '来源 IP，兼容 IPv6',
    user_agent      VARCHAR(256)    NULL     COMMENT '客户端标识，截断存储',
    PRIMARY KEY (audit_id),
    UNIQUE KEY uk_audit_event (event_id),
    KEY idx_audit_occurred (occurred_at),
    KEY idx_audit_actor (actor_user_id, occurred_at),
    KEY idx_audit_target (target_type, target_id, occurred_at),
    KEY idx_audit_action (action, occurred_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
  COMMENT = '管理操作审计流水，只追加不修改';
```

设计取舍：

- **不用外键**：审计行必须在被审计对象删除后仍然存在（账号注销、档口删除）。
- **`target_id` 用 VARCHAR 而非 BIGINT**：有些目标是复合键（如 `windowId:productId`）。索引仍然可用。
- **`actor_role` 存快照**：角色事后会变，审计要保留「当时是什么角色」。
- **`event_id` 幂等**：上报至少一次投递，靠唯一键去重。

### 5.1.1 为什么单独建 `audit_db`

**先澄清一个常被误解的点**：一个 MySQL 实例完全可以有多个库，现有环境就是 `127.0.0.1:9095` 上并列跑了 13 个 schema。库的数量不是限制。

限制在 Spring 侧：一个 `DataSource` = 一个 JDBC url = 一个默认库（url 路径段）。但这也不妨碍跨库访问——能不能读写别的库，取决于账号有没有被 `GRANT`，而不是 url 写成什么。MySQL 甚至支持表级授权，`GRANT INSERT, SELECT ON statistics_db.management_audit_log TO 'audit_writer'@'%'` 是合法的。

所以「放同一个库」在技术上完全可行。真正让结论倒向独立库的是这一条：

> 审计的底线是**写审计的账号不能删审计**。若复用 `statistics_service` 账号（对 `statistics_db` 全权），它就能 `DELETE FROM management_audit_log`，业务服务可以擦掉自己的痕迹，审计形同虚设。

于是 `statistics-service` 无论如何都要持有**第二个受限账号**。既然第二个连接躲不掉，"省一个 DataSource" 这个理由就不成立了，剩下的比较项全是独立库占优：

| 维度 | 同库分表（低权账号） | 独立 `audit_db` |
|---|---|---|
| 追加不可删 | ✅ 靠表级授权 | ✅ 靠库级授权，更容易解释给合规方 |
| 备份与归档 | ❌ 与统计明细混在一个 dump，越来越大 | ✅ 可单独设留存期（审计 6 个月~3 年，统计明细只需短期） |
| 权限边界 | 需逐表 GRANT，新增审计表要重复授权 | 一库一账号，边界一眼可见 |
| 将来拆成 `audit-service` | 要迁表 | 只改配置 |

### 5.1.2 数据源与账号

```sql
CREATE DATABASE IF NOT EXISTS audit_db DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'audit_writer'@'%' IDENTIFIED BY '${AUDIT_DB_PASSWORD}';
-- 只给读和追加：没有 UPDATE / DELETE，也没有 DDL
GRANT INSERT, SELECT ON audit_db.* TO 'audit_writer'@'%';
```

要点：

- **账号叫 `audit_writer` 而不是 `audit_service`**，名字直接表明它只能写。密码走 `.env` 的 `AUDIT_DB_PASSWORD`，与现有 13 个库账号同一套注入方式，不进 Git。
- **`statistics_db` 的账号不要授 `audit_db` 任何权限**，反之亦然。两个库的授权互不相交，这是隔离真正生效的前提。
- `statistics-service` 增加第二数据源 `auditDataSource`（非 `@Primary`，原 `DataSource` 保持 `@Primary`）。审计表只有一张、无关联查询，**直接上 `JdbcTemplate`，不要再配一套 MyBatis `SqlSessionFactory` + 独立的 `@MapperScan` 包**——后者的配置量和踩坑面是前者的十倍以上。
- 数据保留：先不写自动清理。等积累到需要时，用只读运维账号按 `occurred_at` 分批归档到冷存储，**不给应用账号删除权**。

> 顺带回答「要不要新建服务」：不需要。库独立、账号独立、服务复用，这三件事不冲突。将来若审计上升为合规硬要求，把表和接收端整体搬进 `audit-service`——**生产者不用改**，因为跨服务契约是 HTTP 接口而不是表。

### 5.2 事件投递

**定稿：统一走 HTTP，不走 MQ。**

原因是全平台 14 个服务里有 4 个（`auth`、`file`、`payment`、`support`）没有 RocketMQ 依赖。走消息会逼出「MQ + HTTP 兜底」两套实现，两条路径的失败模式、重试语义和埋点接入方式都要各维护一份；而审计事件量小、允许秒级延迟，单条 HTTP 路径就能覆盖全部服务。

具体做法：`common-web` 的 `AuditPublisher` 调 `statistics-service` 的 `POST /internal/audit/events`，用已有的 `internal.scope.token` 校验，不新增密钥。采集地址默认 `http://127.0.0.1:9111/internal/audit/events`，可用 `AUDIT_COLLECTOR_URL` 覆盖。

代价与边界：

- 统计服务不可用时审计进兜底文件，业务不受影响（见 5.3）。生产环境应给该接口配监控。
- 同一服务的多条事件按发生顺序单线程投递，跨服务不保证全局顺序——审计查询按 `occurred_at` 排序，本来也不依赖投递顺序。
- 若将来单服务审计量级涨到每秒数百条，再换 MQ 只需替换 `AuditPublisher.deliver`，调用方不用动。

### 5.3 写入可靠性

```
业务方法 → ManagementAuditLogger.record(...)
             ├─ AUDIT 日志通道 → logback 分流到 logs/audit/<服务名>-audit.log
             └─ AuditPublisher.publish(...)
                  ├─ 本地有界队列（ArrayBlockingQueue，默认 1024）
                  ├─ 投递成功 → 结束
                  └─ 队列满 / 投递失败（重试 3 次）→ 落 logs/audit/pending.log（JSON 行）
                                              └─ 后台线程每 60 秒回放，成功即移除
```

明确取舍：**这是 at-least-once，不是 exactly-once**。极端情况下（进程被 kill 且 pending 文件也没写进去）会丢一条。对内部运营审计可以接受；要更强保证得走 outbox 表，成本明显更高，本期不做。

回放挂在投递线程上按间隔触发，不用 `@Scheduled`——全平台并非每个服务都开启了调度，注解在未开启的服务里会静默不生效，那样兜底文件就永远补不出去。

### 5.4 查询接口

`statistics-service` 新增 `AdminAuditLogController`：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/statistics/admin/audit-logs` | 分页列表，筛选：`from`/`to`、`actorUserId`、`action`、`targetType`、`targetId`、`outcome`、`keyword` |
| ~~GET~~ | ~~`/statistics/admin/audit-logs/{auditId}`~~ | 未实现：列表已返回 `beforeState` / `afterState` 原文，页面展开行即可查看，单独详情接口没有额外价值 |

门禁：`@PreAuthorize("hasRole('SYSTEM_ADMIN')")`。**暂不对总经理开放**——审计里含全平台账号变更与资金操作，给了等于给了越权探测地图。若以后要开，只开「与本账号范围相关」的子集，且单独评审。

分页默认 20、上限 200（服务端强制收敛，防止一次拉全表）。时间跨度**暂不设上限**：查询走 `idx_audit_occurred`，先看真实体量再决定是否需要限制；若单表超过 500 万行，改用按月分区而不是砍查询范围。

---

## 6. 三期：管理端「系统日志」页

### 6.1 权限与导航

`src/admin/permissions.ts` 新增：

```ts
export const AUDIT_ALLOWED_ROLES: readonly AdminRole[] = ['SYSTEM_ADMIN']

{ name: 'audit', label: '系统日志', description: '查看管理操作审计流水，只读、不可修改。', allowedRoles: AUDIT_ALLOWED_ROLES }
```

导航分组归到「账号与安全」——它回答的是「账号被谁动过」，和账号管理是同一件事的两面。

### 6.2 页面结构（`src/pages/audit/AuditLogView.vue`）

**原计划**：筛选条 + 列表 + 详情抽屉（逐字段 diff）+ CSV 导出。

**已实现**：

- **筛选条**：时间范围（`datetime-local`，留空不限）、结果、关键词。不做「动作类型下拉」——动作码分散在十几个服务里，写死列表会随新增动作过时，改用关键词模糊匹配更耐用。
- **列表**：发生时间 / 操作者（ID + 角色）/ 动作码 / 目标（类型 + ID）/ 结果 / 来源（IP + 请求标识），按发生时间倒序分页。
- **详情**：行内展开，展示事件标识、请求标识、用户 ID、客户端、错误码，以及变更前后快照的 JSON 原文。
- **空态与错误态**：复用 `TableState.vue`。
- **说明文字**：明确写出「审计表只追加，服务端没有修改与删除接口，数据库账号也没有对应权限」——避免有人来问「为什么没有删除按钮」。

**与计划的差异（有意为之）**：

- 不做逐字段 diff：`before/after` 是白名单快照，字段少且结构随动作变化，通用 diff 会显示大量无意义噪声，直接看原文更快。
- 不做 CSV 导出：导出需要额外审计（`AUDIT_EXPORT`）和一次性大查询，等真正有人提出再补，避免先做一套无人使用的权限面。
- 详情不单独开抽屉：展开行能保留上下文（前后几条记录仍可见），排查「同一个人的连续动作」时更好用。

---

## 7. 留存、脱敏与防篡改

| 项 | 做法 |
|---|---|
| 留存 | 在线保留 180 天；之后按月归档到 `management_audit_log_archive`（同库，只读） |
| 体量 | 按日均 300 条、单行 1KB 估算，180 天约 54MB，不需要分区；超过 500 万行再按月分区 |
| 脱敏 | 手机号 `138****5678`、邮箱 `a***@b.com`；密码/令牌/验证码字段直接剔除，不进 JSON |
| 防篡改 | 应用层无 update/delete 接口；建议审计表单独 DB 账号，只授 `INSERT`/`SELECT` |
| 故障 | 写入失败告警到 `AUDIT` 通道的 ERROR 级别；pending 文件回放失败超过 3 次进死信目录 |

---

## 8. 验收清单

- [ ] 非 `SYSTEM_ADMIN` 调 `/statistics/admin/audit-logs` 返回 403。
- [ ] 账号被停用后，其历史审计仍能查到（审计不依赖账号状态）。
- [ ] 一个管理动作只产生一条审计；重复投递不产生重复行（靠 `event_id` 唯一键）。
- [ ] 审计写入故障时，业务接口仍返回成功，且 `logs/audit/pending.log` 有记录。
- [ ] `before/after` 中不出现密码、令牌、验证码；手机号邮箱为掩码。
- [ ] 修改/删除审计行：无接口，直接调也 404/405。
- [ ] 越权尝试被拒也会留痕（`outcome=FAILURE`，`error_code=FORBIDDEN`）。
- [ ] 同一 `requestId` 可在业务日志与审计日志之间对上。
- [ ] 导出 CSV 自身产生一条 `AUDIT_EXPORT`。

---

## 9. 明确不做的事（本期）

- **不做实时告警**（如「5 分钟内改角色 3 次」）。需要时再基于审计表加规则任务。
- **不做「审计的审计」**（谁查看了审计）。先靠日志文件权限与 DB 访问审计兜底。
- **不改 `coupon_admin_action_record`**。它继续工作；二期的列表接口可做一个 UNION 视图把券动作并进来，但不是一期必须。
- **不追求 exactly-once**。见 §5.3 的取舍说明。
- **不对总经理开放审计查询**。理由见 §5.4。

---

## 10. 提交拆分建议

按仓库约定（一个提交一件事），出成果时建议这样拆：

**后端 `order_system_cloud`**

1. `功能：新增审计注解与切面，统一管理操作埋点`（common-web + 一期 12 个动作）
2. `功能：网关透传请求标识，审计与业务日志可串联`（gateway-service）
3. `功能：各服务审计日志分流到独立文件`（logback-spring.xml）
4. `功能：管理操作审计落表并新增只读查询接口`（statistics-service + 迁移脚本）

**管理端 `oreder_sys_cloud_admin`**

5. `功能：新增系统日志页（只读审计流水）`（permissions + 路由 + 页面）
6. `文档：补充审计方案与页面说明`

---

## 11. 决策结果与剩余待拍板事项

**已定：审计表放独立 `audit_db`，不新建服务。**
前面一度想放 `statistics_db` 以省一个数据源，但最小权限要求已经逼出第二个账号（`statistics_service` 不能有 `DELETE` 权），第二数据源躲不掉，独立库反而只赢不亏。推导过程见 5.1.1，建库与授权见 5.1.2。改动量比原估多 1 个 `CREATE DATABASE`、1 个账号、2 处配置（`application.yml` 的 `AUDIT_DB_*` 与数据源 Bean）；比"同库不同账号"方案只多一行建库语句。

剩下两件事需要你拍板：

1. **总经理要不要能看审计？**
   建议不给。如果运营上确实需要「餐厅经理能看自己档口被谁改过」，那是另一类「业务变更记录」，应该做成窄口径（只看 `targetType=WINDOW` 且限本范围），不要放开全表。
2. **登录留痕存不存 IP 和 UA？**
   存了能查撞库和异地登录，但属于个人信息。建议存，且在隐私政策里补一句。学生端 `legal.uts` 这次你要求不动，所以这条要等协议一起改。
