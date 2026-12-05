# Paletteboard · 调色板

**一处抵达你的应用、媒体与日常。**

一个自托管的个人 NAS 导航工作台：30 个组件、8 套主题、7 种尺寸，把服务、媒体与日常收在同一块看板上。

React 19 + Vite 6 前端，Express 5 后端，单容器部署，数据以 JSON 存在本地目录，不需要数据库。

## 版本

当前版本 **v1.5.0** · [更新日志](CHANGELOG.md)

版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)：主版本号对应不兼容变更，次版本号对应新功能，修订号对应问题修复。生产环境建议固定到具体版本，而不是 `latest`：

```yaml
image: ghcr.io/chekiye/paletteboard:1.5.0   # 固定版本，升级时手动改
# image: ghcr.io/chekiye/paletteboard:latest  # 跟随最新构建
```

设置页的「关于」与工作台页脚都显示版本，`/api/health` 也提供服务端版本，反馈问题时请附版本号。

```bash
curl -s http://<你的IP>:3003/api/health
# {"ok":true,"version":"1.4.0"}
```

### 升级

```bash
# 固定版本：先把 compose 里的 image 标签改成新版本号，再
docker compose pull && docker compose up -d

# 跟随 latest：
docker compose pull && docker compose up -d
```

升级前建议备份 `data/` 目录。跨主版本升级时请先看[更新日志](CHANGELOG.md)，确认是否有需要手动处理的数据变更。

## 特性

- **分组导航**：服务 / 书签两类分组，卡片、紧凑、图标三种布局，局域网与公网双地址自动切换
- **30 个组件**：天气、日历倒计时、NAS 状态、便签待办、收藏足迹、每日一言、时钟、多彩便签、清单、快捷操作、RSS、快捷搜索、音乐播放器、下载器监控、服务健康、热搜、英语、假期、番茄钟、木鱼、纪念日、习惯、吃什么、摸鱼倒计时、计算器、Magpie 用量、每日影视、密码本、邮箱、存储健康
- **桌面萌宠**：一只可拖动到页面任意位置的萌宠，9 个动作（待机、挥手、跳跃、散步、等待、审阅…）按真实帧时长播放；右键可换宠物、调大小、切散步模式，商店里 300+ 只按需下载，默认免费装好 MooMew Coder
- **账号登录**：首次访问设置账号与密码，之后进入看板需登录；登录页跟随当前主题
- **密码本**：信封加密（scrypt 派生的 KEK 包裹随机 DEK），改密码只重新包裹 DEK，条目密文不变
- **邮箱聚合**：QQ / 163 / Gmail / 自定义 IMAP 多账号，未读与最近邮件，可直接在卡片内阅读正文
- **七种尺寸**：`1x1`、`1x2`、`2x1`、`2x2`、`2x4`、`4x4`、`1xfull`，每个组件都针对全部尺寸单独设计
- **8 套主题**：柔光、粉笔黑板、液态玻璃、玻璃·夜幕、无界沉浸、无界多彩、黑白夜间、macOS 桌面，各自带多档氛围与主色调
- **三种界面**：工作台、极简模式、macOS 桌面（Dock + 聚焦页 + 启动台）
- **全局字号**：6 档字号缩放，随偏好保存
- **乐观并发**：基于 revision 的写保护，多标签页同时编辑不会静默覆盖
- **备份与导入**：默认开启自动备份，普通保存最多每 30 分钟生成一份快照、保留最近 5 份，可在设置 → 备份与恢复中关闭；显式导入或恢复前始终会备份当前配置
- **PWA**：可添加到桌面，独立窗口运行

## 快速开始

### 用预构建镜像（推荐）

```bash
docker run -d \
  --name paletteboard \
  --restart unless-stopped \
  -p 3003:3000 \
  -v $(pwd)/data:/data \
  -e DATA_DIR=/data \
  ghcr.io/chekiye/paletteboard:latest
```

打开 `http://<你的IP>:3003`。

### 用 docker compose（推荐）

先建一个目录，把本仓库的 `docker-compose.yaml` 和 `.env.example` 放进去：

```bash
mkdir -p paletteboard && cd paletteboard
curl -O https://raw.githubusercontent.com/chekiye/paletteboard-community/main/docker-compose.yaml
curl -o .env.example https://raw.githubusercontent.com/chekiye/paletteboard-community/main/.env.example
cp .env.example .env    # 可选，不建也能跑
```

**完整的 `docker-compose.yaml` 如下**，仓库里就是这份，直接改路径即可：

```yaml
name: paletteboard

services:
  paletteboard:
    image: ghcr.io/chekiye/paletteboard:latest
    container_name: paletteboard
    restart: unless-stopped
    ports:
      - "3003:3000"                 # 左边改成你想用的端口
    environment:
      DATA_DIR: /data               # 数据目录，别改
      STORAGE_PATH: /storage        # NAS 存储挂载点，供 NAS 状态组件统计用量
      MUSIC_PATH: /music            # 音乐库路径
      # 容器内运行用户。和 ./data 属主不一致时改这里：宿主机执行 `id` 查
      # 自己的 UID/GID，例如 UID=1026、GID=100 就填 PUID=1026、PGID=100
      PUID: "1000"
      PGID: "1000"
      # HEALTH_CHECK: "off"         # 取消注释可关闭后台服务健康巡检
    volumes:
      - ./data:/data                # 数据持久化，必须保留
      - /vol1:/storage:ro           # ← 改成你的存储池路径；不用 NAS 状态组件可删
      - /path/to/music:/music:ro    # ← 改成你的音乐目录；不用音乐组件可删
      # Docker 容器列表组件需要读 docker socket（只读）
      # 不挂载则该组件不可用；挂载等于把宿主机 Docker 控制面暴露给容器，请自行权衡
      # - /var/run/docker.sock:/var/run/docker.sock:ro
```

