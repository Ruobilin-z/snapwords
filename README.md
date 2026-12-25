# SnapWords · 拍照学英语

> See it. Snap it. Say it.

拍下身边的东西，AI 自动认出画面里的物体，把英文单词直接贴到照片上。不用先背单词表，看见什么，就记住什么。

一个**移动端优先、可安装为 PWA** 的 Web 应用：照片识别在浏览器本地完成，照片、单词、收藏和复习进度都保存在当前设备上，不需要注册，也不需要 API Key。

**固定在线地址：https://snapwords.pages.dev/**（Cloudflare Pages，HTTPS）；**GitHub 仓库：https://github.com/Ruobilin-z/snapwords**；临时分享方法见[让远端的人使用](#让远端的人使用)。

![午餐照片识别](docs/screenshots/19-lunch-detail.png)

## 识别方案（已升级）

最初版本使用 COCO-SSD，只有 80 类固定物体，面对中餐餐盘时会把不锈钢碗、餐盘格和筷子反复误认成 `bowl`。现在改为浏览器本地的 **OWLv2 开放词表识别**：

- 认识的食物和物品不再局限于 80 类：内置 185 组、305 条英文提示词，覆盖常见食物、餐具、家居、文具、电子产品和动物。
- 以用户反馈的午餐照片为例，现在能稳定识别出 **egg ×2、porridge、steamed bun、shredded potato、spoon、chopsticks、tray、yogurt** 共 8 个词、9 个标注；碗里的粥、两个鸡蛋、勺子、筷子、包子、土豆丝、酸奶和餐盘的圆点分别落在对应物体上。
- 默认构建把模型放在站点内；永久部署构建由本站以同源 gzip 分块托管，临时分享构建从公共镜像加载。模型约 190MB，**只在第一次识别时下载**并显示进度；部署构建实际网络传输约 114MB，下载后由浏览器缓存，后续识别不必再次下载。
- 识别结果会经过同义词归并、置信度与面积约束、去重和容器圆点避让，减少金属餐盘格被误认成 milk / juice / bowl、一个物体贴多个标签等情况。

## 功能一览

### 首页
- 顶部统计：`X 张照片 · Y 个词 · 今天该复习 Z 个`
- 黄色主按钮「拍照」（手机上调用后置摄像头）+ 深色「选照片」
- 「全部照片」双列卡片网格：标题、日期、词数
- 底部导航：首页 / 照片 / 收藏 / 复习；复习入口带红色到期数角标
- 空状态引导：拍下第一张照片即可开始使用

### 照片标注
- 上传后进入识别中界面：扫描线、取景框、识别步骤和模型下载进度
- 识别完成后，在照片上为每个物体画一个小圆点，用虚线连到白色圆角胶囊标签
- 标签第一行英文粗体、第二行灰色音标，右侧黄色喇叭可听发音
- 标签自动避让，不互相重叠，也不超出照片区域；标注很多时自动切换紧凑标签，并在整张照片范围内搜索位置
- 英文和音标完整显示，不用省略号截断；标签也不会盖住圆点
- 容器类物体（餐盘、盘子、桌面、椅子等）的圆点会避开内部物品，落在容器空白处
- 可切换「贴卡 / 只看圆点」：只看圆点时隐藏所有英文，点圆点揭晓对应答案；点照片空白处重新遮住
- 支持删除整张照片（二次确认）；也支持修改照片标题、手动添加单词

### 单词卡片
- 照片下方列出单词：英文粗体、音标 + 中文释义、发音按钮、星标收藏
- 展开大卡：大号单词、音标、中文、词性、复习提示、大号发音按钮、英文例句 + 中文翻译、例句发音
- 「认错了？改一下」：输入正确的词后，自动更新音标、中文释义和例句，保留星标、检测框和复习进度
- 「删掉这个词」：同步从照片、收藏和复习队列中移除
- 改错时优先查内置词库（274 个常见词）；词库没有的词会尝试联网查词典并翻译，离线时用规则兜底

