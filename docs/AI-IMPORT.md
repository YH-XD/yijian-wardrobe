# Gemini 修图和 Google Drive 读取

## 用户怎么用
1. “添加衣服”有两个选择：**直接拍照**，或 **Gemini 修图**。
2. 选 Gemini：先按“1. 打开 Gemini 修图”，**先点输入框旁边的“任务”，再上传衣服**（用“对话”会存两份），在 Gemini 修好、确认满意并存起来。
3. 回到衣见，按“2. 从 Google Drive 读取”，登录 Google。衣见自动找到主文件夹，列出新衣服；已经有的自动跳过。
4. 每件的分类可以点一下修改。认不出的标明“请选分类”，选好才可以放进衣橱。按“放进衣橱”才会保存。

找到不止一个同名主文件夹时，列出建立时间给用户选一次并记住（每个人的衣橱各记各的）。自动找不到时，可以在“其他方式”贴文件夹链接。没有 Client ID 时，可以用资料表（CSV）加图片。

## 规则
- **固定名称只写在 `src/logic/drive-names.ts`**，和 Gemini 助手约定好，不能改；用普通短横 `-`。早期用长横线 `—` 的文件夹仍然读得到。
- 只读取。不写入、不移动、不删除。登录凭证只放在内存，离开页面就清掉。
- 不读 `13 - My Outfits`、`14 - My Avatar`、`15 - Virtual Try-On`。
- 修好的图和原图都原样保存，一个字节都不改。一件有问题只影响它自己。
- 同名又同内容的图片只用一张；同一件记了两行也只放一次。同名但内容不同，才请用户处理。
- Client ID 写在 `src/logic/site-config.ts`，可以公开。Client Secret 不需要，绝对不能放进代码。申请步骤和 Google 的限制见 [GOOGLE-CLIENT-ID.md](GOOGLE-CLIENT-ID.md)。
- 不要提交私人 Drive 链接、用户照片或资料表。

## 分类对应
Gemini 的 61 种款式，58 种会自动对上，见 `tests/types61.test.mjs`。Visor、Bracelet、Ring 没有合适的类型，由用户自己选。Hoodie 在 Gemini 属于 Outerwear，在衣见属于上衣，只有它可以跨分类。

## 测试
- `node --test "tests/*.test.mjs"`
- 先 `npm run build`，再 `node tests/browser/run.mjs drive <输出文件夹>`，还有 `files` 和 `upgrade <输出文件夹> <旧版 dist>`。用本机的 Edge 或 Chrome，Google 是假的。
- 手机同一个 Wi-Fi 测试：`npm run build` 后 `npm run phone`。这种网址不能登录 Google，Drive 读取要在电脑的 `http://localhost:5310` 测。

## 限制
透明检查不代表衣服和原图一样，存之前要自己比对。贴图试穿和 3D 都是近似效果。
