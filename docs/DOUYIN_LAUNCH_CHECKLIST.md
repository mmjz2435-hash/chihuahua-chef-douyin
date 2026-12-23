# 《吉娃娃大厨：爆火铁锅馆》｜抖音导入、注册与推荐流直玩检查单

V0.1 · 2026-12-23 查阅抖音公开文档 · 原生 `tt` + Canvas 2D，竖屏，零构建。配套 [玩法规格](SPEC.md) / [12 张素材清单](ASSET_MANIFEST.md) / [只读体检脚本](../scripts/check_minigame.py)。

**当前：主体尚未注册，`touristappid` 只是本地占位。先查工程、试手感，不必为预览先办企业或买广告。** 本清单不是上线许可。未登录后台，未创建应用、绑定、扫码、上传、提审、发布、投放或开通任何能力。以下后续步骤只作说明，涉及传包、提交、签约或开通时须先另获明确授权，包括可能传输代码的预览、远程调试和直玩测试。

**能做到的是刷到时就看见第一关，不能承诺滑到即自动接管触摸。** 获客版由平台预加载并覆盖“立即去玩”等交互控件，玩家点击后才真正进入游戏。游戏不再显示“开始”页，下一次有效点单直接下锅。不得把平台点击当成订单，也不能把普通视频、网页、短视频挂载当作直玩已接通。

## 1. 现在可做：本地只读体检

在 Windows PowerShell 运行（Python 3.8+，无需安装第三方包）：

```powershell
Set-Location -LiteralPath '.'
python -B .\scripts\check_minigame.py
$LASTEXITCODE
```

**正式图齐后再跑严格检查**，热替换任何素材后都应重跑：

```powershell
python -B .\scripts\check_minigame.py --strict-assets
$LASTEXITCODE
```

- `RESULT: PASS` 无异常；`WARN` 有待复核项，两者退出码均为 `0`。`FAIL` 退出码 `1`，按文件名和行号修复后重跑。计数是报告行数，不是坏图数。正式图以“12/12 在位、异常/尺寸不符/单图超标全为 0、总量达标”为准。只有占位 AppID 时仍会 WARN。
- 两个 JSON 必须是合法对象；`game.js` 是 JavaScript，检查存在、非空与禁用调用，不当 JSON 解析。扫描它和 `src/` 下的 `game.js`、`config.js`、`particles.js`、`assets.js`，查 `document.`、`window.localStorage`、`new AudioContext`、`fetch(`。平台和音频适配器有浏览器分支，不在此扫描范围。静态匹配不是完整语法检查，动态调用、复杂模板和正则字面量须复核。
- 主包取原始文件字节之和，排除根目录 `.git`、`preview.html`、`README.md`、`docs/`、`scripts/` 和 `game.json` 声明的 `subPackages` 根。**不修改 IDE 打包规则**，另查实际包内文件及体积。按 1 KB = 1024 B、1 MB = 1024 KB，低于 90% 为 PASS，90% 至 4 MB（含）为 WARN，超过 4,194,304 B 为 FAIL。[官方包体规则](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/introduction)：普通未分包总包 ≤20 MB；分包后主包 ≤4 MB、默认整体 ≤20 MB。本作即使未分包也把 4 MB 作为首局预算，不是所有小游戏或直玩的统一上限。
- 图片按清单文件名和大小写对账，从 PNG 的 IHDR 读取宽高并校验头部，不解码像素。背景 `750×1334 / 350 KB`；主角四态各 `512×512 / 180 KB`；空锅 `320×240 / 90 KB`；三菜三客各 `256×256 / 90 KB`。12 张合计 ≤1.7 MB。缺图、尺寸或预算偏差默认 WARN，严格模式 FAIL；坏文件头始终 FAIL。缺图时**应验证**绘图回退，不视为美术通过。另看实际解码、透明边、压缩损伤和图层遮挡。