### 复习（艾宾浩斯遗忘曲线）
- 新词**当天**进入复习队列；答对后下一次间隔依次为 **1 → 2 → 4 → 7 → 15 → 30 → 60 天**
- 到期词自动进入队列，首页和底部导航同步显示到期数
- 复习卡流程：看带标记的照片回忆 → 显示答案 → 认识 / 不认识
- 点「不认识」：本轮末尾再出现一次，下一次排到明天；即使第二次记住，也仍按 1 天后重新排期
- 「认识」：按曲线推远下一次复习时间
- 没到期词时（或清空今日队列后）可以「提前练一轮」；提前练习同样会更新排期
- 进行中的复习会话保存在本地，中途退出或刷新页面后可继续
- 完成页汇总：本轮词数、记住了几个、还要加强哪几个词

### 收藏
- 汇总所有星标词：单词、音标、释义、例句、发音、来源照片、复习提示
- 点来源照片可跳回对应照片，并自动展开该单词的大卡

### 桌面小组件
- 三种尺寸：小号（数字 + 统计）、中号（加最新照片）、大号（大照片 + 下次复习）
- 深绿底、黄色点缀；中间大字显示「今天该复习 X 个词」，底部显示总词数和照片数
- 独立页面 `widget.html?size=small|medium|large`，可从首页「小组件」进入预览并在新窗口打开
- 同源共享 IndexedDB，数据变化时通过 `BroadcastChannel` 实时刷新；窗口重新获得焦点时也会刷新
- 浏览器不允许网页直接写入系统级桌面小组件，因此这里用**独立小窗**呈现，可以缩小后放在桌面一侧；手机上建议安装 PWA 使用主应用

### 持久化与离线
- IndexedDB（`snapwords-db`）保存照片、压缩图、单词、收藏和复习进度
- `localStorage` 保存进行中的复习会话；`sessionStorage` 保存最近一次复习总结
- Service Worker 预缓存应用外壳、带哈希的 JS/CSS/字体（默认构建还预缓存 ONNX Runtime WASM）；OWLv2 模型由 Transformers.js 在首次使用时写入 `transformers-cache`。SW 发版只清理旧的 `snapwords-shell-*` 外壳缓存，**不会清除模型缓存**，更新版本后不必重新下载约 120MB 模型/WASM 分块
- 首次识别完成（模型和 WASM 写入 `transformers-cache`）后，之后断网刷新、拍新照片、上传本地照片都能离线识别
- 提供 Web App Manifest、应用图标、快捷入口，可「添加到主屏幕」/ 安装为应用

## 界面预览

| 午餐照片标注 | 识别中 |
| --- | --- |
| ![午餐照片标注](docs/screenshots/19-lunch-detail.png) | ![识别中](docs/screenshots/07-recognition.png) |

| 照片标注（书桌） | 单词大卡 |
| --- | --- |
| ![照片标注](docs/screenshots/03-photo-detail-viewport.png) | ![单词大卡](docs/screenshots/04-word-card.png) |

| 只看圆点 | 认错改词 |
| --- | --- |
| ![只看圆点](docs/screenshots/05-dot-mode.png) | ![改词](docs/screenshots/06-edit-word.png) |

| 复习提问 | 复习答案 |
| --- | --- |
| ![复习提问](docs/screenshots/15-review-question.png) | ![复习答案](docs/screenshots/16-review-answer.png) |

| 完成页 | 大号小组件 |
| --- | --- |
| ![复习完成](docs/screenshots/17-review-summary.png) | ![大号小组件](docs/screenshots/13-widget-large.png) |

更多截图在 [`docs/screenshots`](docs/screenshots)：

- 首页：[空状态](docs/screenshots/00-home-empty.png)、[顶部](docs/screenshots/01-home-top.png)、[照片网格](docs/screenshots/02-home-photos.png)
- 照片与收藏：[照片库](docs/screenshots/08-photo-library.png)、[收藏页](docs/screenshots/09-favorites.png)
- 小组件：[工作室](docs/screenshots/10-widget-studio.png)、[小号](docs/screenshots/11-widget-small.png)、[中号](docs/screenshots/12-widget-medium.png)、[大号](docs/screenshots/13-widget-large.png)
- 复习：[复习首页](docs/screenshots/14-review-landing.png)、[本轮重现](docs/screenshots/16b-review-repeat.png)、[已清空今日队列](docs/screenshots/18-review-caught-up.png)
- 识别：[识别中（模型下载进度）](docs/screenshots/07-recognition.png)、[午餐照片标注](docs/screenshots/19-lunch-detail.png)

