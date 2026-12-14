# 店长日报的状态与回执

[产品演示](../README.md) · [三个回执场景](case-study.md)

## 两个标识解决两个问题

假设 S03 门店的店长在 2026 年 11 月 29 日修改了当天日报。以下标识均为测试数据。

| 标识 | 示例 | 用途 |
|---|---|---|
| 日报记录键 | `S03\|2026-11-29\|daily` | 按门店和营业日期找回当天记录 |
| 提交幂等键 | `report-03::rev2` | 区分日报版本，同一版本重试沿用同一个键 |

[日报服务](../src/service/daily-report.ts)中的 `reportRecordKey` 和 `reportIdempotencyKey` 分别构造这两个值。草稿和回执保存在浏览器的 localStorage。修改后需要重新核对，不能将旧版本的回执当作新版本的提交结果。

## 超时之后的状态转换

```mermaid
stateDiagram-v2
    [*] --> Sending
    Sending --> Submitted: OA 已接收
    Sending --> Unknown: 网络超时
    Unknown --> Submitted: 查到已接收
    Unknown --> Unknown: 回执仍未知
    Unknown --> Failed: 明确未收到
    Failed --> Sending: 原内容同键重试
    Submitted --> [*]
```

图中只展开超时分支。未知状态只能查询回执，等待本身不会触发重发。模拟 OA 明确未收到时，未修改的内容可以使用原幂等键重试。

## 目录与责任

| 层次 | 阅读入口 | 主要职责 |
|---|---|---|
| 演示数据 | [门店场景](../src/seeds/scenario-day.ts) · [组织结构](../src/seeds/organization.ts) | 构造测试数据 |
| 状态与角色 | [演示控制](../src/stores/useDemoStore.ts) · [可见范围](../src/service/access.ts) | 切换演示场景和角色 |
| 界面 | [店长日报](../src/pages/daily-report/DailyReportPage.tsx) · [语音草稿](../src/pages/daily-report/VoiceDraft.tsx) | 核对内容、确认提交和查回执 |
| 业务逻辑 | [日报服务](../src/service/daily-report.ts) · [领域模型](../src/domain/models.ts) | 版本、状态和本地保存 |
| 可选语音服务 | [Python 服务](../serve.py) | 本地语音识别 |

## 若接入真实 OA

先约定提交幂等键的作用域、有效期和回执查询方式。服务端需要独立校验门店权限，持久化每次提交的版本与业务单号。验收时模拟“OA 已创建单据，但响应丢失”，查询后应找到原单据且只存在一张业务单。
