# 连锁门店经营助手

![合成门店概览](screenshots/stores.png)

围绕门店事件复核和店长日报设计的交互原型。合成角色展示不同可见范围，模拟 OA 回执处理，不能代替服务端授权或真实审批。草稿和回执保存在当前浏览器。

## 体验

在 Node.js 24 环境执行 `npm ci`、`npm run dev`。打开演示控制，选择「店长日报全流程」。在「演示与系统记录」内体验超时后查询、明确未接收后重试等场景。无需真实账号。

![门店日报](screenshots/daily.png)

## 可选的本地语音识别

使用 `npm run build` 构建界面，在独立 Python 环境执行 `python -m pip install -r requirements.txt`。本地准备具有使用授权的 SenseVoice 兼容模型，将 model.int8.onnx 和 tokens.txt 放在 asr/model 下，执行 `python serve.py` 后访问 [本机经营助手](http://127.0.0.1:5174/)。

「从录音起草」支持短音频分段识别、回听和人工核对。栏目由关键词建议。只使用已获授权的音频，避免在共享浏览器保存敏感文本。