## 快速开始

环境：Node.js 22.12+（本项目在 Node 22.12 / npm 10.9 下开发）。

```bash
# 模型权重（约 155MB）通过 Git LFS 管理，克隆前请先安装 Git LFS
git lfs install
git clone https://github.com/Ruobilin-z/snapwords.git
cd snapwords
npm install
npm run dev
```

打开终端提示的地址（默认 `http://localhost:5173`）。

> 如果克隆后 `public/models/owlv2/onnx/model_quantized.onnx` 只有一百多字节（LFS 指针文件），请在仓库目录执行 `git lfs pull`。直接下载 GitHub ZIP 包不会包含 LFS 模型文件，请使用 `git clone`。

生产构建与本地预览：

```bash
npm run build
npm run preview -- --port 4173
# 打开 http://localhost:4173
```

首次点「拍照 / 选照片」时会开始加载约 190MB 的识别模型，界面会显示下载进度，达到 100% 后会提示模型正在本地初始化；模型会保存在浏览器缓存中，下次不用再下载。
- 本地默认构建从自己的站点 `/models/` 取模型；
- 部署版（`dist-deploy`）从同源 `__owl-chunks` 取 gzip 分块（实际传输约 114MB），由页面拼装解压后缓存；
- 首次在手机上初始化 + 推理仍可能需要 1–3 分钟，具体看手机性能和网络；再次识别同一页面会复用已加载的模型。

手机访问：

1. 手机和电脑连同一个 Wi-Fi；
2. 运行 `npm run dev`（已监听 `0.0.0.0`），手机打开 `http://<电脑局域网 IP>:5173`；
3. 在手机上点「拍照」即可调用后置摄像头。
4. 若要安装为 PWA 并使用离线缓存，需要部署到 **HTTPS**（`localhost` 除外）。

> 部署到自己的服务器时，请把 `dist/` 放在域名根路径下；项目里的 manifest、Service Worker 和本地模型路径都按根路径 `/` 编写。`vite.config.ts` 已为 `dev` / `preview` 打开 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: credentialless`，让 WASM 可以多线程推理；`public/_headers` 也为 Cloudflare Pages / Netlify 等静态托管准备好了同样的响应头。如果部署服务器没有这两个响应头，识别仍可使用，但速度会慢一些。

### 安装到手机桌面（PWA）

线上地址：**https://snapwords.pages.dev/**。项目已经配置好 Web App Manifest、Service Worker 和图标，可以从浏览器直接安装成独立图标：

- **Android**：用 Chrome 或 Edge 打开地址 → 右上角三个点菜单 →「添加到主屏幕」或「安装应用」→ 确认安装。装好后桌面出现 SnapWords 图标，点开没有地址栏。部分国产浏览器把入口叫「添加到桌面」，但独立应用体验可能不如 Chrome / Edge。
- **iPhone**：用 Safari 打开地址 → 分享按钮（方框加向上箭头）→「添加到主屏幕」→ 添加。装好后从桌面图标启动即为独立窗口。
- 如果链接是在微信内打开的，先点右上角「…」→「在浏览器打开」，再按上面的步骤操作。
- 安装后首次识别仍需联网下载模型；之后发版更新时模型缓存会保留，不需要重新下载。如果之后单次联网打开加载失败，重新打开或刷新即可。
- 应用里的「桌面小组件」目前是独立的 Web 预览窗口，不是 iOS / Android 系统原生桌面小组件；把 `widget.html` 添加到主屏幕也只是快捷页面，不能像系统小组件那样常驻首页自动刷新。要做真正的系统小组件，需要另行封装 Android App Widget / iOS WidgetKit 原生应用。

## 让远端的人使用

### 方式一：临时公网链接（现在就能用）

```bash
npm run share
```

Windows 也可以直接双击项目根目录的 `share.bat`。脚本会：

1. 构建轻量的分享版 `dist-share`（约 1.3MB，模型和 WASM 运行时从公共镜像加载，不含 190MB 本地模型）；
2. 启动带 `COOP/COEP` 响应头的本地预览；
3. 创建 Tunnelmole 免费 HTTPS 隧道，并在窗口中打印 `https://....tunnelmole.net` 地址。

