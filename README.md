# 识字乐园

面向平板的老年识字应用，纯静态前端，包含「学 · 写 · 读」三个模块。无需后端、无需联网：可以通过本地服务器或局域网访问，也可以把整个文件夹拷到安卓平板上，用浏览器直接离线打开。

内置拼音 13 集 + 汉字 180 集课程数据、1563 个汉字笔顺数据、45 段拼音字母读音音频、小学必背课文 10 册 91 篇注音课文与古诗文译文。

| 学 | 写 | 读 |
|:---:|:---:|:---:|
| ![学](docs/screenshots/learn.jpg) | ![写](docs/screenshots/write.jpg) | ![读](docs/screenshots/read.jpg) |

## 功能

- **学**：左侧目录按拼音、汉字两个可折叠模块分组，自动定位到上次学习的课程；每集视频按起止时间切片播放，播完后自动进入本集书写。
- **写**：汉字写页为左右双田字格（左格演示笔顺，右格灰色底字描写），可在「看字描红」与「闭眼默写」间切换，默写写错笔画会立即清除并对比；拼音写页为上下双四线三格；支持触控笔压力笔迹；点击示例汉字或拼音字母可听读音，显示本机学习进度。
- **读**：10 册 91 篇注音课文，点击单个汉字朗读该字、点击标点或空白朗读整行/整段、点击古诗文译文条目朗读整句，朗读时逐字黄色高亮；长按课文中的汉字可跳到写页练习该字；支持隐藏拼音与全屏阅读。
- **离线**：课程、课文、笔顺、拼音读音都保存在本地；直接以 `file://` 打开 `index.html` 也能完整使用。读页整句朗读使用设备自带的中文语音包，拼音字母与写页读音使用本地 MP3。

## 快速开始

