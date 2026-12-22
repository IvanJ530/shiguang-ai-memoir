# 拾光 AI 回忆录 · 人生日记

长辈慢慢讲，AI 帮忙记录、追问、整理成故事，本人确认后收进一本家庭回忆录，可以翻开读，也可以点开听。

网站在 [`人生日记网站`](人生日记网站) 文件夹里，跑在自己的电脑上：网页是 HTML、CSS 和 JavaScript，后端是一个 Node.js 文件，**不用安装任何依赖包**。

![首页的湖边插画](人生日记网站/web/img/lake.jpg)

## 快速开始

需要准备：

| 需要什么 | 用来做什么 | 必须吗 |
| --- | --- | --- |
| [Node.js](https://nodejs.org) LTS | 运行网站。要走代理的话，版本不低于 22.21 | 必须 |
| Gemini 密钥 | 语音转文字、追问、整理成稿 | 不填也能打开，用文字讲述 |
| ngrok 账号 | 让别人从外网打开 | 只在本机用就不需要 |

**1. 下载代码**

```bash
git clone https://github.com/IvanJ530/shiguang-ai-memoir.git
```

没有装 Git，就在仓库页面点 **Code → Download ZIP**，再解压。

**2. 启动**

- **Windows**：打开 `人生日记网站` 文件夹，双击 `start.bat`。第一次启动会自动生成设置文件 `config.env`，并打开浏览器。
- **Mac / Linux**：

  ```bash
  cd shiguang-ai-memoir/人生日记网站
  cp config.example.env config.env
  node server.js
  ```

**3. 打开** http://localhost:8787

黑色窗口（终端）要一直开着，关掉网站就停了。

**4. 填上自己的 Gemini 密钥**，见下一节。改完 `config.env` 要关掉窗口重新启动才生效。

## 设置 Gemini 密钥

1. 登录 [Google AI Studio 的 API Keys 页面](https://aistudio.google.com/apikey)，第一次用要先同意条款。
2. 新账号通常已经有一个默认密钥；没有就点 **Create API key** 新建。
3. 复制密钥，用记事本打开 `人生日记网站/config.env`，粘贴到等号后面：

   ```ini
   GEMINI_API_KEY=把你的密钥粘贴在这里
   ```

4. 保存，重新启动。窗口里出现“Gemini 已连通”就好了。

**在中国大陆使用：** Google 没有在中国大陆和香港开放 Gemini API（见[开放地区](https://ai.google.dev/gemini-api/docs/available-regions)），直接连接会失败。如果你有合规可用的代理，出口要在开放地区，再把它在本机的地址填到 `PROXY`，例如 `PROXY=http://127.0.0.1:7890`，端口以你的代理软件为准。

免费额度有限，也常常繁忙，网站会自动换备用模型再试。免费版的内容可能被谷歌用于改进产品，**请不要放真实客户的录音和资料**。

## 用本地模型转文字（可选）

不接本地模型，录音由 Gemini 听；接了以后，录音在自己的电脑上转成文字，**只有文字发给 Gemini** 追问和成稿。本地模型没启动或出错时，会自动换回 Gemini 听录音。

网站需要一个跑在本机的转写接口（这个仓库里不带），满足两条就能接：

- `GET /health`：准备好了就返回 200
- `POST /transcribe?language=Chinese`：请求体是音频文件，返回 JSON，例如 `{"text":"转好的文字","audio_seconds":30,"seconds":3.5,"truncated":false}`

我们用的是 [Qwen3-ASR 1.7B](https://huggingface.co/Qwen/Qwen3-ASR-1.7B-hf)，在 8GB 显存的 NVIDIA 显卡上约占 4 到 5GB。接口启动后，在 `config.env` 里填：

```ini
ASR_URL=http://127.0.0.1:8790
```

**比较谁听得准：** 打开 http://localhost:8787/compare.html ，现录、上传或选一段录音，本地模型和 Gemini 会各听一遍。写上原话，还能算出各错了多少字。这一步会把录音发给 Gemini。

## 让别人从外网打开（可选）

1. 注册 [ngrok](https://dashboard.ngrok.com/signup)。
2. [下载 ngrok](https://ngrok.com/download)。Windows 可以从 Microsoft Store 安装，也可以把压缩包里的 `ngrok.exe` 放进 `人生日记网站` 文件夹。
3. 在 [Your Authtoken](https://dashboard.ngrok.com/get-started/your-authtoken) 页面复制 authtoken，在 [Domains](https://dashboard.ngrok.com/domains) 页面找到分给你的免费网址。两样要来自**同一个账号**。
4. 填进 `config.env`：

   ```ini
   NGROK_URL=https://你的网址.ngrok-free.dev
   NGROK_AUTHTOKEN=你的authtoken
   ```

5. 重新启动，窗口里会显示外网地址。

外网打开时要不要口令，由 `ACCESS_CODE` 决定：

| 写法 | 效果 |
| --- | --- |
| `ACCESS_CODE=` | 自动生成一个 8 位数字口令，显示在启动窗口里 |
| `ACCESS_CODE=你定的口令` | 用你定的口令 |
| `ACCESS_CODE=off` | 不要口令。拿到网址的人都能看、改、清空内容，还会用掉你的 Gemini 额度 |

在本机打开 localhost 始终不用口令。访客第一次打开免费网址，会先看到 ngrok 的英文提示页，点 **Visit Site** 进入。电脑关机、睡眠或关掉窗口，外网就打不开。

## 全部设置

都在 `人生日记网站/config.env`，说明见 [`config.example.env`](人生日记网站/config.example.env)。

| 名称 | 说明 | 默认 |
| --- | --- | --- |
| `GEMINI_API_KEY` | Gemini 密钥 | 空 |
| `PROXY` | 连接 Gemini 用的代理地址 | 空，不走代理 |
| `ASR_URL` | 本地转写接口的地址 | 空，由 Gemini 听录音 |
| `ASR_START` | 本地转写的启动文件，启动网站时一起打开（仅 Windows） | 空，自己启动 |
| `NGROK_URL` | 外网网址 | 空，只在本机用 |
| `NGROK_AUTHTOKEN` | ngrok 的 authtoken | 空，用本机已登录的 ngrok |
| `ACCESS_CODE` | 外网口令，见上表 | 空，自动生成 |
| `GEMINI_MODEL` | 成稿用的模型，从前往后换着试 | 见示例文件 |
| `GEMINI_FAST_MODEL` | 转文字和追问用的模型 | 见示例文件 |
| `PORT` | 本机端口 | 8787 |

> `config.env` 里是你的密钥。它已经写进 `.gitignore`，不会提交到 Git，也不要截图或发给别人。密钥一旦泄露，马上到 AI Studio 和 ngrok 后台删掉换新的。

## 常见问题

| 看到什么 | 怎么办 |
| --- | --- |
| `Node.js not found` | 安装 Node.js LTS，再双击 `start.bat` |
| 还没有填 Gemini 密钥 | 填好 `GEMINI_API_KEY`，保存后重新启动 |
| 连不上 Gemini | 检查网络；需要代理就填 `PROXY` |
| 端口 8787 已经被占用 | 多半已经启动过，直接打开 http://localhost:8787 ，或改 `PORT` |
| 没有找到 ngrok | 安装 ngrok，或把 `ngrok.exe` 放进 `人生日记网站` 文件夹 |
| ngrok 停止了 | 看窗口里的原因，常见的是网址和 authtoken 不是同一个账号的 |
| 麦克风没有接通 | 在浏览器里允许使用麦克风，并用 localhost 或 https 网址打开 |

## 数据存在哪里

讲述内容和录音在 `人生日记网站/data/`，只在运行网站的电脑上，不会提交到 Git，请自己备份。用语音讲述时，录音和文字会发给 Gemini 处理；接了本地模型，正常情况下只发文字。

目前所有人共用一份内容，没有分账号，适合自己测试，还不能直接给真实客户用。

## 说明

- 网站代码和文件说明在[`人生日记网站`](人生日记网站/README.md)。
- 样书故事为虚构。
- 字体为思源宋体，按 [OFL 许可](人生日记网站/web/fonts/OFL-LICENSE.txt)使用。