## 2. 尚未注册，怎么选主体

先分清四件事：注册账号、主体认证、取得本作小游戏 AppID、获得获客直玩资格。前一项通过不代表后一项通过。注册可用符合条件的手机号、邮箱或抖音号；创建正式小游戏前须认证主体。**主体类型、统一社会信用代码在认证通过后不支持直接修改**，先确认作品权利人、运营方与收款安排。

| 路径 | 需准备 | 不能据此推断 |
|---|---|---|
| 个人 | 本人有效身份证正反面、姓名、证件信息、本人实名手机号及同名银行账户核验，依页面办理。官方入驻 FAQ 明确个人可创建小游戏。 | 不等于免软著、可收款或一定有直玩权限。个人可选类目、广告结算、内购和直玩资格**需登录开放平台后台实核**。 |
| 企业 | 有效营业执照、统一社会信用代码、法人和联系人资料，按主体要求完成认证及对公验证。核对企业名称、经营状态、授权链和结算信息。 | 不等于自动获准内购或获客直玩。可用验证方式、实际类目、支付与流量主资格**需登录开放平台后台实核**。 |

个体工商户是持照主体，不按自然人直接套用。证件、银行卡只在官方认证页面处理，勿放入工程、日志或群聊。本作暂以本地金币升级、无现金交易为准；若由公司持有或长期运营，先确定软著和授权抬头再认证。没有证据表明为获得直玩就必须先成立公司。