只需要改四处：

| 位置 | 改成什么 |
|---|---|
| `ports` 的 `3003` | 你想暴露给局域网的端口 |
| `/vol1:/storage:ro` | 你的存储池根路径，例如 `/mnt/disk1`；不用 NAS 状态组件可整行删除 |
| `/path/to/music:/music:ro` | 你的音乐目录；不用音乐播放器可整行删除 |
| `PUID` / `PGID` | 容器内运行用户，默认 `1000`。`./data` 属主不是 1000 时，在宿主机执行 `id` 查自己的 UID/GID 填进去，否则启动会因无写权限报 EACCES |

然后启动：

```bash
docker compose up -d
```

打开 `http://<你的IP>:3003`，首次访问会让你设置账号和密码。

> 数据全部在 `./data` 目录里（`data.json`、`auth.json`、`vault.json`、`mail-accounts.json`、备份、图标、壁纸）。
> 迁移或备份只需拷贝这个目录。**`data/` 里有凭据，不要提交到 Git 仓库。**

### 最小可用配置

只想先跑起来看看，不需要任何 NAS 组件，用这份就够：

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

## 环境变量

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

## 可选挂载

部分组件依赖宿主机的额外信息，不挂载也能正常运行，只是对应组件不可用：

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

## 数据与备份

所有状态都在 `DATA_DIR/data.json` 里，服务端每次写入都会：

1. 先写临时文件再 `rename`，避免半截文件
2. 默认开启自动备份：普通保存最多每 30 分钟生成一份快照，保留最近 5 份到 `DATA_DIR/backups/`；可在设置 → 备份与恢复中关闭。显式导入或恢复前始终会备份当前配置
3. 用 `revision` 做乐观并发控制，冲突返回 `409`

`data.json` 建议纳入你自己的备份计划。`/api/export` 可导出完整配置，`/api/import` 可导入任意历史备份（会自动对齐 revision）。

## 安全说明

- **账号登录**：首次访问需设置账号与密码，之后所有 API（除登录相关）都要求会话。会话令牌只存在服务端内存，容器重启后需要重新登录。
- **密码本加密**：`vault.json` 用信封加密保存。密码经 scrypt 派生 KEK，KEK 只包裹一个随机 DEK，条目由 DEK 以 AES-256-GCM 加密，AAD 绑定 `id:version` 防止密文在条目间搬运。改密码只重新包裹 DEK，不会重新加密全部条目。
- **忘记密码 = 密码本不可恢复**：派生密钥只存在于内存，没有找回入口，也没有后门。
- **登录限速**：连续失败后按 1/2/4/8… 秒指数退避，上限 30 秒，避免离线爆破。
- **凭据分离**：下载器 / Magpie 凭据在 `private-integrations.json`，邮箱授权码在 `mail-accounts.json`，权限均为 `0600`，都不进 `data.json`、不随 `/api/export` 导出、不进浏览器草稿。
- **邮件正文消毒**：服务端用 sanitize-html 剥掉脚本、iframe、表单、`javascript:` 与 `data:` 链接，前端再用不含 `allow-same-origin` 的 sandbox iframe 承载。
- **邮件主机校验**：自定义 IMAP 服务器必须是域名且只能解析到公网地址，防止把组件当成内网探测工具。
- 挂载 `docker.sock` 会让容器具备查询宿主机 Docker 的能力，请自行评估。挂载时务必用 `:ro`。
- 图标抓取会访问你填写的地址，SVG 图标会做安全过滤，但仍建议只填入可信来源。
- 仍建议放在带认证的反向代理后面再暴露到公网，登录页之外没有额外的 WAF 或速率限制。

## 反馈

- **Bug / 功能建议**：[提 Issue](https://github.com/chekiye/paletteboard-community/issues)。版本号、浏览器、截图、复现步骤都是有效信息，附上修得更快——设置 → 关于可一键复制版本号
- **分享配置**：主题配色、分组布局、组件组合，欢迎开 Issue 附上 `/api/export` 导出的 JSON（注意先去掉个人数据与凭据）

## 已知限制

- 天气、热搜、每日英语、影视等组件依赖外部网络，NAS 无法直连时需要配代理
- 服务健康巡检为串行轮询，服务很多时首轮结果会分批返回
- 只做单用户场景，没有多租户与权限模型

## 许可证

本项目以 [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0/) 附加分发条款授权，全文见 [LICENSE.md](LICENSE.md)：允许个人非商业使用、修改与自托管；不允许商业使用与再分发，也不允许将本项目用于 AI 模型训练。

---

如果你在用调色板，欢迎开个 Issue 打个招呼：部署在哪、用了哪些组件——这对接下来做什么很有帮助。
