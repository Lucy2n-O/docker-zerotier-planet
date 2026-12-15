# planet

自建 ZeroTier Planet 根服务器 + ztncui 网络管理界面，本地源码构建，Docker Compose 运行。

基于 [xubiaolin/docker-zerotier-planet](https://github.com/xubiaolin/docker-zerotier-planet) 定制。

## 主要定制(建议生产环境找AI读skills技能修改Planet端口和镜像名称)

- Alpine 3.24，apk 使用中科大源
- ZeroTierOne 1.16.2 本地源码构建（`ZeroTierOne/`，[zerotier/ZeroTierOne](https://github.com/zerotier/ZeroTierOne)），`ZT_NONFREE=1` 启用控制器
- ztncui 本地源码构建（`ztncui/`，[key-networks/ztncui](https://github.com/key-networks/ztncui) master）
- Planet 端口 `24748`（TCP/UDP），管理界面端口 `28443`
- 公网 IPv4 在 `.env` 中配置（不入库），IPv6 禁用
- 管理账户与密码在 `.env` 中配置（不入库）
- 文件服务（原 3000 端口）已禁用，planet 文件手动拷贝
- 镜像：`harbor.workspace.net/base/vpn/zt-server:<秒级时间戳>`

## 构建与运行

构建与运行分离，仓库需包含 `ZeroTierOne/` 与 `ztncui/` 源码目录。

首次使用先 `cp .env.example .env`，填入服务器公网 IPv4 与管理账户密码。

```bash
./build.sh            # 首次或需要新镜像时：构建并把新 tag 写回 compose.yaml
docker compose up -d  # 日常启动，永不触发构建
docker compose down   # 停止
```

本地没有对应镜像时 `up -d` 会尝试从 harbor 拉取，请先执行 `./build.sh`。

## 数据与 planet 文件

运行数据持久化在 `./data/zerotier/`（已 gitignore）：

| 目录 | 内容 |
| --- | --- |
| `dist/` | planet 与 moon 文件 |
| `one/` | 节点身份、密钥与网络数据 |
| `ztncui/` | 管理界面账户与网络配置 |
| `config/` | 端口与 IP 记录 |

初始化仅在数据目录为空时执行；修改环境变量后重启不会重新生成 planet。

分发 planet 到客户端（Linux 示例）：

```bash
scp ./data/zerotier/dist/planet user@client:/var/lib/zerotier-one/planet
# 随后重启客户端 ZeroTier 服务
```

Windows 客户端路径：`C:\ProgramData\ZeroTier\One\planet`。

## 节点配置（local.conf）

容器跑起来后可在宿主机创建 `./data/zerotier/one/local.conf`（容器内 `/var/lib/zerotier-one/local.conf`），`zerotier-one` 检测到文件变化会自动重载，无需重启：

```json
{
    "settings": {
        "bind": [ "0.0.0.0" ],
        "forceTcpRelay": false,
        "allowTcpFallbackRelay": true
    }
}
```

`bind` 为监听的地址（`0.0.0.0` 即通配），`forceTcpRelay` 是否强制走 TCP 中继，`allowTcpFallbackRelay` 是否允许 TCP 回退中继。内容必须是合法 JSON，否则 `zerotier-one` 启动时会直接退出。

## 管理界面

`http://<公网IPv4>:28443`，账户密码即 `.env` 中配置的值。

登录后：创建网络 → 在网络页面勾选授权接入设备。

![登录页](docs/login.png)

## 注意事项

- 防火墙/安全组需放行 `24748/tcp`、`24748/udp`、`28443/tcp`
- ZeroTier 1.16 起控制器为商业 source-available 许可（`nonfree/`），个人使用无碍，商业托管受限
- 升级或迁移前备份整个 `data/zerotier/`
