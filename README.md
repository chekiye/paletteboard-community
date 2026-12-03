# Paletteboard · 调色板社区

**调色板**（Paletteboard）的公开社区仓库——一处抵达你的应用、媒体与日常的自托管 NAS 导航工作台。

主项目源码不在此处，这个仓库只做三件事：

1. **部署文档**：镜像拉取、compose 配置、环境变量、挂载说明、数据与备份、安全说明
2. **反馈入口**：Bug 反馈与功能建议都提到这里，请附上版本号
3. **分享区**：主题、分组模板、组件配置的分享（后续开放）

## 部署

### 用 docker compose（推荐）

```yaml
name: paletteboard

services:
  paletteboard:
    image: ghcr.io/chekiye/paletteboard:latest   # 生产建议固定到具体版本号
    container_name: paletteboard
    restart: unless-stopped
    ports:
      - "3003:3000"                 # 左边改成你想用的端口
    environment:
      DATA_DIR: /data                # 数据目录，别改
      STORAGE_PATH: /storage        # NAS 存储挂载点，供 NAS 状态组件统计用量
      MUSIC_PATH: /music            # 音乐库路径
      # 容器内运行用户。和 ./data 属主不一致时改这里：宿主机执行 `id` 查
      # 自己的 UID/GID，例如 UID=1026、GID=100 就填 PUID=1026、PGID=100
      PUID: "1000"
      PGID: "1000"
    volumes:
      - ./data:/data                # 数据持久化，必须保留
      - /vol1:/storage:ro           # ← 改成你的存储池路径；不用 NAS 状态组件可删
      - /path/to/music:/music:ro    # ← 改成你的音乐目录；不用音乐组件可删
```

```bash
docker compose up -d
```

打开 `http://<你的IP>:3003`，首次访问会让你设置账号和密码。

只想先跑起来看看，不需要任何 NAS 组件：

```yaml
services:
  paletteboard:
    image: ghcr.io/chekiye/paletteboard:latest
    container_name: paletteboard
    restart: unless-stopped
    ports:
      - "3003:3000"
    volumes:
      - ./data:/data
```

### 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3000` | 服务监听端口 |
| `PUID` / `PGID` | `1000` / `1000` | 容器内运行用户，入口脚本按它修正 `/data` 权限后降权 |
| `DATA_DIR` | `./data` | 数据目录，存放 `data.json`、`auth.json`、`vault.json`、`mail-accounts.json`、备份、图标、壁纸、萌宠 |
| `STORAGE_PATH` | `/vol1` | NAS 存储挂载点，供 NAS 状态组件统计磁盘用量 |
| `MUSIC_PATH` | `/music` | 音乐库路径 |
| `MUSIC_TITLE` | `音乐` | 音乐库显示名称 |
| `HEALTH_CHECK` | 开启 | 设为 `off` 关闭后台服务健康巡检 |
| `OPEN_METEO_URL` | open-meteo 公共接口 | 天气数据源 |
| `GEOCODING_URL` | photon.komoot.io | 城市地理编码服务 |

### 可选挂载

| 组件 | 需要 | 说明 |
|---|---|---|
| Docker 容器列表 | `/var/run/docker.sock:ro` | 只读查询容器状态与端口；不挂载则无法列出容器 |
| NAS 状态 | `STORAGE_PATH` 指向的存储池 | 统计磁盘总量与用量 |
| 音乐播放器 | `MUSIC_PATH` 指向的目录 | 只读扫描音频文件 |
| 下载器监控 | 局域网内 qBittorrent / Transmission | 在组件设置里填 WebUI 地址 |
| 每日影视 | TMDB 可达 | 网络受限时可在设置里填代理地址 |
| Magpie 用量 | 局域网内 Magpie 实例 | 在组件设置里填地址 |
| 邮箱 | 服务商 IMAP 可达 | QQ/163 需开 IMAP 并生成授权码；Gmail 在国内需在账号设置里填代理 |
| 存储健康 | 无 | 零权限读取 `/sys` 与 `/proc`：eMMC 寿命、EOL 预警、写入量直接可读。NVMe/SATA 的磨损百分比需要 smartctl，镜像刻意不内置，组件会说明哪些指标读不到 |

## 反馈

- **Bug / 功能建议**：[提 Issue](https://github.com/chekiye/paletteboard-community/issues)，请附上版本号（设置 → 关于，或 `curl http://<你的IP>:3003/api/health`）
- [更新日志](CHANGELOG.md)
- 问题描述得越具体，修得越快：版本号、浏览器、截图、复现步骤都是有效信息

## 版本

当前版本 **v1.3.0** · [更新日志](CHANGELOG.md)

版本号遵循语义化版本。生产环境建议固定到具体版本，而不是 `latest`：

```bash
# 固定版本：先把 compose 里的 image 标签改成新版本号，再
docker compose pull && docker compose up -d
```

升级前建议备份 `data/` 目录——所有状态（配置、凭据、备份、图标、壁纸）都在里面。

## 关于源码

Paletteboard 以**编译产物**（Docker 镜像）形式发布，源码不再公开。v1.2.3 及之前的版本曾以 MIT 发布，仍可从该版本的发布记录获取；**v1.3.0 起的发行版采用 [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0/) 许可**：允许个人非商业使用、修改与自托管，不允许商业使用与再分发。

如果你在用 Paletteboard，欢迎开个 Issue 打个招呼，说说你把它部署在哪、用哪些组件——这对决定接下来做什么很有帮助。
