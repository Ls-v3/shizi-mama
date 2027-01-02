# 识字乐园 Android 桌面壳（壳 APK）

这是一个极简 Android 外壳：内置一个只监听本机 `127.0.0.1` 的静态文件服务器和 WebView，用来给平板桌面加上独立的「识字乐园」图标。APK 本身只有几 MB，不包含 1.7 GB 视频，直接读取平板上的 `识字乐园` 文件夹。

## 使用前提

1. 平板内部存储中有 `识字乐园` 文件夹（内含 `index.html` 与 `data/course.json`）。推荐放在内部存储根目录：
   `/storage/emulated/0/识字乐园/index.html`（平板文件管理器里显示为“内部存储/识字乐园/index.html”）。
2. 放在其他位置也可以：App 启动时会自动查找内部存储中最多三层的 `识字乐园` 文件夹，例如 `/storage/emulated/0/识字乐园-平板版/识字乐园/index.html` 或 `Download/识字乐园-平板版/识字乐园/index.html`。
3. 首次打开 App 时按提示允许「所有文件访问权限」（Android 11+）或存储权限，否则无法读取内容文件夹。

## 获取 APK

推送到 GitHub 后，`.github/workflows/build-shell-apk.yml` 会自动在云端构建（也可在 GitHub 仓库的 Actions 页手动 Run workflow）：

1. 打开仓库的 **Actions** → 最新一次 **Build shell APK** 运行。
2. 页面底部 **Artifacts** 下载 `shizi-leyuan-shell-apk`（zip）。
3. 解压得到 `app-debug.apk`，拷到平板安装（需允许安装未知来源应用）。

## 工作方式

- 启动时在 `127.0.0.1` 随机端口启动本地 HTTP 服务（支持 Range，视频可拖动/切片播放）。
- WebView 打开 `http://127.0.0.1:<端口>/index.html`；`index.html` 返回时会注入 `tts-polyfill.js`，把网页里的 `speechSynthesis` 接到 Android 系统的 `TextToSpeech`，保证读页整句朗读可用。
- 视频、课程、笔顺、课文数据仍然使用平板上的 `识字乐园` 文件夹；更新内容直接覆盖该文件夹里的文件即可。
- 学习进度保存在 WebView 的本地存储中（卸载 App 会清除）。

## 本地构建

无需本地配置；所有构建都在 GitHub Actions 完成。如本地有 Android SDK + JDK 17 + Gradle 8.7，也可以在 `android/` 目录执行：

```powershell
gradle assembleDebug
```

产物位于 `android/app/build/outputs/apk/debug/app-debug.apk`。
