---
name: zt-planet-reconfig
description: 快速修改本仓库 ZeroTier Planet 的服务端口 ZT_PORT 与构建镜像名，并同步 Dockerfile、compose.yaml、build.sh、README 保持一致。当用户要求更换 Planet 端口、镜像名或镜像仓库地址时使用；不处理管理界面端口 API_PORT、账户密码或公网 IP。
---

# Planet 端口与镜像名速改

用户克隆本仓库后通常要把 Planet 端口和镜像名换成自己的。按下方映射修改，保证各处一致；只改用户要求的部分。

## 先确认

- 新端口（1–65535，TCP/UDP 同号）和/或新镜像仓库名（如 `registry.example.com/zt/server`）。用户没给就问，不要猜。
- 镜像 tag 保持 `:$(date +%s)` 秒级时间戳规则，不要改成 `latest`。

## 修改映射

Planet 端口 `ZT_PORT`（默认 `24748`）：

- `Dockerfile`：最终阶段 `ENV ZT_PORT=...`
- `compose.yaml`：`ports` 的 tcp/udp 两行（宿主与容器端口一致）+ `environment.ZT_PORT`
- `README.md`：端口描述与防火墙放行条目

镜像名（默认 `harbor.workspace.net/base/vpn/zt-server`）：

- `build.sh`：`IMAGE="<仓库名>:$(date +%s)"`，只替换仓库名部分
- `compose.yaml`：`image:` 行。改完 `build.sh` 后执行一次 `./build.sh` 会自动写回新 tag；不重新构建时手动同步为已有镜像的 tag
- `README.md`：镜像名描述

`patch/entrypoint.sh` 从环境变量读取端口，无需改动。

## 校验

- `git grep -n '<旧端口或旧镜像名>'` 确认无残留。
- 只改镜像名且镜像已构建过时，可 `docker tag <旧> <新>` 后同步 compose，无需重建。

## 必须告知用户的后果

- 端口在首次初始化时写入 planet 文件（stableEndpoints）和 `data/zerotier/config/zerotier-one.port`。`data/zerotier/` 非空时改端口不会生效，也不会重新生成 planet：需先备份、清空 data 重新初始化，并向客户端重新分发新的 planet 文件。
- 防火墙/安全组需放行新端口的 TCP 与 UDP。
- 改完执行 `./build.sh && docker compose up -d`；compose 不含 build，日常启动不会触发构建。
