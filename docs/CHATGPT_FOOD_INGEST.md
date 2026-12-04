# ChatGPT → 筑：AI 饮食自动录入接入说明

## 已加入的能力

- 「我的」页面生成两把独立的 256-bit 密钥：设备密钥仅保存在本机；ChatGPT 写入密钥只显示一次。数据库只保存两把密钥的 SHA-256 摘要。\n- 写入密钥只有新增记录权限；设备密钥只有读取和确认收件箱权限。重新生成会撤销两把旧密钥。
- ChatGPT Action 使用 Bearer 密钥调用 `POST /api/food-ingest`。
- Worker 将记录放入 D1 收件箱；「筑」在页面打开时每 30 秒拉取一次。
- 成功写入本机 `localStorage` 后确认收件箱，按记录 ID 去重，避免重复增加蛋白质。
- 重新生成密钥会撤销旧密钥。
- 收件箱仅接受结构化营养记录，不会向外暴露用户其他数据。

## 部署前步骤

1. 在 Cloudflare D1 控制台对现有 `life-evolution-db` 执行更新后的 `schema.sql`（可重复执行，使用 `IF NOT EXISTS`）。
2. 合并此分支并部署 Worker。不要另建 Worker 或网站。
3. 打开部署后的「筑」→「我的」→「AI 饮食自动录入」→「生成 / 更新连接密钥」。
4. 立即复制 ChatGPT 写入密钥。设备密钥自动保存在本机；写入密钥只显示一次，丢失后重新生成即可。不要贴到公开仓库、聊天记录或截图。
5. 在 ChatGPT 的 GPT 编辑器中创建一个 Action，导入 `docs/chatgpt-food-ingest.openapi.yaml`，将 server URL 替换为当前 Worker 域名，并将 Authentication 设为 Bearer API Key，粘贴 ChatGPT 写入密钥。
6. 在 Action 指令中要求：用户发送饮食后，先估算并展示食物、热量、蛋白质、碳水、脂肪；得到用户明确“记录/写入”指令后调用 `addFoodEntry`；为每条记录生成唯一 idempotencyKey；不得伪造精确营养值，估算值需标注。

## API 示例

```json
{
  "idempotencyKey": "2026-12-04-breakfast-01",
  "entry": {
    "date": "2026-12-04",
    "meal": "早餐",
    "foods": [
      { "name": "鸡蛋", "quantity": "2个" },
      { "name": "饺子", "quantity": "6个" }
    ],
    "calories_kcal": 440,
    "protein_g": 27,
    "carbs_g": 45,
    "fat_g": 16,
    "notes": "估算值；饺子馅料和大小会影响结果"
  }
}
```

## 重要限制

- 这不是直接改写 iPhone 的 localStorage：ChatGPT 把记录放入云端收件箱，必须打开「筑」并联网，页面才会自动同步到本机。
- 本功能需要先执行 D1 schema 迁移并部署 Worker；仅提交 GitHub 代码不会自动上线。
- 当前 OpenAPI 文件用于创建 ChatGPT Action。Action 创建、密钥配置和使用需由用户在 ChatGPT GPT 编辑器完成；普通聊天窗口不会因为仓库代码提交而自动获得该 Action。
- 不要把饮食接入密钥与账号密码、GitHub Token 或 Cloudflare Secret 混用。
