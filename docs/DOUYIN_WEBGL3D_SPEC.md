# 《吉娃娃大厨》｜抖音原生 WebGL 3D 接入边界

核查日期：2026-12-23。范围：普通小游戏、零构建、本地 GLB、真骨骼。**结论是有条件可行，不是三端实测通过。** 体检只读，本文不改业务代码、不联网加载模型，不构成上传、调试传包、提审或发布授权。

## 1. 平台允许什么

[渲染指南](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/render) 与 [Canvas.getContext](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/picture/canvas-get-context) 从基础库 **1.31.0** 列出 `webgl`，返回实现 WebGL 1.0 的上下文。该 API 的合法值表只列 `2d`、`webgl`。另有[WebGL 2.0 渲染支持说明](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/performance-optimization-both/unity/running/sc_webgl_2)，虽位于 Unity 目录，第二节明确**另列普通小游戏**。两处要一起看：不是所有机型都只有 WebGL 1，也不能把 `webgl2` 当成所有端都承诺的调用参数。

| 宿主 | 官方范围 | 本作验证和处置 |
|---|---|---|
| Android 抖音 | 普通模式 JS 为 V8；普通小游戏 WebGL 2 从基础库 **3.70.0.0** 开始支持。 | 默认 `webgl`，记录扩展和实际绘制结果。低端机重点测骨骼浮点纹理、首次着色器编译、连玩帧率和恢复。 |
| iOS 抖音 | 普通模式 JS 为 JavaScriptCore，WebGL 2 同为 **3.70.0.0** 起。专项表中高性能模式 WebGL 2 要 iOS 15+；高性能+未另列系统/基础库下限。 | 模式本身另有准入条件，不能理解成所有 iPhone 都能用。普通模式单独验收；若开启高性能，再测另一组，关注纹理解码峰值、切后台和贴图丢失。iOS 15 及以下 Promise 时序有差异，靠显式就绪条件，不靠延时猜测。 |
| 鸿蒙抖音 | [鸿蒙适配指南](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/open-ability/harmony/harmony-compatibility)（2026-12-16 更新）：OpenHarmony 5.0+、抖音 36.8.0+ 支持普通小游戏，示例列 cocos/laya/egret，普通小游戏调试 IDE 4.5.0+；`platform` 为 `openHarmony`。 | 未见该文档保证 Three.js、WebGL 2 或浮点顶点纹理。先探测 WebGL 1，再用真角色实绘。不能拿 Android 结果或 Unity WebGL 的版本门槛代替。 |

[运行环境](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/env) · [JS 支持情况](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/js-support) · [普通小游戏高性能模式](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/performance-optimization-both/performance-optimization/high-performance-mode)。后者开启条件是抖音 ≥31.6.0、基础库 ≥3.43.0、iOS ≥14.5，不等于 WebGL 2 条件。开发工具基于 Electron，桌面通过不是客户端通过。

## 2. 锁版本，先验蒙皮再验画面