依据：[注册与入驻](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/register) · [入驻资料与核验](https://developer.open-douyin.com/docs/resource/zh-CN/developer/join/join-into-developer-platform) · [个人开发者 FAQ](https://developer.open-douyin.com/docs/resource/zh-CN/developer/join/issues)。

### 游戏上线与直玩分开核对

| 核查项 | 对本作的判断和下一步 |
|---|---|
| 正式项目 | 获授权后在控制台选择「小游戏」，本作是普通原生小游戏，不是小程序、Unity 或网页。核对正式名称、模拟经营类目、图标、简介、适龄提示和开发者权限。只把本人获授权的正式 AppID 用于对应工程；本地预览不需要 AppSecret。 |
| 软件著作权（软著） | 正式上线按所有游戏准备真实可查的《计算机软件著作权登记证书》。名称或简称与申报名称一致，冒号等以规范为准；一份软著不能重复用于多款在线游戏。权利主体不同时先备符合要求的完整授权链。另留好吉娃娃形象、图像、音乐使用权证据。软著不等于版号。 |
| 不向用户收费 / 纯广告 IAA | 首版仅靠游戏内赚到的金币升级，不是现金内购。不接广告时也不等于已开通 IAA。公开流程提供无版号小游戏的作品备案路径，**不等于所有纯广告游戏依法免版号**。本作能否走该路径、所在地及类目附加条件、广告服务和结算门槛**需登录开放平台后台实核**；有疑问先向平台或主管部门核清。 |
| 内购 IAP / 混合变现 | 只要卖金币、道具、礼包等，就按内购重新评估。按平台要求准备移动端游戏版号批文，核对名称、运营单位和授权，另核虚拟支付、商户资质、客服及防沉迷渠道绑定。没有对应批文和批准不得启用；不能从支付页列有个人商户推断本作可开通。 |
| 备案与 ICP 核准 | 无版号且适用该路径的新游戏：基础信息与版本审核均通过后由平台申报小游戏作品备案，备案通过再办理 ICP 核准。有有效版号批文者按指引无需重复办理该作品备案，仍需 ICP 核准。取得 ICP 核准号后方可上架提供服务。**ICP 申请提交后不可撤回**。备案进度和省份材料**需登录开放平台后台实核**。 |
| 审核与发布 | 另核隐私、未成年人保护、自审、所有小游戏必接的侧边栏复访；有自定义用户输入时核敏感词，内购另接客服。审核通过与发布上线分开记录。短视频挂载、流量主和推荐流直玩也是三个独立状态，不能互相代替。 |
| 推荐流直玩·获客版 | 公开接入页未给出个人/企业一律可用或另设软著、版号豁免的依据。先核小游戏实名、正式项目、能力可见性及本作准入提示，**需登录开放平台后台实核**。直玩不是购买广告，也不保证曝光。申请直玩上线前，游戏版本和相关服务须已发布，测试报告须核对完成。 |

依据：[创建与信息完善](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/improve-information) · [资质规范](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/operation1/norms/credential-norms-for-mini-game) · [作品备案](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/game-filing-application-works) · [ICP 核准](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/icp/icp-filings) · [必接能力](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/essential-skills) · [发布及商业化](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/release) · [实名渠道绑定](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/realnameauthentication)。

## 3. 拿到工程后：导入、模拟器和两台真机

1. **本地网页**：`preview.html` 到位后双击，只验手感和图层。不能把浏览器画面当抖音编译、真机、直玩或资质证明。
2. **导入**：从[官网下载开发者工具](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/developer-instrument-update-and-download)。登录有权限的账号，选择「小游戏 → 导入」，选择含 `game.js`、`game.json`、`project.config.json` 的 **`chihuahua-chef-douyin` 根目录**，不是 `src/`，也不是 `preview.html`。如果 AppID 显示为 `touristappid`，不要当正式 ID 使用；在工具中选择官方测试号（若可用，仅预览调试，不能上传），或使用有开发权限的本作 AppID。没有可用选项时停止，不借用别人的 ID。
3. **编译和模拟器**：选「普通编译」，点击编译或刷新；工具栏打开「模拟器」「调试器」。在 Console 核对无启动异常、无黑白屏，资源错误须区分有无回退。分别切窄屏、长屏和有刘海机型。开局先等 6 秒，应保持 60 秒；点蛋炒饭按钮或首位客人气泡才开始。试双锅、完美出餐、糊锅清锅、3 差评结算、保留金币、升级灶具再战及重启读档。编译和试玩分别记结果。
4. **真机前置**：以下检查可能传输调试包，未经明确许可停在本地。获授权后先核对账号、项目和设备调试权。测试号也需绑定抖音号；协作者的测试设备须已在本作「开发设置 → 测试管理」授权。权限绑定码与本次调试码不是同一个，均不要在群里转发。
5. **Android**：用最新版抖音（普通远程调试文档最低 23.8.0），工具栏「真机调试」，若默认推送则切到「扫码调试」。用授权手机在抖音扫一扫并确认。手机打开本作且电脑出现真机调试窗口，才算连接；在 Console 查错误，另测低档机冷启动、双锅粒子高峰、连点偏移、切后台和连续重玩。
6. **iOS**：另生成调试码，用获授权 iPhone 的抖音扫码确认（普通模式文档最低 27.9.0），核对手机画面和调试窗口。检查刘海/灵动岛、底部手势、静音、前后台恢复和读档。若以后启用 iOS 高性能或高性能+，按[专项说明](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/game-debug/ios-debug-performance)另测：IDE ≥4.4.6、抖音 ≥36.1.0、基础库 ≥3.88.0.0、iOS ≥16.4；Windows 需 iTunes 识别设备、开启网页检查器、USB 连接并信任，仅连接一台 iOS 设备，再扫码。不要用普通模式成绩代替。
7. **另做真机预览**：获授权后用工具栏「预览」生成预览码，分别实测真实运行配置下的首帧、首次可操作时间、帧率、声音和恢复。记录机型、系统、抖音/基础库、网络、构建版本、复现步骤及证据。扫码失败先查权限、码有效性和版本，不要改用上传测试版绕过。

依据：[导入与模拟器](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/mini-app-developer-instrument) · [普通真机调试](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/game-debug/real-machine-adjust)。

## 4. 直玩获客版验收红线（待接入验证，不是已通过）

后台核查路径：**运营 → 能力中心 → 运营能力 → 推荐流直玩游戏能力 → 获客能力**，别选复访版。入口是否可用、申请资格及当前测试要求**需登录开放平台后台实核**。以下为将来验收标准，不是本次执行授权。

- [ ] **首帧就是真关卡**：新玩家直接看到第 1 天厨房、吉娃娃、双灶、蛋炒饭订单与轻提示光圈。卡面和接手后的订单一致；无 Logo 占屏、菜单、登录、二次开始、假按钮、强制诱点或加载断点。平台呈现的进入按钮不能擅自移除。
- [ ] **先预载，再接手，再计时**：用 `tt.getLaunchOptionsSync()` 识别 `scene` 后四位 `3041`，`query.feed_game_channel` 为 `2` 表示获客。首局真实可操作后才用 `tt.reportScene` 上报 `sceneId: 7001`，漏报会影响展示。预加载不注册创角、不计活跃、不扣耐心或时间。`tt.onFeedStatusChange` 的 `feedEnter` 才标记进入，`feedExit` 暂停并回推荐流；低版本检测接口，按指引以首次真实触摸兼容。进入后第一笔有效接单才启动 60 秒，静音等无关点击不启动。滑过未进入不能产生订单或奖励。代码已接好 `7001` 上报和进出推荐流的暂停，待正式 AppID 实测。
- [ ] **真实进入后的前 5 秒零弹窗**：从用户真实进入计时，不从后台预载计时。授权、隐私、教学、签到、礼包、广告、侧边栏指引、确认框都不能抢首屏。未获所需同意前不采集对应个人信息；确有需要时按规范延后至进入 5 秒后、采集前处理。不把合规提示直接删掉。
- [ ] **裁切和热区**：官方要求按平台画布信息区留出名称、文案和按钮遮挡范围。以下是本作设计值，不是平台通用像素：`750×1334` 等比适配；顶部留 110，HUD 在 `y=110–210` 且右上留 190；右缘 110、底部 120 不放必点目标；双锅与食材主操作在 `y=700–1200`。逐台对照设备安全区、胶囊和直玩预览，检查点击坐标与画面一致，首单和金色火候条不被裁掉。
- [ ] **预加载控体**：先就绪首单所需代码、厨房、主角、锅与订单，后续高清资源和非首局功能按需载入。无图、弱网时不得白屏或空点，资源迟到不得重置订单。正式图入库后重跑严格体检，复核 IDE 包体并测首帧与可操作时间，不能只凭包小承诺秒开。
- [ ] **独立验证**：获授权后按后台要求完成方案、测试设备和测试模式验证，核对预启动、首帧、场景就绪、进入及退出。确认游戏和服务已发布、测试报告通过，才具备申请直玩上线的前提。之后还有小流量验证及平台正点击率条件，不承诺一定刷到或全量。普通二维码进入不是直玩测试证据。

依据：[获客版接入指南](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/feed/customer-access-guide) · [直玩设计规范](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/feed/game-design-standard) · [常见问题](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/feed/faq)。

## 5. 验收记录（每项单记，未测不填通过）

| 检查项 | 本次状态 | 后续应留证据 |
|---|---|---|
| 开发者工具编译 | 未测 | IDE / 基础库、打包明细、错误位置 |
| 模拟器试玩 | 未测 | 机型、首局、结算、重开、存档 |
| Android 真机 | 未测 | 设备、权限、冷启动、帧率与触摸结果 |
| iOS 真机 | 未测 | 设备、模式、安全区、声音及内存表现 |
| 推荐流直玩获客 | 未验证 | 测试模式报告、真实进入前后录像、首单计时 |
| 主体 / 资质 / 短视频挂载 / 上线 | 主体未注册，其余未核 | 各自的后台状态，非公开敏感信息脱敏 |
