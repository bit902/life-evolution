# 人生进化系统 · Life Evolution

iPhone 优先的 RPG 风格个人成长 PWA。第二阶段代码已加入邮箱 + 密码账号、Cloudflare D1 数据接口、自动云同步和加密 GitHub 备份任务。

## 账号与数据

- 一个邮箱只能注册一个账号；邮箱会去除首尾空格并统一转小写。
- 密码长度 10–128 位，使用 PBKDF2-SHA-256（310,000 次迭代）加盐哈希保存，不保存明文密码。
- 登录令牌随机生成，数据库只保存令牌 SHA-256 摘要；登录失败有基于邮箱和 IP 的短时限制。
- 用户数据按 user_id 隔离，单次同步最大 256 KB。
- 首次注册/登录时，如果云端没有数据，会把本机现有数据迁移上云；云端已有数据则恢复云端版本。
- 本机每次保存后自动触发云端同步。
- 不发送邮箱验证码、不要求购买邮件服务。邮箱尚未验证；当前版本没有密码找回功能，请保管好密码。
- Cloudflare 免费额度有限；只要不超出免费额度即可零新增费用，但不承诺无限量永久免费。

## Cloudflare 部署

1. 在 Cloudflare 创建 D1 数据库，名称为 `life-evolution-db`。
2. 在 D1 控制台执行 `schema.sql` 中的 SQL。
3. 把 D1 数据库 ID 填入 `wrangler.jsonc` 的 `d1_databases[0].database_id`，替换占位文本 `REPLACE_WITH_D1_DATABASE_ID`。
4. 将 GitHub 仓库连接到 Cloudflare Workers Builds，部署命令使用 `npx wrangler deploy`。
5. 确认 Worker 绑定名称为 `DB`（D1）和 `ASSETS`（静态资源）。

## GitHub 加密备份

- Worker 每天 UTC 03:00 运行一次自动备份。
- 在 Cloudflare Worker Settings → Variables and Secrets 添加 `GITHUB_TOKEN` 和 `BACKUP_KEY` 两个 Secret。
- `GITHUB_TOKEN` 只需对 `bit902/life-evolution` 私有仓库授予 Contents: Read and write 权限。
- `BACKUP_KEY` 使用随机高强度秘密，建议至少 32 字节；只保存在 Cloudflare Secret，不写入代码或仓库。
- 备份把账号邮箱、PBKDF2 密码验证摘要和个人数据打包后使用 AES-256-GCM 加密，再更新私有仓库 `backups/life-evolution.enc.json`。
- 未配置两个 Secret 时会跳过备份；归档按 UTF-8 实际字节数限制为 700 KB，预留 AES-GCM 与 Base64 编码空间，超过限制会停止备份并写入 Worker 日志；写入后会重新读取 GitHub 文件 SHA 核验是否真正落盘，核验失败会触发自动重试，最多 3 次。

## 上线前注意

- 代码已提交，但账号功能要等 D1 创建、数据库 ID 填入并成功部署 Worker 后才能使用。
- 登录邮箱不做所有权验证，密码丢失目前无法自助找回。
- 第一次注册前，建议先从旧 App 导出 JSON 备份。
- 不要把 GitHub token 或备份密钥写入仓库。

## 测试

- GitHub Actions 会检查 app.js、auth.js、worker.js 语法，运行加密备份写入与 SHA 核验测试，并运行 Playwright 浏览器测试。
- 浏览器测试使用模拟 API；Cloudflare D1 注册、登录、跨设备同步和定时备份仍需部署后实测。

### 真实成长追踪
- 成长追踪独立页面：记录体重/腰围、学习时长与内容、社交行动、资产与负债快照。
- 自动汇总近 7 天训练、任务、习惯、学习和社交行动，并展示最近成长记录。
- 新字段兼容旧版数据；所有记录沿用账号隔离、自动保存、云同步、导出与恢复机制。

### 月度复盘与趋势
- 成长页按自然月汇总学习时长、训练、社交行动与已完成任务，并与上月比较。
- 展示近 6 个月学习时长和训练次数趋势，以及五维可观察行动记录。
- 趋势只反映已有记录，不将记录数量伪装成能力评分。

### 五维成长分析引擎
- 以滚动 30 天行动数据计算五维行动指数，数据不足时显示待积累。
- 对比前一个 30 天周期，识别无近期记录或明显回落，并给出一项最小可执行建议。
- 指数反映可观察行动量，不是能力、健康或财富表现的结论。

- 五维分析给出的最小行动可一键加入今日任务，避免建议停留在文字层面。

- 目标管理：年度、季度、每周目标，支持进度更新、完成归档和基于截止日期的自动调整建议；旧数据自动兼容。
