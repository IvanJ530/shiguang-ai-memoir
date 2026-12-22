# 人生日记网站（本地版）

把长辈的讲述整理成家庭回忆录。界面照演示视频复刻，后端跑在自己的电脑上。

## 启动

Windows 双击 `start.bat`，其他系统运行 `node server.js`，然后打开 http://localhost:8787 。

安装 Node.js、申请 Gemini 密钥、设置 ngrok 和口令的步骤，都在[仓库首页的 README](../README.md)。

## 文件

- `server.js`：后端，只用 Node.js 自带模块，不用安装依赖
- `web/`：网页。`js/data.js` 是话题和样书文字，`js/media.js` 是录音和采访，`js/app.js` 是页面和操作；`compare.html` 用来比较本地模型和 Gemini 的听写
- `data/`：讲述内容（`state.json`）和录音（`audio/`），启动后自动生成，不进 Git，请自行备份
- `config.env`：密钥，不进 Git

## 现在能做的

- 说一段停下来，由本地模型或 Gemini 转成文字，再由 Gemini 追问；讲完由 Gemini 整理成稿，本人确认才收进书里
- 几台设备打开同一个网址，看到的是同一份内容
- 没填密钥时可以用文字讲述，其余功能照常

## 限制

- 所有人共用一份内容，没有分账号，只适合自己测试
- 免费版 Gemini 常常繁忙，会自动换模型；内容可能被谷歌用于改进产品，不要用真实客户的资料
- 插图从演示视频截取，再用 AI 放大；样书第 2 到 8 篇正文是占位文字
- 字体：思源宋体，按 OFL 许可使用（见 `web/fonts/OFL-LICENSE.txt`）