把打印的地址发给对方，手机或电脑浏览器直接打开即可；摄像头和安装 PWA 需要的 HTTPS 隧道已经提供。注意事项：

- 运行 `npm run share` 的电脑必须保持开机、联网且窗口不关闭；关闭窗口、休眠或断网后链接失效。
- Tunnelmole 免费隧道每次启动地址都会变化，且带宽有限，只适合临时分享给几个人试用。
- 每次更换地址都会被视为一个新的网站来源，访问者在旧地址里保存的照片和复习记录不会自动迁移到新地址；需要长期保存数据请使用固定域名正式部署。
- 首次识别会从 `hf-mirror.com` 下载约 190MB 模型，从 `registry.npmmirror.com` 加载约 27MB 的 ONNX Runtime WASM，不经过本机上传；网络正常时约 1 分钟可以完成首次识别，之后模型会缓存在对方浏览器。
- 每位访问者的照片、单词和复习进度都只保存在他自己的浏览器里，彼此不可见，也不会同步到你这边。
- 运行分享时该端口会静态暴露 `dist-share`，请不要同时把其他服务挂到同一端口。

### 方式二：长期固定地址（已部署）

本项目已部署到 Cloudflare Pages，固定地址：**https://snapwords.pages.dev/**（项目名 `snapwords`）。

固定地址需要你的静态托管账号。项目里已经准备好部署配置，不需要服务器。重新构建并发布：

```bash
npm run build:deploy
# 产物在 dist-deploy/，约 120MB
```

