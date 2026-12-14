# 连锁门店经营助手

**店长提交日报后页面超时，该不该再点一次提交？** 这个交互原型把门店事件、日报核对与 OA 回执串起来，让店长在重试前先确认上一笔提交有没有送达。

React / TypeScript / 可选本地语音识别

[系统架构与目录](docs/architecture.md) · [体验三个回执场景](docs/case-study.md) · [查看日报界面](https://cdn.jsdelivr.net/gh/lin2673338327-crypto/retail-voice-intelligence@75fbcc7fd774ab2564eafae8f263537eabb4a748/screenshots/daily.png) · [阅读业务规则](src/service/daily-report.ts)

## 店长的一次日报提交

门店、人员和日报均使用**测试数据**，OA 回执由系统模拟。

| 在哪里看 | 可以做什么 |
|---|---|
| 门店概览 | 找到当天需要复核的经营事件 |
| 店长日报 | 核对内容，补齐缺失栏目，确认提交 |
| 演示与系统记录 | 模拟网络超时，查回执，判断是否需要重试 |

![门店经营概览](https://cdn.jsdelivr.net/gh/lin2673338327-crypto/retail-voice-intelligence@75fbcc7fd774ab2564eafae8f263537eabb4a748/screenshots/stores.png)

[查看大图](https://cdn.jsdelivr.net/gh/lin2673338327-crypto/retail-voice-intelligence@75fbcc7fd774ab2564eafae8f263537eabb4a748/screenshots/stores.png) · [仓库原图](screenshots/stores.png)

## 从门店事件到店长日报

管理人员查看各门店经营概况。店长可以从录音起草日报，核对当天事件后提交到 OA。

```mermaid
flowchart LR
    A[门店事件] --> B[店长核对日报]
    C[可选语音草稿] --> B
    B --> D[确认并提交到模拟 OA]
    D --> E{提交结果}
    E -->|已接收| F[标记已提交]
    E -->|超时| G[查回执]
    E -->|明确未接收| H[按原因处理]
```

## 本地体验

建议在桌面浏览器使用。准备 Node.js 24，在仓库根目录执行以下命令，打开终端显示的本机地址。

```sh
npm ci
npm run dev
```

1. 打开演示控制，选择「店长日报全流程」。
2. 进入店长日报，核对内容，按页面提示完成检查与确认。
3. 在「演示与系统记录」中选择「超时未知后查到已接收」。提交后点击「查回执」，日报状态将更新为「已提交」。

![店长日报核对与提交流程](https://cdn.jsdelivr.net/gh/lin2673338327-crypto/retail-voice-intelligence@75fbcc7fd774ab2564eafae8f263537eabb4a748/screenshots/daily.png)

[查看大图](https://cdn.jsdelivr.net/gh/lin2673338327-crypto/retail-voice-intelligence@75fbcc7fd774ab2564eafae8f263537eabb4a748/screenshots/daily.png) · [仓库原图](screenshots/daily.png)

草稿和回执保存在当前浏览器中。

## 可选功能：从录音起草

准备有使用授权的 SenseVoice 兼容模型，将 `model.int8.onnx` 和 `tokens.txt` 放入 `asr/model/`。安装完前端依赖后，在根目录使用独立 Python 环境执行以下命令。

```sh
npm run build
python -m pip install -r requirements.txt
python serve.py
```

打开[本机经营助手](http://127.0.0.1:5174/)，选择「从录音起草」。短音频分段识别后可回听、修订，栏目由关键词建议。

## 代码导航

| 关注点 | 入口 |
|---|---|
| 演示从哪个场景开始？ | [演示控制](src/stores/useDemoStore.ts) · [门店场景](src/seeds/scenario-day.ts) |
| 日报如何呈现和核对？ | [日报页面](src/pages/daily-report/DailyReportPage.tsx) · [语音草稿](src/pages/daily-report/VoiceDraft.tsx) |
| 哪些状态允许重试？ | [日报规则](src/service/daily-report.ts) |
| 不同角色能看到什么？ | [可见范围](src/service/access.ts) · [组织样例](src/seeds/organization.ts) |

可用 `npm run typecheck` 检查类型，用 `npm run build` 检查构建。
