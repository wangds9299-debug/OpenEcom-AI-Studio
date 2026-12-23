# OpenEcom AI Studio

**在线演示：** <https://wangds9299-debug.github.io/OpenEcom-AI-Studio/>（纯浏览器运行，Key 只存在本地）
简体中文 | [English](README.md)

开源、本地优先的 AI 电商作图工作台。纯 HTML/CSS/JS，不需要后端，可选打包成单文件 Windows 桌面程序。

自带 API Key 即可使用，所有数据和密钥只存在你自己的电脑上。

![OpenEcom AI Studio 演示](docs/screenshots/demo.gif)

<p>
<img src="docs/screenshots/ai-image-studio.png" width="32%" alt="AI 作图">
<img src="docs/screenshots/smart-cutout.png" width="32%" alt="一键抠图白底">
<img src="docs/screenshots/gif-carousel.png" width="32%" alt="轮播 GIF">
</p>

**[⬇ 下载 Windows 版 exe（v1.0.0）](https://github.com/wangds9299-debug/OpenEcom-AI-Studio/releases/latest)** · 也可以直接在浏览器里运行，免安装。

## 它能做什么

AI 创作
• AI 作图：多任务并发，支持 NanoBanana 3（透明 PNG、多图层拆分、超宽超长比例）、NanoBanana 2.1、GPT-Image 2.5 / 2.6
• 参考图无损上传，支持 @ 引用和本地参考图预设
• 商品视频：Kling Omni、Wan 3.0、HappyWan，支持首尾帧和参考素材模式
• AI 局部重绘、AI 扩图（主体像素级锁定）
• AI 助手：反推提示词、写商品文案、视觉质检

本地图片工具（完全在浏览器里运行）
• 一键抠图 + 白底主图（800 / 1000 / 1200 px 自动居中、轻阴影）
• 批量压缩到指定大小（300 KB / 500 KB / 1 MB / 2 MB），ZIP 导出
• 详情长图自动切片，可拖动切割线
• 多图轮播 GIF（7 种转场）、GIF 编辑
• 裁剪、缩放、调色曲线
• AI 图片检测（C2PA / EXIF 元数据）

桌面版
• 用 Windows 自带的 .NET csc.exe 编译成单个 exe，不需要 Visual Studio 或 Electron
• 托盘常驻，全局快捷键 Ctrl + Alt + Q
• 一键备份 / 恢复所有预设和设置

## 快速开始

方式一：直接下载 Release 里的 exe（Windows 10/11）

方式二：浏览器运行（任意系统）
npx serve app
或
python -m http.server 8080 --directory app
然后用 Chrome / Edge 打开 http://localhost:8080

方式三：自己打包桌面版
双击 build.bat，生成 dist/OpenEcomAIStudio_v1.0.0.exe

## 配置 API

左下角头像 → API 设置，填入你要用的 Key：
• Grsai（主力）：作图、视频、抠图、重绘、扩图、AI 助手。国内用 https://grsai.dakka.com.cn
• ImgBB 或自定义上传接口（可选）：上传本地参考图
• SCAPI（可选）：Kling Omni 视频
• Sightengine（可选）：云端 AI 图检测
点保存并重载即可。Key 只存在本地 localStorage。

## 隐私

无后端、无统计、无埋点。请求只发往你自己配置的 API。

## 许可

MIT。觉得有用的话点个 Star ⭐，欢迎提 Issue 和 PR。

## 相关项目

- [fit-to-kb](https://github.com/wangds9299-debug/fit-to-kb)：从 OpenEcom 批量压缩功能抽出的零依赖库，把图片压到指定 KB 以内并保持最高画质。[在线演示](https://wangds9299-debug.github.io/fit-to-kb/)