`dist-deploy/` 不依赖外部模型源：构建时会把 155.6MB 的 OWLv2 模型和 25.6MB 的 ONNX Runtime WASM 先 gzip 压缩（约 107MB + 6.4MB），再切成每个小于 20MB 的同源分块，连同几 MB 的分词器/配置文件一起静态托管。浏览器运行时由 `detector.ts` 中的自定义 `env.fetch` 按清单顺序取分块、解压并拼回完整文件，再交给 Transformers.js 和 ONNX Runtime；完整模型和 WASM 都会写入 `transformers-cache`，下次刷新直接读本地缓存。因此首次识别不再受 `huggingface.co` / `hf-mirror.com` 的跨域策略或跨网限速影响。`public/_headers` 会被复制到产物里，提供 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: credentialless`。项目根目录已提供 `netlify.toml`、`vercel.json`，都指向 `build:deploy` / `dist-deploy`。

| 平台 | 做法 |
| --- | --- |
| **Cloudflare Pages**（本项目使用） | 登录 Cloudflare → Workers & Pages → Create → Pages；连接 Git 仓库时填构建命令 `npm run build:deploy`、输出目录 `dist-deploy`、Node 版本 22。或者第一次创建项目：`npx --yes wrangler@4.160.0 login`、`npx --yes wrangler@4.160.0 pages project create snapwords --production-branch main`；以后每次发布：`npm run build:deploy`，再执行 `npx --yes wrangler@4.160.0 pages deploy dist-deploy --project-name snapwords --branch main`。 |
| **Netlify** | 登录 Netlify 后运行 `npx netlify-cli login && npx netlify-cli deploy --prod`；`netlify.toml` 已指定 `build:deploy` 与 `dist-deploy`。也可以在 Netlify 后台连接 Git 仓库，自动读取 `netlify.toml`。 |
| **Vercel** | 登录后运行 `npx vercel --prod`；`vercel.json` 已指定构建命令、输出目录和响应头。 |
| **自己的服务器** | 把 `dist-deploy/`（或默认构建的 `dist/`）放到 Nginx 等服务器，并添加下面的响应头。 |

Nginx 示例（`try_files` 对 Hash 路由不是必需的，但可以兼容直接访问子路径）：

```nginx
location / {
  root /path/to/dist-deploy;   # 或 /path/to/dist
  try_files $uri $uri/ /index.html;
  add_header Cross-Origin-Opener-Policy "same-origin" always;
  add_header Cross-Origin-Embedder-Policy "credentialless" always;
}
```

> **不要用 GitHub Pages**：它不支持自定义响应头，无法提供 COOP/COEP，WASM 会退化为单线程，识别明显变慢。
>
> `dist-deploy` 约 120MB，所有文件都小于 Cloudflare Pages 的 25MiB 限制；`dist-share` 约 1.3MB，依赖 `hf-mirror.com` / `registry.npmmirror.com`；默认 `dist` 包含完整模型和 WASM（约 200MB），托管时需确认平台支持大文件（例如自建服务器或 Netlify）。
>
> Service Worker 升级时只会清理旧版本的 `snapwords-shell-*` 应用外壳缓存，不会删除 `transformers-cache` 中的模型/WASM 缓存；以后发版不会让用户重新下载约 120MB 分块。只有清除站点数据或换浏览器时才会重新下载。
>
> 本机 Node 22.12 下请使用 `wrangler@4.160.0`（更新版本的 Wrangler 要求 Node ≥22.19）。如果 Wrangler 反复报 `fetch failed`，通常是本机到 Cloudflare API 的 IPv6 连接被重置；可改用 Git 集成部署，或强制 Node 使用 IPv4 后重试。

**三种构建的区别：**

| 命令 | 输出 | 模型 / WASM 来源 | 首次识别 | 适用 |
| --- | --- | --- | --- | --- |
| `npm run build` | `dist/`（约 200MB） | 随应用一起打包，`/models/` + `/assets/` | 只需访问自己的站点，不依赖外部模型源 | 本地/离线优先、自建服务器、Netlify |
| `npm run build:share` | `dist-share/`（约 1.3MB） | `hf-mirror.com` 模型 + `registry.npmmirror.com` 的 ONNX WASM | 需要外网，约 1 分钟 | 临时隧道（`npm run share`） |
| `npm run build:deploy` | `dist-deploy/`（约 120MB） | 同源 gzip 分块（约 114MB 压缩传输，解压后约 190MB） | 只需访问自己的站点，不依赖外部模型源 | Cloudflare Pages 等固定公网托管 |

`build:share` 仍从外部镜像加载；可用 `.env.share` 或命令环境变量覆盖镜像：

```bash
# .env.share 的默认值（build:deploy 不再使用这些变量，它由 VITE_MODEL_SOURCE=selfhost 启用同源分块）
VITE_MODEL_HOST=https://hf-mirror.com
VITE_MODEL_ID=onnx-community/owlv2-base-patch16-ensemble-ONNX
# ONNX Runtime Web 同版本 WASM 文件所在目录；版本需与 package.json 中的 onnxruntime-web 一致
# VITE_WASM_BASE=https://unpkg.com/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/
```

> 部署构建 `build:deploy` 不访问 `huggingface.co`、`hf-mirror.com` 或 `npmmirror.com`；只要访问者能打开你的站点，就能下载模型分块。分块使用 `DecompressionStream('gzip')` 解压，需要 Chrome/Edge 80+、Safari 16.4+ 或 Firefox 113+ 等现代浏览器。
>
> `build:share` 仍依赖外部镜像完成首次下载；`hf-mirror.com` 会拒绝来自 `*.pages.dev` 的跨域请求，因此临时分享不要直接部署到 Pages，正式托管请用 `build:deploy`。

部署版的模型和 WASM 都由 Transformers.js 写入 `transformers-cache`；默认构建则由 Service Worker 预缓存 WASM、Transformers.js 缓存模型。第一次识别所有构建都需要联网获取模型和初始化运行环境，之后缓存可复用；在手机上首次识别通常仍需 1–3 分钟（下载 + 初始化 + 手机 CPU 上的推理）。

## 测试

项目带有基于 Microsoft Edge（Chromium）和 `playwright-core` 的端到端测试，不需要额外下载浏览器。

先启动预览服务：

```bash
npm run preview -- --port 4173
```

另开一个终端：

```bash
npm test            # 主流程 + 午餐照片回归 + 额外流程 + 发音回归
npm run test:e2e    # 主流程（首页、照片标注、改错、复习、小组件、离线）
npm run test:lunch  # 用户反馈的午餐照片专项回归
npm run test:extra  # 续练、标题、在线查词、窄屏等
npm run test:speech # 发音播放、无英文系统语音、断网降级
npm run screenshots # 重新生成 docs/screenshots
```

可用环境变量 `BASE_URL` 指向其他地址，例如 `BASE_URL=http://localhost:4173 npm test`。

