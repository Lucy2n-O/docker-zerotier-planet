# ZT-Client 面板静态资源

`docker-zerotier-planet` 仓库的 `static` 分支，只保留 ZT-Client Web 面板的前端静态文件；planet 服务器与客户端节点分别在 `master` / `node` 分支。

## 目录内容

| 路径 | 说明 |
| --- | --- |
| `index.html` | 面板入口 |
| `assets/index.171f553a.js`、`assets/index.b38debfc.css` | yacd 面板主体构建产物 |
| `assets/Config.*`、`Proxies.*`、`Connections.*`、`Rules.*`、`Logs.*` | 按页面拆分的 chunk |
| `assets/chart-lib.*`、`assets/zh.*` 等 | 流量图表库、中文语言包与公共小工具 |
| `assets/zt-enterprise.js`、`assets/zt-enterprise.css` | 企业级改版层（v5），不改动 yacd 原始产物 |
| `favicon.ico` | 站点图标 |

## 企业级改版内容

- 顶栏 ZT-Client 品牌与「注销登录」按钮（等同配置页的注销登录）
- 后端 API 配置页中文化（接口地址 / 认证密钥 / 标签）
- 概览页流量趋势图重绘（Chart.js 渐变面积、B/s 单位）
- 连接页：表格改为卡片网格，支持详情弹窗与缩放 / 自适应
- 代理页：分组卡片 + 节点选择弹窗（当前节点、延迟、关键词过滤）
- 规则页：规则集卡片（条数、更新时间、单个 / 全部更新）+ 规则卡片
- 日志页虚拟列表高度修正、各页搜索框中文占位符
- 浅色企业主题（对齐 ZT-Server 签页2）

## 使用

纯静态文件，任意静态服务器托管或挂载进容器即可，无构建步骤。

面板需后端为 Clash / Mihomo 内核的 external-controller，调用接口：`/configs`、`/proxies`、`/connections`、`/rules`、`/providers/proxies`、`/logs`、`/traffic`。首次打开在配置页填写 API 地址（示例 `http://127.0.0.1:9090`）与认证密钥（可选）。

## 注意

- 仓库内是构建产物，无源码与 sourcemap；改版逻辑集中在 `assets/zt-enterprise.js`、`assets/zt-enterprise.css`，通过 DOM 与 React Fiber 注入，yacd 升级后需重新验证
- `.dockerignore` 中 `data/`、`ZeroTierOne/.git` 为 `node` 分支遗留，本分支无对应目录
