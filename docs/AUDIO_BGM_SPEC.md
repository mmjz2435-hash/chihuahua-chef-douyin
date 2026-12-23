# 《吉娃娃大厨：爆火铁锅馆》BGM 音频资产清单与接入规范

> **资产位置**：`assets/audio/`（均已按节拍精准裁剪、做无缝循环交叉淡化与响度统一，编码为 `44.1 kHz / 单声道 / 64 kbps MP3`，4 首合计仅 **563,792 B ≈ 550.6 KB**，严格守住抖音 4 MB 主包预算）。

---

## 一、音频资产与选段清单

| 文件路径 | 适用场景 | 播放模式 | 精确时长 | 体积 | 建议音量（相对音效） | 选段说明 |
| :--- | :--- | :--- | :---: | ---: | :---: | :--- |
| `assets/audio/bgm_cooking.mp3` | 日常营业 / 做饭主循环 | 无缝循环 (`loop=true`) | `32.00 s` | `256,461 B` | `0.45` | 120 BPM 精确 16 小节（轻快放克民乐进入完整主副歌，60 秒单局仅循环一次不洗脑烦躁） |
| `assets/audio/bgm_urgent.mp3` | 紧急冲刺（最后 12 秒 / 仅剩 1 颗红心 / 催单或逃单警报） | 无缝循环 (`loop=true`) | `12.00 s` | `96,592 B` | `0.48` | 160 BPM 精确 8 小节喜剧追逐高潮段，首帧即起势 |
| `assets/audio/bgm_victory.mp3` | 营业达标过关（`s.stars > 0`） | 单次播放 (`loop=false`) | `6.20 s` | `50,199 B` | `0.55` | 庆典高潮 + 利落收尾鼓点，播完自然衔接 `bgm_shop.mp3` |
| `assets/audio/bgm_shop.mp3` | 打烊结算页 & 升级灶具页 | 无缝循环 (`loop=true`) | `20.00 s` | `160,540 B` | `0.42` | ~96 BPM 精确 8 小节暖调中式爵士小店风，轻松数钱升级 |

---

## 二、切换状态机与交互规则（零改 `src/core.js`）

1. **首次解锁合规**：严禁页面打开瞬间自动强播；必须在玩家**首次有效触控点击**触发 `audio.unlock()` 后才启动 BGM（遵守浏览器自动播放策略与抖音推荐流直玩首屏规范）。
2. **切曲规则（在 `src/game.js` 状态驱动 `audio.bgm(track)`）**：
   - `ui.page === 'day'` 且营业未进入紧急态 → 播放 **`bgm_cooking`**（循环）；
   - `ui.page === 'day'` 且 `s.phase === 'playing'` 且满足任一紧急条件：**`s.left <= 12`** 或 **`s.bad >= cfg.maxBad - 1`**（后续 PR-C 也可叠加鬼脚七逃单窗口）→ 无缝切换至 **`bgm_urgent`**（循环）；
   - 触发 `closed`（进入结算页 `ui.page === 'result'`）：
     - 若 **`s.stars > 0`（过关）**：立刻停掉营业曲，单次播放 **`bgm_victory`**；待 `bgm_victory` 自然播完（或玩家提前点击进入升级页 `shop`）后平滑切入 **`bgm_shop`**（循环）；
     - 若 **`s.stars === 0`（未达标/3 差评）**：停掉营业曲，直接进入 **`bgm_shop`**（循环，避免挫败感，后续可配 2 秒喜剧失败短音效）；
   - 点击「下一天 / 一键重开」回到 `ui.page === 'day'` → 切回 **`bgm_cooking`**。
3. **音量避让与静音/切后台**：
   - BGM 音量锁定在 `0.42–0.55`，避免盖过锅铲滋啦、黄金火候叮响、糊锅警报与金币入账音效；
   - 点击右上角静音按钮（`audio.mute(true)`）或切后台 / 退回抖音推荐流（`audio.pause(true)`）必须立刻暂停当前 BGM；恢复前台且未静音时从对应状态继续播放；
   - 同一时间最多只有 **1 首 BGM** 处于播放态，切曲前务必停止旧曲并重置 `currentTime = 0`，防止叠音。

---

## 三、双端播放实现边界

- **抖音小游戏端（`native === true`）**：使用 `tt.createInnerAudioContext()` 实例化各 BGM 上下文（配置 `loop`、`volume`、`src = 'assets/audio/bgm_xxx.mp3'`），在 `bgm_victory` 的 `onEnded` 回调里若仍在 `result/shop` 页则切 `bgm_shop`；所有调用包裹 `try/catch`，音频失败绝不阻塞营业。
- **浏览器预览端（`native === false`）**：使用轻量 `new Audio('assets/audio/bgm_xxx.mp3')`（设置 `loop` 与 `volume`），同样在首次点击 `unlock()` 后播放，失败静默降级。
- **体检兼容**：请确保 `scripts/check_minigame_3d.py` 继续放行 `src/audio.js` 的受控网页兼容分支；全部 4 首 BGM 为标准静态 `.mp3` 资源，无外部 URL 依赖。
