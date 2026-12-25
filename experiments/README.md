# 实验：去皱引擎和三条路线对比（未合入正式版）

这个分支保存 2026-12-25 的去皱实验，结论见 `main` 分支的 `HANDOVER.md` 第 6 节。**不要直接合入 `main`**：

- `src/ai/iron.ts` 新去皱引擎，`src/ai/press.ts` 新增“用另一只袖子补折住的袖子”，`src/ai/photo.ts` 新增领口补缺。
- 已知严重错误：左右袖图案不同的衣服，会被误判为袖子折住，右袖图案被左袖覆盖，自动质检没有发现。
- 类型检查通过，但没有做过正式构建和完整流程测试。

## 复现

1. 把公开数据集照片放进 `dev/ph/`，把旧版 `photo.ts`、`press.ts`、`pipeline.ts`（取自 `main`）放进 `dev/old/`。
2. 把 `lab2.html` 放到项目根目录，`lab2.ts` 放到 `dev/`，运行 `npm run dev`。
3. 运行 `node experiments/scripts/sink.mjs 输出文件夹`，它负责接收测试页写出的图片。
4. 打开 `http://localhost:5310/lab2.html`，在控制台运行 `run('t-shirt_4:tee dress_4:dress', 'new')`，旧版用 `'old'`。

`scripts/q.mjs` 调用 FLUX.2 klein 4B 的公开演示（免费额度很少，只放公开照片），提示词在 `prompt.txt`。`hyb.mjs`、`hyb2.mjs` 是两轮混合方案，需要另装 `sharp`。
