# zt-node

ZeroTier 客户端节点容器，本地源码构建，Docker Compose 运行。

仅客户端：不含控制器、不生成 planet、不含 ztncui 管理界面。planet 与网络由 master 分支的服务器提供。

## 构建与运行

仓库需包含 `ZeroTierOne/` 源码目录（1.16.2）。

```bash
./build.sh            # 首次或需要新镜像时：构建并把新 tag 写回 compose.yaml
docker compose up -d  # 日常启动，永不触发构建
docker compose down   # 停止
```

镜像：`harbor.workspace.net/base/vpn/zt-node:<秒级时间戳>`。本地没有对应镜像时 `up -d` 会尝试从 harbor 拉取，请先执行 `./build.sh`。

## 接入自建 planet

1. 把 master 服务器上的 planet 文件放到本机数据目录（启动前）：

```bash
mkdir -p ./data/zerotier/one
scp user@master:.../data/zerotier/dist/planet ./data/zerotier/one/planet
```

2. 启动容器后取节点地址，并在 master 的管理界面中授权该节点：

```bash
docker exec zt-node zerotier-cli info
docker exec zt-node zerotier-cli join <网络ID>
docker exec zt-node zerotier-cli listnetworks
```

## 数据

`./data/zerotier/one` 挂载为容器内 `/var/lib/zerotier-one`，保存节点身份（`identity.*`）、planet、已加入网络等，删除后节点地址会变。

需要调整中继等参数时，可在宿主机创建 `./data/zerotier/one/local.conf`，`zerotier-one` 检测到变化会自动重载：

```json
{
    "settings": {
        "primaryPort": 30272,
        "secondaryPort": 31272,
        "tertiaryPort": 32272,
        "bind": [ "0.0.0.0" ],
        "forceTcpRelay": false,
        "allowTcpFallbackRelay": true
    }
}
```

内容必须是合法 JSON，否则 `zerotier-one` 启动时会直接退出。

## 网卡 MTU

容器启动后 `entrypoint.sh` 会在后台每 5 秒把 `/sys/class/net/zt*`（加入网络时新建的 zt 网卡）的 MTU 设为 1280，控制器下发的 MTU 会被覆盖。改值需修改 `entrypoint.sh` 顶部的 `MTU=` 并重新执行 `./build.sh`。

其他成员仍按网络自身的 MTU 发包，对端发来的超大包可能被丢弃；需要完全一致时请在 master 控制器上把该网络的 MTU 也设为 1280。

## 注意事项

- 容器需要 `NET_ADMIN` 能力与 `/dev/net/tun` 设备（compose 已配置），宿主内核需支持 tun
- 不发布任何端口，无需放行防火墙；节点主动向 planet 发起 UDP 连接
- compose 使用 host 网络模式：zt* 网卡直接建在宿主机网络命名空间，ZeroTier 网络内其他成员可按网络授权访问宿主机上的服务
- 升级或迁移前备份整个 `data/zerotier/one/`

## k3s 部署

`k8s/zt-node.yaml` 是与 compose 等价的 k8s 清单（local 存储，hostPath 落在节点本地），与 compose 互不影响，二选一使用。

部署前必须按实际情况修改：

- `metadata.namespace`：清单不创建 Namespace，部署时改成已存在的目标命名空间
- `image`：与 `./build.sh` 构建出的 tag 保持一致
- 多节点集群取消 `nodeSelector` 注释，把 Pod 固定到同一节点

节点本地数据目录为 `/opt/docker-zerotier-planet/data/zerotier/one`，planet 文件同样在启动前放到该目录。

Pod 未开启 hostNetwork：zt* 网卡建在 Pod 自己的网络命名空间内，其他成员可访问 Pod 内服务，但访问不到节点上的服务。

```bash
kubectl apply -f k8s/zt-node.yaml
kubectl -n <命名空间> exec deploy/zt-node -- zerotier-cli info
kubectl -n <命名空间> exec deploy/zt-node -- zerotier-cli join <网络ID>
```