测试覆盖：
- 午餐照片专项回归：只识别出 egg / porridge / steamed bun / shredded potato / spoon / chopsticks / tray / yogurt，共 8 词 9 标注；校验标签不重叠、不截断、不盖住圆点，校验 9 个圆点分别落在对应的鸡蛋、粥、包子、土豆丝、酸奶、勺子、筷子和餐盘上
- 空状态 → 上传书桌照片 → 本地识别 → 标注避让校验 → 只看圆点 → 展开单词卡 → 收藏 → 把 pen 改成 pencil → 手动添加/删除 → 返回首页和刷新持久化
- 照片点击、复习卡片、发音按钮、复习会话退出后继续、总结页「再练一轮」
- 新词当天到期、到期复习、忘记后本轮重现、提前练一轮，以及连续两轮复习后的艾宾浩斯排期持久化校验
- 收藏来源跳转、取消收藏、删除整张照片
- 三种小组件尺寸与独立小组件窗口
- Service Worker 激活、断网刷新，以及断网状态下上传照片并完成本地 OWLv2 识别
- 咖啡照片识别回归（应包含 coffee / spoon / table / person，不出现 donut / fork / knife）
- 发音回归：模拟只有中文系统语音，确认走在线英语发音并播放完成；模拟断网，确认退回默认系统语音并显示提示
- 320px 窄屏横向溢出检查

测试使用独立的浏览器上下文，不会影响你日常浏览器里的数据。样张图片在 `tests/fixtures/`。

## 目录结构

```
snapwords/
├─ index.html                 # 主应用入口
├─ widget.html                # 独立小组件入口
├─ share.bat                  # Windows 双击运行临时公网分享
├─ .env.share                 # 临时分享构建的模型/WASM 外部镜像配置
├─ .env.deploy                # 永久公网托管构建配置（selfhost：同源 gzip 分块）
├─ netlify.toml / vercel.json # 静态托管配置（构建命令与输出目录）
├─ public/
│  ├─ _headers                # COOP/COEP 等响应头（Cloudflare Pages / Netlify）
│  ├─ manifest.webmanifest    # PWA 清单
│  ├─ sw.js                   # 离线缓存 Service Worker
│  ├─ icons/                  # 应用图标
│  └─ models/owlv2/           # 本地 OWLv2 开放词表模型（约 160 MB）
├─ src/
│  ├─ pages/                  # 首页、照片库、收藏、复习、照片详情、小组件工作室
│  ├─ components/             # 标注照片、单词卡、发音按钮、弹层、WidgetView 等
│  ├─ context/AppContext.tsx  # 全局数据与 IndexedDB 写入
│  ├─ data/
│  │  ├─ lexicon.ts           # 274 个常见词的音标、中文释义和例句
│  │  └─ detectionVocab.ts    # 185 组 / 305 条 OWLv2 提示词与标签规则
│  ├─ lib/
│  │  ├─ detector.ts          # Transformers.js + OWLv2 本地识别
│  │  ├─ owlPostprocess.ts    # 同义词归并、去重、词数限制和圆点选址
│  │  ├─ words.ts             # 词库查询、艾宾浩斯排期、日期和统计
│  │  ├─ reviewSession.ts     # 复习会话的创建、保存与恢复
│  │  ├─ image.ts             # 压缩图片、生成缩略图
│  │  ├─ db.ts                # IndexedDB 封装
│  │  ├─ speech.ts            # Web Speech API 英文发音
│  │  └─ widget.ts            # 小组件数据聚合
│  ├─ styles/                 # 按页面拆分的样式
│  └─ types.ts
├─ tests/                     # e2e.mjs、lunch.mjs、extra.mjs、speech.mjs、screenshots.mjs 与样张
├─ scripts/
│  ├─ generate-icons.mjs      # 从 SVG 生成 PWA 图标
│  └─ share.mjs               # 一键构建分享版 + 本地预览 + 公网隧道
└─ docs/screenshots/          # 界面截图
```

