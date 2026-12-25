# 申请 Google Client ID（只做一次，在电脑上做）

全程免费。**任何一步要你填信用卡、开通账单或付款，就停下来，不要填。**
Google 的画面偶尔会改名字，找不到按钮时先停下来问。

1. 打开 https://console.cloud.google.com/ ，用你存衣服的 Google 账号登录。第一次会请你同意条款。
2. 点最上面的项目名称，选 **New project（新建项目）**，名字填 `yijian`，按 **Create（创建）**。完成后确认上面显示的是 `yijian`。
3. 打开 https://console.cloud.google.com/apis/library/drive.googleapis.com ，按 **Enable（启用）**。
4. 打开 https://console.cloud.google.com/auth/overview ，按 **Get started（开始）**：
   - App name 填 `衣见`，User support email 选你自己的邮箱。
   - Audience（受众）选 **External（外部）**。不要选 Personal：选了以后不能改，别人就不能用。
   - Contact information 填你自己的邮箱，同意条款，按 **Create**。
5. 左边点 **Audience**，在 **Test users（测试用户）** 按 **Add users**，填你自己的 Google 邮箱，按 **Save**。Publishing status 保持 **Testing**，不要按 Publish。
6. 左边点 **Data Access**，按 **Add or remove scopes**，找 `https://www.googleapis.com/auth/drive.readonly`，打勾，按 **Update**，再按 **Save**。
7. 左边点 **Clients**，按 **Create client**：
   - Application type 选 **Web application**，名字填 `衣见网站`。
   - 在 **Authorized JavaScript origins** 按 **Add URI**，加这两行，结尾不要有 `/`：
     - `https://yh-xd.github.io`
     - `http://localhost:5310`
   - Authorized redirect URIs 留空，按 **Create**。
8. 复制 **Client ID**，它的结尾是 `.apps.googleusercontent.com`。把它填进 `src/logic/site-config.ts`。

**Client Secret 不需要。不要复制、不要传给任何人，也绝对不能放进代码。** 新设置有时要等几分钟才生效。

## 登录时会看到的画面

Google 会显示“Google 还没有验证这个应用”。这是测试阶段的正常提醒，确认名字是“衣见”后按“继续”，再允许“查看 Drive 文件”。

## 要知道的限制

- 测试阶段最多 100 个测试用户，每个人都要先由你加进名单；同意七天后会过期，要再同意一次。
- `drive.readonly` 是 Google 的受限权限，Google 的画面会写“查看你 Drive 里所有的文件”。衣见的代码只列出衣见主文件夹、衣服子文件夹和资料表。
- 要开放给所有人用，必须先通过 Google 审核，可能有费用。在那之前不要公开推广这个功能。