选 **Three.js r146 + 同标签 `examples/js/loaders/GLTFLoader.js`**，与验模目录 `lib/` 的运行时修订号及加载器代码路径一致。仅随包带压缩核心、加载器和许可，不引入整套 examples、编辑器或 CDN。r163 起 [WebGLRenderer 不再支持 WebGL 1](https://github.com/mrdoob/three.js/blob/dev/src/renderers/WebGLRenderer.js)，不得跟随 latest。锁版用于复验，不是长期免维护承诺；升级须成对替换并重跑以下测试。

**能拿到 WebGL 1 不代表能画 `SkinnedMesh`。** 已核 [r146 能力判断](https://github.com/mrdoob/three.js/blob/r146/src/renderers/webgl/WebGLCapabilities.js)、[渲染器](https://github.com/mrdoob/three.js/blob/r146/src/renderers/WebGLRenderer.js)、[骨骼着色器](https://github.com/mrdoob/three.js/blob/r146/src/renderers/shaders/ShaderChunk/skinning_pars_vertex.glsl.js) 和 [Skeleton](https://github.com/mrdoob/three.js/blob/r146/src/objects/Skeleton.js)。该版本从浮点纹理取骨矩阵，**不会自动回退到 uniform 数组**。WebGL 1 要同时有 `MAX_VERTEX_TEXTURE_IMAGE_UNITS > 0` 与 `OES_texture_float`，还要实测纹理上传、着色器链接、关节变形。最近邻采样不要求浮点线性过滤，也不需要把浮点纹理作为渲染目标。

以下为独立启动探针，适用未被适配器提前创建画布的原生入口。只创建一次上屏画布；若已有画布，直接把它传给函数。实际工程把返回的同一 `canvas` 和 `gl` 传给 `new THREE.WebGLRenderer({canvas: canvas, context: gl})`，先完成下一节事件适配。

```js
function inspectGL1(canvas) {
  const gl = canvas.getContext('webgl');
  if (!gl) throw new Error('WebGL context unavailable');
  const slots = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS);
  const ext = !!gl.getExtension('OES_texture_float');
  const info = {
    version: gl.getParameter(gl.VERSION), vertexTextures: slots,
    floatTextures: ext, uniformVectors: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE), attributes: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
    r146Candidate: slots > 0 && ext
  };
  console.log('GL1 probe', JSON.stringify(info));
  return {canvas: canvas, gl: gl, info: info};
}
const probe = inspectGL1(tt.createCanvas());
```

- **通过条件**：`renderer.capabilities.floatVertexTextures` 为真，渲染后无程序或纹理错误，真实网格在两帧间产生预期形变。WebGL 2 另开测试启动配置，捕获请求异常或空值，核 `gl.VERSION` 与 `renderer.capabilities.isWebGL2`；r146 使用构造器判断，宿主包装对象可能无法识别。不要在已绑定 WebGL 1 的画布上切换类型，或靠伪造构造器声明支持。
- **uniform 边界**：只有另写矩阵数组着色器时才按 `floor((U-R)/4)` 估算，其中 `U=MAX_VERTEX_UNIFORM_VECTORS`，`R` 是同一顶点程序其他 uniform 的实际占用，每个 mat4 占 4 个向量。[WebGL 1 保守下限](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) 为 128。例：预留 32，最多 24 根；18 根占 72，32 根占 128，后者已不给相机等留空间。最终以链接及实绘为准。**32 根是项目资产上限，不是抖音保证。**
- **不满足时**：先在符合条件的独立启动配置验证 WebGL 2；否则由视图层评估专用 uniform 着色器或 CPU 按绑定矩阵、骨矩阵、权重更新位置与法线，保留 3D 骨骼和动作。均非本次已实现功能。无可用路径就明确标记不兼容，不用静止模型或 2D 冒充成功。

## 3. 无 DOM 的加载链

1. [开发指南](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/dev-guide/bytedance-mini-game) 明列 `.glb`、`.gltf` 后缀；真机没有浏览器 BOM/DOM。[模块化](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/modular) 使用 CommonJS。通过本地 `require` 使用同一个 THREE 实例，给传统加载器文件提供文件内 `THREE` 引用并导出 `THREE.GLTFLoader`，不可假设网页 `<script>` 全局、直接 `node_modules`、动态 `eval` 或 `new Function` 可用。仅加载项目可信资产。
2. [tt.createCanvas](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/picture/tt-create-canvas) 首个为上屏，后续为离屏。若使用[官方 tt-adapter](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/framework/runtime/adapter)，它已创建上屏画布，直接复用。官方只承诺 Three.js 最小适配，列出 Blob、FileReader、URL、fetch 不支持。原生适配需提供画布事件注册/移除、上下文恢复和 `navigator.userAgent`、UTF-8 解码能力；`renderer.setSize(w,h,false)` 不写 CSS。用 `tt.onTouchStart/Move/End/Cancel` 对应接口和全局 `requestAnimationFrame`，切后台暂停，恢复重置时间基准，不启动第二个循环。
3. [tt.getFileSystemManager](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/file/tt-get-file-system-manager) 与 [readFile](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/file/file-system-manager/file-system-manager-read-file) 从 1.15.0 支持。包目录只读，路径从包根开始，不加盘符、`file://` 或 `ttfile://user`。**省略 encoding** 得 `res.data: ArrayBuffer`，不要传 `'binary'` 或 `'utf8'`。用 `parse`，不用走浏览器网络的 `load`。
4. [r146 GLTFLoader](https://github.com/mrdoob/three.js/blob/r146/examples/js/loaders/GLTFLoader.js) 构造解析器时读 `navigator.userAgent`，默认内嵌图用 `self.URL`、`Blob` 和 `createObjectURL`；只替换文件读取仍会丢图。建议以 `loader.register` 插件实现 `loadTexture(index)`，经 `parser.json.textures[index].source` 取图片定义，`parser.getDependency('bufferView', image.bufferView)` 获取图片的精确字节段。用 [tt.createImage](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/drawing/picture/tt-create-image) 先监听 `load/error`，再将 PNG 的 ArrayBuffer 赋给 `src`。返回解析到 `THREE.Texture` 的 Promise，保留 glTF 包裹方式，`flipY=false`，双过滤 `THREE.NearestFilter`，`generateMipmaps=false`，`needsUpdate=true`，颜色贴图按 r146 sRGB 处理。不要读已弃用的 `image.data`。禁止错把整个 GLB 当 PNG。插件依赖此版本内部接口，升级重新核对。

以下是包内读取函数，参数 `loader` 必须已完成上述适配；不是已接好渲染的游戏入口。默认 10 秒是项目超时值。缺文件、坏包和能力不支持不重复读，超时后忽略迟到回调，重试前释放旧资源。

```js
function readChef(loader) {
  return new Promise(function (resolve, reject) {
    let done = false;
    const timer = setTimeout(function () { finish(new Error('chef load timeout')); }, 10000);
    function finish(error, gltf) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (error) reject(error); else resolve(gltf);
    }
    try {
      tt.getFileSystemManager().readFile({
        filePath: 'assets/3d/chihuahua_chef.glb',
        fail: function (e) { finish(new Error(e.errMsg || 'readFile failed')); },
        success: function (res) {
          if (done) return;
          try {
            const data = res.data;
            if (!(data instanceof ArrayBuffer) || data.byteLength < 20) throw new Error('not a GLB buffer');
            const h = new DataView(data);
            if (h.getUint32(0,true) !== 0x46546c67 || h.getUint32(4,true) !== 2 ||
                h.getUint32(8,true) !== data.byteLength) throw new Error('bad GLB header');
            loader.parse(data, 'assets/3d/', function (g) { finish(null, g); },
              function (e) { finish(e || new Error('parse failed')); });
          } catch (e) { finish(e); }
        }
      });
    } catch (e) { finish(e); }
  });
}
```

**就绪判定**：`gltf.scene` 中实际存在绑定 skeleton 的 `isSkinnedMesh`，颜色贴图已解码、动作在 `gltf.animations` 可按名取到、`AnimationMixer` 推进后第一帧实际绘制完成且热区可用。原加载器部分贴图失败会返回 null，不能只凭 `parse` 成功上报。目标动作：`Idle`、`Hop_Turn`、`Cook_Toss`、`Happy_Jump`、`Angry_Shake`。只用 `JOINTS_0/WEIGHTS_0`；该版不把第二组自动合入四权重。不要默认依赖 Draco、Meshopt、KTX2 或外链。

## 4. 首包与画面预算

[代码包](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/introduction) · [分包加载](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/guide/basic-function/subpackages/basic)。普通未分包上限 20 MB；分包默认整体 20 MB，主包 ≤4 MB。本作即使不分包也按 **4,194,304 B** 控制首包。以下均是分配额度，不是实测完整游戏体积。1 KiB = 1024 B。

| 首包内容 | KiB | 约束 |
|---|---:|---|
| r146 压缩核心、GLTFLoader、许可 | 768 | 本地三文件分别 606296、112019、1081 B，共 719396 B，未假定额外裁剪收益 |
| 适配层、文件/贴图桥接 | 160 | 不装完整浏览器模拟环境 |
| 角色 GLB | 250 | 256000 B，内嵌 128×128 PNG、18 关节、五动作 |
| 厨房场景 GLB 与图集 | 1024 | 首局必需物件，后续场景分包 |
| 音频 | 512 | 短音效和短循环，非首局音乐后置 |
| 游戏逻辑、UI、字体、配置 | 768 | 真实入口、业务和首局触控均计入 |
| 机动余量 | 614 | 不预花给验模副本或源工程 |
| 合计 | **4096** | 计划使用 3482 KiB，剩余 614 KiB |

验模用 `lib/chef-glb.js` 是额外副本，脚本保守计包；正式包不要与二进制 GLB 重复带入。外置 PNG 同理按使用情况处理。以 IDE 文件明细复核，脚本不改打包规则。包体不代表内存：128² RGBA8 解码后 64 KiB。建议用同一 WebGL 上下文的 180×320 非多采样渲染目标，双向 NEAREST、无 mipmap、ClampToEdge（WebGL 1 非二次幂），正交相机俯角 33°、偏角 45°。等比放大并反算触摸坐标，核对 1 px 描边和安全区。参见[美术规范](PIXEL_3D_STYLE_GUIDE.md)。

## 5. 只读检查与验收

在独立 3D 工程根目录运行（Python 3.12，无第三方依赖）：

```powershell
python -B .\scripts\check_minigame_3d.py
$LASTEXITCODE
python -B .\scripts\check_minigame_3d.py .\assets\3d\chihuahua_chef.glb
```

全目录检查包体、JS 和 GLB；单文件仅验模型。`PASS`、`WARN` 退出 0；`FAIL` 退出 1。警告不等于上线许可。按 [glTF 2.0 规范](https://github.com/KhronosGroup/glTF/blob/main/specification/2.0/Specification.adoc) 校验项目子集，不替代完整规范校验器、贴图解码或动画目检。

### 读数口径

- **主包**：从脚本上一级工程根目录起算，或把待检查目录/一个或多个 `.glb` 作为位置参数传入。按文件原始字节求和，任意层级排除 `.git`、`docs/`、`scripts/`、`renders/`、`proposals/`、`*.blend`、`*.preview.js`、`preview*.html`、`README.md`；`game.json` 的 `subPackages[].root` 所指目录或 JS 不计主包，但分包中的 JS、GLB 仍查。达到 90% 提醒，恰好 4 MiB 为 WARN，再多 1 B 即 FAIL。目录扫描不跟随内部符号链接或目录联接，发现时报告失败。
- **模型**：项目要求一个内置 buffer、JSON 在前且第二块为 BIN。核对版本、长度、4 字节对齐、块边界及填充。逐 mesh 的 primitive 累加，不按节点实例重复计面；有索引按索引数，无索引按 POSITION 数；三角列表除以 3，条带/扇形减 2，退化面不另剔除。按 skin 各自列数并对关节节点取并集。顶点影响数实读所有配对的 `JOINTS_n/WEIGHTS_n`，处理偏移、交错步长、稀疏覆盖和归一化整数；非零第二组即使总数 ≤4 也会阻断 r146。权重和容差为 0.001。无解码器的压缩网格报错，不输出伪造统计。
- **角色与场景**：有 skin 或匹配角色名的资产按角色预算检查，静态厨房不套用 250 KiB 与 900–1400 面目标。超出面数范围 WARN；超体积、超过 32 关节、超过 4 个非零影响、所引用纹理任一过滤未显式设 9728 均 FAIL。`chihuahua_chef.glb` 另提示 18 关节、五动作名和 128×128 PNG 的偏差。动画名为 `animations[].name` 片段名，不把节点通道数当动作数。PNG 只探测头部，未校验完整像素。
- **JS**：在 `.js/.mjs/.cjs` 中标记 DOM、浏览器存储、网络、音频、Blob、对象 URL 及动态执行风险，按每种命中的首行定位。忽略注释与普通字符串，保留模板插值。仅与本次核对的原版 `lib/three.min.js` 和 `lib/GLTFLoader.js` 路径及 SHA-256 同时相符时，浏览器依赖降为 WARN 待适配；`src/platform.js` 中仅在网页预览分支执行的受控页面、本地存储、图片与音频上下文调用放行（网络、Blob、对象 URL、动态执行等高风险项依然 FAIL）；业务脚本（含 `src/audio.js`、`src/glb.js`）自写代码命中则 FAIL。不判断分支是否执行，别名、正则字面量、动态属性可能漏报或误报。

### 本次复测记录（资产目录，非正式包）

- **角色 PASS，退出 0**：`assets/3d/chihuahua_chef.glb` 为 164,316 B，1,392 三角面、18 关节、1,084 个 POSITION 顶点、每顶点最多 2 个有效影响，内嵌 PNG 128×128，mag/min 均为 9728。五个约定片段均在，每段 54 个通道。此版 SHA-256：`f777106ca110921d4f51c69282b9058358e462cd92777d1066e54cb1a98d606b`。重新导出后重跑，不沿用本次数值。
- **目录按原生包检查 FAIL，退出 1**：6 文件合计 1,104,319 B（26.3%），体积通过。`lib/chef-glb.js:1` 的 `window.CHEF_BINARY` 属网页验模专用，不能直接当原生模块。其余 3 条提醒为两份固定库需适配及缺少 `game.js`。保留本地预览副本；正式工程只引入二进制模型与已适配的运行时，不打包网页副本。对正式工程根目录再运行脚本，不能以单文件 PASS 替代整包验收。
- **临时样例 47/47 符合预期**：9 个预期 PASS、3 个预期 WARN、35 个预期 FAIL。覆盖损坏头/块、跨界、稀疏与交错权重、第五个影响、权重异常、过滤缺失、面数与字节临界值、同目录坏文件隔离、分包和排除项、JS 注释/模板/浏览器调用、同名但内容不同的库。逐例核对退出码、输出及运行前后样例文件指纹和修改时间，已清理临时目录。测试用故意损坏的文件均不在成品内。

| 需单独记录 | 本次状态 | 后续验收 |
|---|---|---|
| 开发者工具编译 | 未测 | 核实入口、模块、GLB 保留和实际包体；无 DOM 启动异常 |
| 模拟器试玩 | 未测 | 首次启动、窄屏热区、前后台、音效、存档、结算和重开 |
| Android 真机 | 未测 | 低端机冷启动、五动作切换、双锅高峰连续 60 秒、三局重开，实机目标 ≥30 FPS |
| iOS 真机 | 未测 | 普通模式必测；如启用高性能则另测，核内存、恢复和声音 |
| 鸿蒙真机 | 未测 | 独立验证上下文、扩展、包内读取、PNG 解码、实绘和帧率 |

记录机型、系统、抖音/基础库、模式、GL 版本、能力探针、首帧与可交互耗时、平均 FPS 与卡顿、错误和复现步骤。[真机调试](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/dev-tools/game-debug/real-machine-adjust) 需要权限，涉及传包先另获授权。网页验模、编译、真机、直玩、挂载和发布分别判定。