## 实现说明

- **技术栈**：React 19 + TypeScript + Vite 8；`react-router-dom`（Hash 路由，静态托管无需重写规则）；`idb`；`lucide-react`；本地打包的 Fraunces / Manrope 可变字体；`@huggingface/transformers` 4.3 + `onnxruntime-web`。
- **本地开放词表识别**：使用 `google/owlv2-base-patch16-ensemble`（Apache-2.0）的 ONNX q8 量化版本，ONNX 转换来自 `onnx-community/owlv2-base-patch16-ensemble-ONNX`。默认构建把模型放在 `public/models/owlv2`；临时分享构建（`--mode share`）从外部镜像加载模型/WASM；永久部署构建（`--mode deploy`）把模型与 WASM 在构建时 gzip 压缩并切成 `<20MB` 的同源分块（`__owl-chunks` + `__owl-manifests`），页面用自定义 `env.fetch` 拼装、`DecompressionStream('gzip')` 解压后交给 Transformers.js / ONNX Runtime。部署构建产物约 120MB，不依赖任何外部模型 CDN；模型和 WASM 解压前/后总字节由 manifest 记录，浏览器进度条以解压后的 190MB 为 100%。
- **提示词与词表**：`detectionVocab.ts` 里 185 个规范英文词各有一到多条提示词（如 `steamed bun / steamed stuffed bun / baozi / bun`），同组同义词会合并证据；加入少量类别先验（例如 `porridge` 对 `soup`、`potato`、`pot`/`pan` 的抑制）和最低置信度阈值，用来压掉金属餐盘格、反光等常见误检。
- **标注策略**：OWLv2 先给出开放词表候选，再在 `owlPostprocess.ts` 中做同义词支持加权、跨类别 NMS、同词包含去重和数量上限（最多 8 个词、10 个标注、每个词 3 个框）。标签位置在锚点周边和整张照片网格里搜索，评分同时考虑标签碰撞、是否盖住圆点以及与锚点的距离；7 个标注以上自动切换紧凑字号；画布测量按 CSS 实际的 800 字重（font-weight）测量并留余量，保证长词不被截断。
- **圆点位置**：普通物体的圆点是检测框中心；餐盘、盘子、桌面、椅子等容器类物体，会在框内网格搜索一个不落入其他物体框的点，所以餐盘圆点会落在餐盘空白处而不是包子上。
- **排期定义**：`stage` 为 0 表示新词或刚遗忘，1–7 对应下一次间隔 1/2/4/7/15/30/60 天。到期判断按本地自然日：到期日早于明天 0 点即视为今天到期。日期加减用 `Date#setDate`，提示天数按日历日序号计算，避免夏令时误差。
- **发音**：设备有英文系统语音时优先使用 Web Speech API（离线可用，语速 0.9）；如果只有中文语音，则调用在线英语 TTS（百度 `fanyi.baidu.com/gettts`，失败后尝试有道 `dictvoice`）播放自然英文发音；断网时退回任意可用系统语音（例如中文语音朗读英文），并通过 Toast 提示安装英语语音包。设备完全没有可用语音且在线发音失败时会提示，不再静默无反应。在线发音只发送要朗读的单词/例句文本，不发送照片；为此页面设置了 `no-referrer` 来兼容百度 TTS 的防盗链。
- **改错查词**：先查 `lexicon.ts`（直接词名 + 别名）；未命中时并行请求 `api.dictionaryapi.dev` 与 MyMemory 翻译接口，3.2 秒超时，失败则用粗拼读规则和模板例句兜底。
- **状态与同步**：每次数据变更立即写入 IndexedDB 并发送 `BroadcastChannel` 消息；小组件收到后重新读取。复习答题也逐题落盘。
- **桌面小组件**：CSS 容器查询单位（`cqw`）让同一份组件代码按小 / 中 / 大三种比例缩放。尺寸由 `.widget-shell--small/medium/large` 控制。

