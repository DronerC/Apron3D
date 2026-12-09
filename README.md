# Apron3D — 机场停机位标牌 3D 建模与多色打印工坊

**[简体中文](README.md) | [English](README.en.md)**

Apron3D 是一款面向航空爱好者与 3D 打印用户的 Web 应用，将手机传感器采集、全球机场检索与多色 3D 制造打通。你可以在浏览器内实时生成符合 ICAO Annex 14（黄底黑字）规范的机场停机位标牌，并直接导出可用于 Bambu Studio 多色打印的 `.3mf` 文件。

## 核心功能

### 1. 手机传感器实时采集

在手机端打开即可调用 GPS 与陀螺仪/电子罗盘，自动获取当前经纬度、海拔及机头停泊航向；支持读数锁定、手动罗盘拖拽，以及磁航向/真航向切换。

### 2. 全球机场分级检索

内置覆盖全球 49,349 座民航与通航机场的离线索引库，支持按「大洲 → 国家 → 省/州行政区」三级联动筛选与关键词搜索，并在开启 GPS 时自动推荐附近机场。

### 3. 实时 3D 实体与施工图预览

采用无自交航空几何字库生成水密 3D 模型，提供 Three.js 实体预览（含 Bambu 256×256 PEI 热床参考）、AMS 颜色分层炸裂视图，以及 1:1 2D 工程尺寸蓝图；支持「浮雕分层」与「AMS 正面朝下平嵌双色」两种打印结构。

### 4. Bambu Studio 多色 3MF 一键导出

在浏览器本地打包标准 `.3mf` 文件，内置分色网格、AMS 槽位耗材映射及换料层高提示；支持通过二维码将手机端采集的标牌配置同步至电脑端，直接导入 Bambu Studio 打印。

## 快速开始

```bash
# 安装依赖
npm install        # 或：bun install

# 开发模式（Express + Vite HMR）
npm run dev        # http://localhost:3000

# 类型检查
npm run lint

# 生产构建
npm run build

# 生产运行（需先构建）
npm run start
```

环境变量：

| 变量 | 说明 |
| --- | --- |
| `DEFAULT_APP_PORT` | 服务端口，默认 `3000` |
| `APP_URL` | 自引用链接前缀，用于生成 3MF 下载与 Bambu Studio 唤起链接 |

## 项目结构

```
Apron3D/
├── index.html                  # 页面入口
├── server.ts                   # Express 服务（机场 API、3MF 托管）
├── server/airportsIndex.ts     # 服务端机场索引
├── data/                       # 服务端机场数据
├── public/data/airports-db.zip # 浏览器端离线机场库
├── src/
│   ├── App.tsx                 # 主工作台
│   ├── components/             # 3D 视口、2D 蓝图、罗盘、导出弹窗、机场选择器
│   ├── hooks/useSensors.ts     # GPS 与陀螺仪采集
│   ├── lib/                    # 几何、字库、3MF 打包、配置分享、坐标格式化
│   └── types/sign.ts           # 标牌配置类型
└── vite.config.ts
```

## 技术栈

- **前端：** React 19、TypeScript、Tailwind CSS 4、Three.js、Motion、Lucide Icons
- **构建：** Vite 8
- **服务端：** Express（开发期与 Vite 中间件集成）
- **打包与编码：** JSZip（3MF 与离线机场库）、qrcode

## 注意事项

- 浏览器仅在安全上下文（HTTPS 或 `localhost`）下授予地理位置与传感器权限，手机端实地采集需通过 HTTPS 访问。
- `.3mf` 与 STL 均在浏览器本地生成；服务端 `/api/export-3mf` 仅用于托管文件，以便通过 `bambustudio://` 协议唤起切片软件。