> **前提条件（完整使用）**：本仓库不包含教学视频。克隆项目后，请先按[关于教学视频](#关于教学视频)的百度网盘链接下载 `拼音视频/` 与 `识字视频/`，解压后放到项目根目录；否则「学」页的教学视频无法播放（课程目录、写页、读页与拼音读音仍可正常使用）。

需要 Node.js 18+。

```powershell
npm install
npm start
```

浏览器打开 `http://localhost:5173`；平板与电脑在同一 Wi-Fi 时，打开终端输出的 `http://<电脑IP>:5173`。

**不启动服务器、离线直接打开**：先运行 `npm run build:offline` 生成 `data/offline-data.js`，然后用浏览器直接打开 `index.html`。

## 离线平板版

1. 运行 `npm run build:offline`。
2. 准备视频（前提条件）：按[关于教学视频](#关于教学视频)从百度网盘下载 `拼音视频/`、`识字视频/`，解压到项目根目录。
3. 将 `index.html`、`css/`、`js/`、`vendor/`、`data/`、`icons/`、`audio/`、`manifest.webmanifest`、`拼音视频/`、`识字视频/` 复制到平板的 `内部存储/识字乐园/`（可先打包成 zip 拷到平板后解压）。
4. 在安卓平板上用 Chrome / Edge 等浏览器打开 `file:///sdcard/识字乐园/index.html`（部分设备为 `file:///storage/emulated/0/识字乐园/index.html`）；也可以在文件管理器中直接点击 `index.html` 并选择 Edge 打开（`content://` 方式已兼容）。打开后添加到主屏幕或桌面。

适用范围：任意安卓平板；应用不绑定特定品牌。学习进度保存在所用浏览器的本地存储中。

## Android 桌面图标（壳 APK）

浏览器不允许把本地文件页面“添加到桌面”。如果希望平板上有一个独立的「识字乐园」桌面图标，可以使用 `android/` 里的 WebView 外壳：

1. 平板内部存储中准备好 `识字乐园/` 文件夹（如 `内部存储/识字乐园/index.html`，或 `内部存储/识字乐园-平板版/识字乐园/index.html`；App 会自动查找内部存储中最多三层的 `识字乐园` 文件夹）。
2. 仓库推送到 GitHub 后，`.github/workflows/build-shell-apk.yml` 会在 Actions 中自动构建 `app-debug.apk`；在 GitHub 仓库的 **Actions → Build shell APK** → 最新运行页底部 **Artifacts** 下载 `shizi-leyuan-shell-apk`，解压后把 `app-debug.apk` 拷到平板安装（允许安装未知来源应用）。
3. 首次打开按提示授予「所有文件访问权限」（Android 11+）或存储权限。读页整句朗读通过系统 TTS 桥接，视频直接从平板上的 `识字乐园` 文件夹读取。

详见 [android/README.md](android/README.md)。

## 关于教学视频

**完整使用（在「学」页播放各集教学视频）的前提条件**：先从下面的百度网盘链接下载 `拼音视频/` 与 `识字视频/`，解压到项目根目录（或平板 `识字乐园/` 根目录），并保持目录名不变、不要改动文件名。

仓库不包含 `识字视频/`（21 个 MP4，约 1.3 GB）与 `拼音视频/`（13 个 MP4，约 0.4 GB），这两个目录已写入 `.gitignore`。可通过以下百度网盘链接下载：

| 文件夹 | 百度网盘链接 | 提取码 |
| --- | --- | --- |
| `拼音视频/`（13 个 MP4，约 0.4 GB） | [https://pan.baidu.com/s/13uJaYHZiyT01UcqXky7bNw?pwd=7tp2](https://pan.baidu.com/s/13uJaYHZiyT01UcqXky7bNw?pwd=7tp2) | `7tp2` |
| `识字视频/`（21 个 MP4，约 1.3 GB） | [https://pan.baidu.com/s/18BR4IWYX0YU6e11ru4SPpg?pwd=jqx4](https://pan.baidu.com/s/18BR4IWYX0YU6e11ru4SPpg?pwd=jqx4) | `jqx4` |

网盘链接可能失效，如有需要请及时转存备份。视频版权归原作者所有，仅供个人学习使用；文件名与每集起止时间见 `data/course.json` 中的 `video` 字段（以及 [docs/SPEC.md](docs/SPEC.md) 的说明）。没有视频时，「学」页的视频区域会显示占位提示，「写」「读」与拼音读音等功能不受影响。

## 目录结构

```text
index.html                    单页应用入口
css/styles.css                界面样式（平板横屏优先，适配竖屏与手机）
js/store.js                   分组课程、视频片段、进度与本地存储
js/dual-board.js              汉字写页双田字格组件
js/pinyin-board.js            拼音写页四线三格组件
js/read.js                    读模块：目录、注音课文、译文、点字/整段/译文朗读
js/app.js                     学/写/读切换、视频播放器、发音映射与交互逻辑
data/course.json              分组课程数据（拼音 13 课 + 汉字 180 集）
data/hanzi/*.json             1563 个汉字笔顺数据
data/reading/*.json           10 册 91 篇注音课文与古诗文译文
data/offline-data.js          离线数据包（npm run build:offline 生成）
audio/pinyin/                 45 段拼音字母读音音频（MP3）
vendor/                       hanzi-writer、拼音字体及其许可文件
scripts/                      数据同步与离线数据生成脚本
server.js                     零依赖本地静态服务器（支持 Range）
sw.js                         PWA 离线缓存
manifest.webmanifest          PWA 清单
docs/SPEC.md                  完整功能规格与实现说明
docs/screenshots/             README 界面截图
android/                      Android 桌面壳源码（WebView + 本地文件服务，由 GitHub Actions 构建 APK）
.github/workflows/            GitHub Actions 云端打包壳 APK
```

## 脚本

| 命令 | 作用 |
| --- | --- |
| `npm start` | 启动本地静态服务器（`http://localhost:5173`） |
| `npm run build:offline` | 生成 `data/offline-data.js`，供 `file://` 离线打开 |
| `npm run sync:hanzi` | 按课程与课文正文同步汉字笔顺数据 |
| `npm run sync:pinyin` | 扫描 `拼音视频/` 并更新拼音课程目录与视频关联 |
| `npm run sync:reading` | 从古文之家同步「小学必背课文」目录与注音数据 |

修改 `data/` 下的课程、课文或笔顺数据（或运行同步脚本）后，请重新执行 `npm run build:offline`，让离线数据文件保持最新。

## 数据来源与许可

- 课文、注音与译文来自 [古文之家「小学必背课文」](https://www.cngwzj.com/jiaocai/#hjidx-cls-3260)，版权归原作者及网站所有，仅供个人学习使用；公开使用或分发前请确认内容授权。
- 教学视频（未包含在本仓库中）版权归原作者所有，请勿将未经授权的内容用于分发。
- 汉字笔顺数据来自 [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data)，遵循 Arphic Public License（见 `vendor/licenses/ARPHICPL.txt`）。
- [hanzi-writer](https://github.com/chanind/hanzi-writer) 遵循 MIT 许可（见 `vendor/licenses/hanzi-writer-MIT.txt`）。
- 拼音字体「宝宝字帖拼音常规体」遵循 SIL Open Font License 1.1（见 `vendor/fonts/OFL-PinyinFont.txt`）。
- `audio/pinyin/` 下的拼音读音音频为本项目制作的本地 MP3 素材。

## 详细文档

完整功能规格、数据结构、视频片段说明、同步脚本与已知限制见 [docs/SPEC.md](docs/SPEC.md)。
