# 《吉娃娃大厨》3D 真实模型接入与站位/对位/热区修复任务单

> **面向**：外部贡献者（基于 Issue #8 的 26 KB 自写 WebGL 1 渲染器方案 `proto/pixel-3d` 推进首个正式修 Bug / 接入 PR）。  
> **配套资产**：仓库内正式角色 `assets/3d/chihuahua_chef.glb`（164,316 B，18 骨，5 动作）与本 PR 随附的正式厨房 `assets/3d/kitchen_scene.glb`（202,576 B，2,788 三角面，0 骨，10 命名节点，共用 256×256 NEAREST 图集）。

---

## 一、已拍板的 Issue #8 方向结论（请直接按此落地）

1. **采用自写 WebGL 1 渲染器替代 Three.js r146**：确认采纳轻量自写 WebGL 1 方案（`src/glb.js` + `src/pixel3d.js` + `src/kitchen3d.js`，合计约 26 KB），彻底规避 `OES_texture_float` 浮点纹理与 `Blob / createObjectURL` 兼容风险。
2. **保持 1:1 原生模型比例与暖调中式厨房观感**：**暂不启用**主角 `1.3×` / 铁锅 `2.1×` 放大或主光重调；先以真实 `chihuahua_chef.glb` 稳踩 `Step_Basin` + `kitchen_scene.glb` 原比例 33°/45° 正交视角为准。
3. **严禁改动 `src/core.js` 玩法规则**：本次所有站位、对位、热区与进离场动画均属于渲染/输入映射层，不得破坏现有 60 秒营业规则、存档格式及推荐流直玩红线（第 1 天首屏前 5 秒零弹窗）。

---

## 二、`kitchen_scene.glb` 实测节点世界坐标（glTF Y-up 米制）

> 本次修复请直接以 `.glb` 内解析出的节点世界矩阵为**唯一坐标真源**，不要再用旧版 2D 固定像素坐标硬编码覆盖。

| 节点名 | 节点平移 `[x, y, z]`（m） | 职责与描边建议 |
| :--- | :--- | :--- |
| `Floor_Tiles` | `[0, -0.20, 0]` | 地面与墙砖背景（`id = 0` 不描前景边） |
| `Step_Basin` | `[0, 0, -0.15]` | 倒扣不锈钢盆，吉娃娃 1:1 站立在其顶点 `y + top` 面向双灶（前景描边） |
| `Stove_Counter` | `[0, 0, 0.62]` | 双眼燃气灶台（`id = 0`） |
| `Wok_Left` | `[-0.40, 0.82, 0.62]` | 左铁锅，对应 `core.js` 灶位 `0`（前景描边 + 烹饪跳动） |
| `Wok_Right` | `[0.40, 0.82, 0.62]` | 右铁锅，对应 `core.js` 灶位 `1`（前景描边 + 烹饪跳动） |
| `Service_Counter` | `[0.46, 0, -1.17]` | 右后出餐木柜（`id = 0`） |
| `Dish_FriedRice` | `[-0.24, 0.88, -1.17]` | 猛火蛋炒饭 3D 菜盘（灶内与出餐展示复用） |
| `Dish_Gyoza` | `[0.46, 0.88, -1.17]` | 爆汁锅贴 3D 菜盘 |
| `Dish_FlameRamen` | `[1.16, 0.88, -1.17]` | 招牌火焰拉面 3D 菜盘 |
| `Pendant_Lamp` | `[-1.28, 2.025, 0.24]` | 暖光吊灯（前景描边） |

---

## 三、按优先级排序的 Bug 修复与接入清单

