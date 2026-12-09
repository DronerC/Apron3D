# Apron3D — 机场停机位标牌 3D 建模与多色打印工坊

**Apron3D — Airport Apron Stand Sign 3D Modeling & Multi-Color Printing Workshop**

---

## 简介 / Overview

**中文**

Apron3D 是一款面向航空爱好者与 3D 打印用户的 Web 应用，将手机传感器采集、全球机场检索与多色 3D 制造打通。你可以在浏览器内实时生成符合 ICAO Annex 14（黄底黑字）规范的机场停机位标牌，并直接导出可用于 Bambu Studio 多色打印的 `.3mf` 文件。

**English**

Apron3D is a web app for aviation enthusiasts and 3D printing users that connects mobile sensor capture, global airport lookup, and multi-color 3D manufacturing. It generates ICAO Annex 14 compliant (yellow background, black legend) airport stand signs in real time in the browser, and exports `.3mf` files ready for multi-color printing in Bambu Studio.

---

## 核心功能 / Core Features

### 1. 手机传感器实时采集 / Live Mobile Sensor Capture

**中文** — 在手机端打开即可调用 GPS 与陀螺仪/电子罗盘，自动获取当前经纬度、海拔及机头停泊航向；支持读数锁定、手动罗盘拖拽，以及磁航向/真航向切换。

**English** — Open on a phone to read GPS plus gyroscope/compass data and automatically capture latitude, longitude, elevation, and aircraft nose parking heading. Supports reading lock, manual compass dragging, and magnetic/true heading switching.

### 2. 全球机场分级检索 / Global Airport Lookup

**中文** — 内置覆盖全球 49,349 座民航与通航机场的离线索引库，支持按「大洲 → 国家 → 省/州行政区」三级联动筛选与关键词搜索，并在开启 GPS 时自动推荐附近机场。

**English** — Ships an offline index of 49,349 civil and general aviation airports worldwide. Filter with a three-level cascade (continent → country → state/region), search by keyword, and get nearby airport suggestions automatically when GPS is enabled.

### 3. 实时 3D 实体与施工图预览 / Real-Time 3D Solid & Blueprint Preview

**中文** — 采用无自交航空几何字库生成水密 3D 模型，提供 Three.js 实体预览（含 Bambu 256×256 PEI 热床参考）、AMS 颜色分层炸裂视图，以及 1:1 2D 工程尺寸蓝图；支持「浮雕分层」与「AMS 正面朝下平嵌双色」两种打印结构。

**English** — Generates watertight 3D meshes with a non-self-intersecting aviation geometric font. Includes a Three.js solid preview (with a Bambu 256×256 PEI build plate reference), an AMS color-layer exploded view, and a 1:1 2D engineering blueprint. Two print structures are supported: relief layering and AMS face-down two-color inlay.

### 4. Bambu Studio 多色 3MF 一键导出 / One-Click Multi-Color 3MF Export

**中文** — 在浏览器本地打包标准 `.3mf` 文件，内置分色网格、AMS 槽位耗材映射及换料层高提示；支持通过二维码将手机端采集的标牌配置同步至电脑端，直接导入 Bambu Studio 打印。

**English** — Packages a standard `.3mf` locally in the browser, complete with per-color meshes, AMS filament slot mapping, and filament-change layer hints. A QR code syncs the sign configuration captured on a phone to a desktop for direct import into Bambu Studio.

---

## 快速开始 / Quick Start

```bash
# 安装依赖 / Install dependencies
npm install        # 或 / or: bun install

# 开发模式（Express + Vite HMR）/ Development (Express + Vite HMR)
npm run dev        # http://localhost:3000

# 类型检查 / Type check
npm run lint

# 生产构建 / Production build
npm run build

# 生产运行（需先构建）/ Run in production (build first)
npm run start
```

```bash
# 环境变量 / Environment variables
DEFAULT_APP_PORT=3000   # 服务端口 / server port
APP_URL=https://example.com   # 自引用链接前缀 / base URL for self-referential links
```

---

## 项目结构 / Project Structure

```
Apron3D/
├── index.html                  # 页面入口 / page entry
├── server.ts                   # Express 服务（机场 API、3MF 托管）/ Express server (airport APIs, 3MF hosting)
├── server/airportsIndex.ts     # 服务端机场索引 / server-side airport index
├── data/                       # 服务端机场数据 / server-side airport data
├── public/data/airports-db.zip # 浏览器端离线机场库 / client-side offline airport database
├── src/
│   ├── App.tsx                 # 主工作台 / main workbench
│   ├── components/             # 3D 视口、2D 蓝图、罗盘、导出弹窗、机场选择器
│   │                           # 3D viewport, 2D blueprint, compass, export modal, airport picker
│   ├── hooks/useSensors.ts     # GPS 与陀螺仪采集 / GPS & gyroscope capture
│   ├── lib/                    # 几何、字库、3MF 打包、配置分享、坐标格式化
│   │                           # geometry, font, 3MF packaging, config sharing, coordinate formatting
│   └── types/sign.ts           # 标牌配置类型 / sign configuration types
└── vite.config.ts
```

---

## 技术栈 / Tech Stack

- **前端 / Frontend:** React 19, TypeScript, Tailwind CSS 4, Three.js, Motion, Lucide Icons
- **构建 / Build:** Vite 8
- **服务端 / Backend:** Express（开发期与 Vite 中间件集成）/ Express (integrated with Vite middleware in development)
- **打包与编码 / Packaging & encoding:** JSZip（3MF / 离线机场库 / 3MF & offline airport DB）, qrcode

---

## 注意事项 / Notes

- **中文** — 浏览器仅在安全上下文（HTTPS 或 `localhost`）下授予地理位置与传感器权限，手机端实地采集需通过 HTTPS 访问。
- **English** — Browsers grant geolocation and sensor permissions only in secure contexts (HTTPS or `localhost`); on-site capture on a phone requires HTTPS.
- **中文** — `.3mf` 与 STL 均在浏览器本地生成；服务端 `/api/export-3mf` 仅用于托管文件，以便通过 `bambustudio://` 协议唤起切片软件。
- **English** — `.3mf` and STL files are generated locally in the browser; the server `/api/export-3mf` endpoint only hosts the file so it can be opened via the `bambustudio://` protocol.