## 已知限制

- 开放词表识别仍是本地的小型检测模型，不是大语言模型：对严重遮挡、画面很小、反光严重或训练分布之外的物体，仍可能漏检或贴错标签；照片详情里可以改词、删词或手动添加，这些修改会保留检测框和复习进度。
- 第一次识别需要下载模型：部署版约 114MB（gzip 后）、解压后约 190MB；默认构建从站点 `/models/` 下载，分享构建从外部镜像下载。弱网或受限存储环境下首次等待会比较久；模型和 WASM 下载完成后由 `transformers-cache` 保存，后续可复用并离线识别。
- 推理在本机 CPU/WASM 上完成，每张照片在电脑上通常十几秒，手机上可能 1–3 分钟（取决于设备性能和首次初始化）；不是实时取景识别，较旧的手机可能更慢或因内存不足加载失败，建议在中高端手机或电脑上使用。界面会把“下载模型”“初始化模型”“理解画面”分别提示，即使等待较久也能看到当前阶段。
- 默认模型能识别常见食物、餐具和日常物品，但冷门菜名、地方小吃或非常抽象的类别不在提示词里；可以在 `detectionVocab.ts` 和 `lexicon.ts` 里补充提示词与词条。
- 当前只使用 WASM 后端；在支持 WebGPU 的设备上后续可以进一步提速。部署服务器没有 COOP/COEP 响应头时，WASM 以单线程运行，识别更慢。
- 设备没有英文系统语音时，联网发音依赖百度 / 有道在线 TTS（只发送要朗读的单词或例句文本）；如果网络被拦截或断网，会退回系统默认语音（可能是中文口音），没有可用系统语音时会提示失败。
- 词库外的改错词依赖联网查询；离线时音标为规则估算，中文释义可能显示「待补充中文释义」。
- 临时 `npm run share` 链接依赖运行中的电脑、Tunnelmole 免费服务和本机的上传带宽；链接重启后会变化，带宽有限，不适合长期或多人同时使用。分享版首次识别还依赖 `hf-mirror.com` 与 `registry.npmmirror.com` 可访问。
- 部署版（如 `https://snapwords.pages.dev/`）所有模型/WASM 分块都由同站点托管，不再依赖 `huggingface.co` 等外部源；但访问者设备必须支持 `DecompressionStream('gzip')`（Chrome/Edge 80+、Safari 16.4+、Firefox 113+）且能打开站点本身。首次识别时需要下载约 114MB 分块，下载中断会提示失败并允许点重试。
- 桌面小组件是 Web 独立窗口，不是操作系统原生小组件；浏览器无法把网页直接嵌入系统桌面。
- 照片存于当前浏览器的 IndexedDB 中，清除站点数据或更换浏览器后不会跟随；没有账号云同步。

## 样张来源

测试和截图中使用的照片：

- 午餐照片（不锈钢餐盘、粥、鸡蛋、包子、酸奶、土豆丝、筷子）：用户提供，用于本次识别回归测试与截图。
- 桌面（MacBook 与咖啡）：Unsplash `photo-1499750310107-5fef28a66643`
- 咖啡杯：Unsplash `photo-1495474472287-4d71bcdd2085`
- 书桌场景（笔记本、台灯、绿植）：Unsplash `photo-1593062096033-9a26b09da705`

Unsplash 图片仅用于演示与测试，版权归原作者所有。OWLv2 模型使用 Apache-2.0 许可，详见模型仓库。

---

**SnapWords** · 看见什么，拍下就学会什么。
