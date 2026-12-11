# 🎄 Particle Christmas Tree Studio（3D 粒子圣诞树贺卡工作室）

纯前端实现的 3D 粒子圣诞树动画与自定义贺卡生成器，基于 **Three.js + 自定义 GLSL 着色器 + WebCodecs**。无需后端服务器、零外链依赖，支持浏览器本地离线打开、实时编辑自定义内容，并支持**逐帧离线渲染导出高清 MP4（720P–4K，不掉帧）**。

> 在线预览（GitHub Pages）：https://slowly-77.github.io/particle-christmas-tree/

## ✨ 核心特性

- **电影级开场动画**：地面细光环扩散 → 两侧星河粒子流汇聚成金沙立体五角星 → 旋转星环展开 → 分层云杉自下而上凝结并由内向外透出柔光 → 发散金色彩带盘旋收拢 → 亮片粒子挂饰飞入与树下礼物盒聚拢。
- **动态旋转底座**：底部多层星环内快外慢差异化旋转，呈现星系律动感。
- **多色主题 & 随机轮换**：支持「随机（多色平滑过渡）」「冰蓝」「樱花粉」「香槟金」「薄荷绿」「薰衣草紫」「莓红」「经典绿」。
- **多套场景背景**：内置「极光雪原」「月夜松林」「星河幻境」「粉紫暮光」4 套实时 GLSL 着色器背景，带开场渐显。
- **可开关特效**：独立开关控制「烟花」「流星」「飘雪」「头像祝福」「麋鹿雪橇」「代码背景」。
- **个性化贺卡**：支持自定义名字、副标题、祝福语及上传头像（自动居中裁剪为圆形），设置保存在浏览器本地。
- **逐帧离线渲染导出 MP4**：采用 WebCodecs（H.264）+ `mp4-muxer` 逐帧编码，支持 720P / 1080P / 2K / 4K、30 / 60 fps、15–40 秒时长导出，不受实时帧率波动影响。

## 🚀 本地使用

直接下载仓库后，双击 `index.html` 用最新版 **Chrome** 或 **Edge** 打开即可运行（纯离线，无需 `npm install` 或本地服务器）。

> 提示：视频导出功能建议使用桌面端 Chrome / Edge 浏览器。

## 📁 项目结构

| 文件 | 说明 |
|---|---|
| `index.html` | 页面结构与自定义编辑面板 |
| `css/style.css` | 暗色界面样式与响应式布局 |
| `js/engine.js` | Three.js 3D 粒子引擎（树、星星、发散彩带、灯串、粒子挂饰、礼物盒、旋转星环、烟花、流星、飘雪与泛光后期） |
| `js/shaders.js` | 全部自定义 GLSL 着色器（4 套背景、各类粒子、多级泛光） |
| `js/overlay.js` | 2D 叠加层（左侧代码墙、Merry Christmas 标题、副标题、圆形头像、祝福语、麋鹿雪橇） |
| `js/exporter.js` | WebCodecs H.264 逐帧离线编码与 MP4 封装（不支持时自动降级 WebM） |
| `js/util.js` | 时间轴、调色板及确定性烟花/流星排程 |
| `js/app.js` | 表单交互、本地缓存、头像裁剪、预览自适应清晰度与导出调度 |
| `lib/` | 本地依赖：`three.min.js` (r149)、`mp4-muxer.js` (5.2.2) |
| `fonts/` | 本地花体字体：`GreatVibes-Regular.ttf` |

## 📄 开源协议与致谢

- 本项目源码采用 [MIT License](LICENSE) 开源。
- 第三方依赖：
  - [Three.js](https://threejs.org/) — MIT License
  - [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) — MIT License
  - [Great Vibes Font](https://fonts.google.com/specimen/Great+Vibes) — SIL Open Font License 1.1