| 排序 | 模块定位 | 当前 Bug / 需求 | 具体修复要求（无歧义） | 影响力 | 工作量 |
| :---: | :--- | :--- | :--- | :---: | :---: |
| **1 (P0)** | `src/kitchen3d.js`、`src/game.js` | **食客悬浮在左后方格窗墙角**：旧原型把食客硬编码在 `y = 2.8` 米半空中凑 2D 气泡高度 | 将 3 位食客（`seat = 0 / 1 / 2`）改为**脚踏实地站在地面 `y = 0`**，沿前场/出餐侧空地合理排开并面向厨房（严禁穿模进 `Service_Counter`、`Stove_Counter` 或遮挡主角与双锅）；导出 `stage.seatAnchor(seat)` 从食客真实 3D 头顶投影，气泡尖角精准指到头顶并在 `750×1334` 逻辑屏内做防压盖夹紧（顶部 `y >= 252`、右缘避开 `110 px`、3 气泡同屏互不重叠）。 | 3 | 1 |
| **2 (P0)** | `src/kitchen3d.js`、`src/game.js` | **火候弧条、状态标签（空锅/完美！起锅）与品红选框偏离双铁锅，且两锅标签易重叠** | 暴露 `stage.wokAnchor(k)` 从 `Wok_Left`、`Wok_Right` 真实节点中心实时投影；3D 模式下 `station(k)` 改用 `wokAnchor(k)` 绘制火候条与状态胶囊，让左右两锅的火候条和状态标签紧贴对应锅体且**彼此不重叠、不遮挡锅内炒菜火焰、不压到底部提示栏（`y = 933`）**；地面白/品红选框紧贴对应灶眼。 | 3 | 1 |
| **3 (P0)** | `src/kitchen3d.js`、`src/game.js` | **旧锅热区会截走食客点击**：扩大或固定锅热区后，点击食客/点单牌可能误触发锅位操作 | 气泡热区、3D 食客本体投影热区与双锅（锅体/火候条/状态标签）投影热区**各自按真实投影独立计算并明确优先级**，确保多客在场且双锅齐开时，点客气泡/点客本体 100% 精准接单、点锅/点起锅标签 100% 精准起锅或清锅，互不串区。 | 3 | 1 |
| **4 (P1)** | `src/glb.js`、`src/pixel3d.js`、`src/platform.js` | **接入真实静态贴图厨房 `kitchen_scene.glb`**（替代过程式顶点色方块厨房） | 1) `src/glb.js`：当 `!doc.skins \|\| !doc.skins.length` 时走静态场景分支，按节点层级输出世界矩阵、`position / normal / uv / index` 及共用内嵌 PNG 字节；保留原蒙皮解析 100% 兼容。<br>2) `src/pixel3d.js`：新增静态贴图着色器 `#define TEX`（`NEAREST` + `CLAMP_TO_EDGE`，不走骨骼矩阵）。<br>3) `src/platform.js`：支持按路径读取任意 `.glb`（`chihuahua_chef.glb`、`kitchen_scene.glb`）；本地 `preview.html` 离线回退按路径映射，且主包打包统计必须排除 `*.preview.js`。 | 3 | 1 |
| **5 (P1)** | `scripts/check_minigame_3d.py` | **静态体检脚本对网页预览回退分支误报 FAIL**：扫描 `src/platform.js`、`src/audio.js` 及本地 `*.preview.js` 时报浏览器 API 失败 | 在 `walk()` 中跳过仅本地预览用的 `*.preview.js` 与 `proposals/` 目录；在 `inspect_js()` 中对受控平台适配层（`src/platform.js`、`src/audio.js` 的浏览器分支）给出合理放行或改为明确区分的 `WARN`，确保正式 3D 主包体检达到 **0 FAIL**。 | 2 | 1 |
| **6 (P2)** | `src/glb.js`、`src/kitchen3d.js` | **预留顾客行走（`Walk`）与跑动（`Run`）3D 骨骼动画接口**（配合即将产出的共享骨骼 `assets/3d/guests.glb`） | 1) `src/glb.js`：预留（或同步补齐）单 `.glb` 内“1 套共享骨骼动画（≤14 骨）+ 多食客命名网格（`Guest_Cat / Guest_Shiba / Guest_Panda / Guest_Tabby`）”解析能力。<br>2) `src/kitchen3d.js`：在视图层增加顾客进场移动插值（普通 `Walk` / 急单 `Run`）、朝向平滑转向，以及独立离场视觉池 `departing[]`（收到 `served` 后先原地 `Happy_Bounce` 再转身 `Walk`/`Run` 离场，收到 `left` 后气跑 `Run` 离场），**绝不延迟或修改 `src/core.js` 的即时结算与腾席逻辑**。在正式 `guests.glb` 入库前，可先保留现有占位食客并验证位移/离场轨迹。 | 2 | 2 |

---

## 四、禁止触碰红线与交付验收清单

### 不可触碰红线
- 保持单工程零构建（无 npm/打包器、不引入重型引擎），主包总体积严格 `≤ 4 MB`；
- 严禁修改 `src/core.js` 既有核心玩法与结算规则；
- 严禁在 `assets/3d/` 或文档中提交 `.blend` 源文件、本机绝对路径、密钥或未授权素材；
- 严守抖音推荐流直玩红线：第 1 天开局前 5 秒零弹窗，右上角胶囊区（`x > 560, y < 210`）、右缘 `110 px`、底缘 `120 px` 安全区不被核心按钮侵入。

### 提交修复 PR 时的必备验收项
1. **自动化体检**：运行 `python scripts/check_minigame_3d.py .`（以及单独对 `chihuahua_chef.glb` 和 `kitchen_scene.glb` 运行）全部 `0 FAIL`；
2. **原有单测不退化**：`node --test scripts/core.test.mjs scripts/view.test.mjs` 全部通过；
3. **无头浏览器真实点击回归**：
   - WebGL 1 正常渲染（确认未回退 2D），`0` 控制台错误、`0` WebGL 错误；
   - 构造 **同屏 ≥ 2 位食客 + 双锅同时烹饪/起锅/糊锅** 场景，实测点击食客本体、点单气泡、左右锅体与状态标签均 100% 命中对应操作，无串区、无标签重叠；
   - 在 PR 描述中附上最新实机截图以及实测的 **3 席位与双锅 3D/2D 投影坐标对照表**；
4. **明确标注未测试项**：浏览器/无头通过不能替代抖音开发者工具编译、离屏 WebGL `drawImage` 兼容性及 Android / iOS / 鸿蒙真机 ≥ 30 FPS 与切后台恢复验证，请在 PR 中如实列出待真机验证项。

---

## 五、关联文档
- UI 像素换肤与沙威玛风轻剧情完整规范见 PR #12（`docs/UI_REDESIGN_AND_STORY_SPEC.md`），建议先完成本任务单（对应 PR-A），再按 PR-B（中式像素 UI）→ PR-C（轻剧情与鬼脚七防逃单）分小 PR 推进。
