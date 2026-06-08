# Vapi Squads 多智能体协作调研报告

> **调研来源**：本文档严格基于 [Vapi 官方文档](https://docs.vapi.ai/squads) 及其子页面内容编写。
>
> 调研页面：
> - https://docs.vapi.ai/squads
> - https://docs.vapi.ai/squads/handoff
> - https://docs.vapi.ai/squads/passing-data-between-assistants
> - https://docs.vapi.ai/squads/examples/ecommerce-order-management
> - https://docs.vapi.ai/squads/silent-handoffs
> - https://docs.vapi.ai/squads/examples/multilingual-support

---

## 目录

1. [场景介绍：为什么需要 Squads](#1-场景介绍为什么需要-squads)
2. [核心概念：Squads 概述](#2-核心概念squads-概述)
3. [技术架构：Handoff 交接工具](#3-技术架构handoff-交接工具)
4. [数据传递：智能体间上下文转发](#4-数据传递智能体间上下文转发)
5. [最佳实践](#5-最佳实践)
6. [示例一：电商订单管理](#6-示例一电商订单管理)
7. [示例二：静默交接](#7-示例二静默交接)
8. [示例三：多语言支持](#8-示例三多语言支持)

---

## 1. 场景介绍：为什么需要 Squads

### 1.1 单体助手的痛点

在构建 AI 语音助手时，使用一个"大而全"的助手（包含冗长的提示词和大量上下文）会导致以下三个核心问题：

| 问题 | 说明 |
|------|------|
| **更高的幻觉率（Hallucination）** | 当模型面对过多且可能相互冲突的指令时，会失去焦点，产生不准确的输出 |
| **更高的成本** | 更长的提示词每次请求消耗更多 Token |
| **更大的延迟** | 处理大量上下文需要更多时间，直接增加助手响应延迟 |

### 1.2 Squads 的解决思路

**Squads（多智能体团队）** 将复杂工作流拆分为多个**专业化助手（Assistant）**，每个助手专注于工作流的特定部分，在对话过程中相互交接。例如：

- 一个助手负责**潜在客户资格筛选**，然后转交给另一个助手进行**预约安排**
- 一个助手负责**订单查询**，另一个负责**退货处理**，再一个负责 **VIP 客户服务**

**核心优势**：将复杂提示词拆分为具有特定工具和明确目标的专注型助手，同时在交接过程中保持完整的对话上下文。

---

## 2. 核心概念：Squads 概述

### 2.1 基本架构

Squad 是一个**多助手对话系统**，在发起呼叫时创建，通过 `members` 列表指定成员。成员可以是：

- **持久化助手（Persistent Assistant）**：通过 `assistantId` 引用已保存的助手
- **临时助手（Transient Assistant）**：通过 `assistant` 对象内联定义，无需预先保存

**关键规则**：
- `members` 数组中的**第一个成员**是启动通话的助手
- 推荐使用 **Handoff Tool** 来指定当前助手可以交接给哪些目标以及何时交接
- 每个助手可以使用其已保存的 handoff 工具，也可以通过 Assistant Overrides 添加额外的 handoff 工具

### 2.2 基本用法示例

```json
{
  "squad": {
    "members": [
      {
        "assistantId": "information-gathering-assistant-id"
      },
      {
        "assistant": {
          "name": "Appointment Booking",
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "toolIds": ["handoff-tool-id"],
            "tools": [
              {
                "type": "handoff",
                "destinations": [
                  {
                    "type": "assistant",
                    "assistantId": "assistant-123",
                    "description": "Call this tool when the customer wants to talk about pricing"
                  }
                ],
                "function": {
                  "name": "handoff_to_assistant_123"
                }
              }
            ]
          }
        }
      }
    ]
  }
}
```

### 2.3 配置覆盖（Overrides）

Squads 提供两层覆盖机制，允许在不修改底层助手定义的情况下调整配置：

#### Assistant Overrides（单个助手覆盖）

针对 squad 中**特定成员**进行覆盖。例如统一所有助手的语音，而不影响该助手在其他 squad 中的使用：

```json
{
  "squad": {
    "members": [
      {
        "assistant": {
          "name": "Appointment Booking",
          "voice": { "provider": "vapi", "version": 2, "voiceId": "Elliot" }
        }
      },
      {
        "assistantId": "saved-assistant-id",
        "assistantOverrides": {
          "voice": { "provider": "vapi", "version": 2, "voiceId": "Elliot" }
        }
      }
    ]
  }
}
```

还可以通过 `tools:append` 数组在 assistantOverrides 中定义内联工具，使助手仅在属于此 squad 时才执行 handoff：

```json
{
  "assistantId": "saved-assistant-id",
  "assistantOverrides": {
    "tools:append": [
      {
        "type": "handoff",
        "destinations": [
          {
            "type": "assistant",
            "assistantId": "assistant-123",
            "description": "Call this tool when the customer wants to talk about pricing"
          }
        ],
        "function": { "name": "handoff_to_assistant_123" }
      }
    ]
  }
}
```

#### Member Overrides（全局成员覆盖）

针对 squad 中**所有助手**进行统一覆盖。在 `assistant-request` webhook 响应中对应 `squadOverrides`：

```json
{
  "squad": {
    "members": [
      {
        "assistant": {
          "name": "Appointment Booking",
          "voice": { "provider": "vapi", "version": 2, "voiceId": "Elliot" }
        }
      },
      { "assistantId": "saved-assistant-id" }
    ],
    "memberOverrides": {
      "voice": { "provider": "vapi", "version": 2, "voiceId": "Elliot" }
    }
  }
}
```

---

## 3. 技术架构：Handoff 交接工具

Handoff 工具是 Squads 多智能体系统的核心，支持通话在助手之间无缝转移。

### 3.1 Handoff 工具能力总览

| 能力 | 说明 |
|------|------|
| **按 ID 交接** | 通过 `assistantId` 转移到特定助手 |
| **按名称交接** | 通过 `assistantName` 在 squad 内转移 |
| **多目标选择** | 提供多个目标供 AI 选择 |
| **动态交接** | 运行时通过 webhook 确定目标 |
| **Squad 级交接** | 将通话转移到另一个完整的 squad |
| **上下文工程** | 精确控制传递给下一个助手的对话历史 |
| **变量提取** | 从对话中提取结构化变量供下游使用 |
| **消息定制** | 配置交接各阶段的语音提示 |
| **拒绝机制** | 基于对话状态拒绝 handoff 尝试 |

### 3.2 系统提示词最佳实践

在使用 handoff 工具时，应在系统提示词中添加以下内容以实现最佳的多智能体协调（改编自 OpenAI Agents Handoff Prompt）：

```markdown
# System context

You are part of a multi-agent system designed to make agent coordination
and execution easy. Agents uses two primary abstraction: **Agents** and
**Handoffs**. An agent encompasses instructions and tools and can hand off
a conversation to another agent when appropriate. Handoffs are achieved by
calling a handoff function, generally named `handoff_to_<agent_name>`.
Handoffs between agents are handled seamlessly in the background; do not
mention or draw attention to these handoffs in your conversation with the user.

# Agent context

{put your agent system prompt here}
```

### 3.3 基础配置

#### 单目标交接 — 使用 assistantId

```json
{
  "tools": [
    {
      "type": "handoff",
      "destinations": [
        {
          "type": "assistant",
          "assistantId": "03e11cfe-4528-4243-a43d-6aded66ab7ba",
          "description": "customer wants to speak with technical support",
          "contextEngineeringPlan": { "type": "all" }
        }
      ]
    }
  ]
}
```

#### 单目标交接 — 使用 assistantName（squad 内部）

```json
{
  "tools": [
    {
      "type": "handoff",
      "destinations": [
        {
          "type": "assistant",
          "assistantName": "TechnicalSupportAgent",
          "description": "customer needs technical assistance",
          "contextEngineeringPlan": { "type": "all" }
        }
      ]
    }
  ]
}
```

每个助手目标还支持 `assistantOverrides` 覆盖目标助手设置，以及内联 `assistant` 属性创建临时助手。

### 3.4 多目标交接

当一个助手需要根据场景路由到多个不同目标时，Vapi 支持两种配置模式，分别针对不同模型厂商优化。

#### 多工具模式（OpenAI 推荐）

为每个目标创建**独立的工具定义**，每个工具通过 `function.name` 指定函数名，通过 `function.description` 描述触发条件。LLM 同时看到多个函数，选择最匹配的那个调用——本质上是**函数级选择**。

```json
{
  "tools": [
    {
      "type": "handoff",
      "function": {
        "name": "handoff_to_sales",
        "description": "Transfer the call to the sales team when the customer wants to learn about pricing or make a purchase."
      },
      "destinations": [
        {
          "type": "assistant",
          "assistantId": "sales-assistant-123",
          "description": "customer wants to learn about pricing or make a purchase",
          "contextEngineeringPlan": { "type": "all" }
        }
      ]
    },
    {
      "type": "handoff",
      "function": {
        "name": "handoff_to_support",
        "description": "Transfer the call to technical support when the customer needs help with an existing product or service."
      },
      "destinations": [
        {
          "type": "assistant",
          "assistantId": "support-assistant-456",
          "description": "customer needs help with an existing product or service",
          "contextEngineeringPlan": { "type": "all" }
        }
      ]
    },
    {
      "type": "handoff",
      "function": {
        "name": "handoff_to_billing",
        "description": "Transfer the call to billing when the customer has questions about invoices, payments, or refunds."
      },
      "destinations": [
        {
          "type": "assistant",
          "assistantId": "billing-assistant-789",
          "description": "customer has questions about invoices, payments, or refunds",
          "contextEngineeringPlan": { "type": "lastNMessages", "maxMessages": 5 }
        }
      ]
    }
  ]
}
```

> **LLM 视角**：看到 3 个独立函数 `handoff_to_sales` / `handoff_to_support` / `handoff_to_billing`，各自带有描述。用户说 "I got charged twice" → LLM 比较三个函数的 description → `handoff_to_billing` 最匹配 → 调用它。**核心是函数选择精度**。

#### 单工具模式（Anthropic 推荐）

单个工具包含**多个目标选项**，通过 `function.parameters` 中的 `destination` 字段（`enum`）列出可选目标，每个目标的 `description` 帮助 LLM 判断选哪个 enum 值。本质上是**参数级推理**——函数已确定要调用，LLM 只需推理出正确的参数值。

```json
{
  "tools": [
    {
      "type": "handoff",
      "function": {
        "name": "handoff_to_department",
        "description": "Transfer the customer to the appropriate department based on their needs. Choose sales for pricing/purchases, support for existing product help, or billing for invoices/payments.",
        "parameters": {
          "type": "object",
          "properties": {
            "destination": {
              "type": "string",
              "enum": ["sales", "support", "billing"],
              "description": "The department to transfer to"
            }
          },
          "required": ["destination"]
        }
      },
      "destinations": [
        {
          "type": "assistant",
          "assistantId": "03e11cfe-4528-4243-a43d-6aded66ab7ba",
          "description": "SALES: customer wants to learn about pricing or make a purchase"
        },
        {
          "type": "assistant",
          "assistantName": "support-assistant",
          "description": "SUPPORT: customer needs help with an existing product or service"
        },
        {
          "type": "assistant",
          "assistantName": "billing-assistant",
          "description": "BILLING: customer has questions about invoices, payments, or refunds"
        }
      ]
    }
  ]
}
```

> **LLM 视角**：看到 1 个函数 `handoff_to_department`，参数 `destination` 是 3 选 1 的 enum。用户说 "I got charged twice" → LLM 理解意图后，选择 `destination: "billing"` 填入参数。**核心是参数推理与语义匹配**。

#### 两种模式本质对比

| | 多工具模式（OpenAI） | 单工具模式（Anthropic） |
|---|---|---|
| **LLM 看到的** | 3 个函数，各带 description | 1 个函数，1 个 enum 参数（3 个值） |
| **决策类型** | 选**调用哪个函数** | 选**填哪个 enum 值** |
| **`description` 作用域** | 函数级 — 描述"何时调用此函数" | 参数值级 — 描述"何时选此选项" |
| **`function.name`** | 每个工具一个独立名称 | 一个统一名称 |
| **类比** | 三个专用按钮，按对的 | 一个旋钮三个档位，拧对的 |
| **精度来源** | 函数粒度隔离，每个独立评分 | 参数粒度推理，上下文统一判断 |

### 3.5 动态交接（Dynamic Handoff）

目标在运行时通过 `handoff-destination-request` webhook 动态确定：

```json
{
  "tools": [
    {
      "type": "handoff",
      "destinations": [
        {
          "type": "dynamic",
          "server": {
            "url": "https://api.example.com/determine-handoff-destination",
            "headers": { "Authorization": "Bearer YOUR_API_KEY" }
          }
        }
      ]
    }
  ]
}
```

服务器响应示例：

```json
{
  "destination": {
    "type": "assistant",
    "assistantId": "assistant-id",
    "variableExtractionPlan": {
      "schema": {
        "type": "object",
        "properties": {
          "name": { "type": "string", "description": "Name of the customer" }
        },
        "required": ["name"]
      }
    },
    "contextEngineeringPlan": { "type": "none" }
  }
}
```

如果不应执行 handoff，可返回空目标或自定义错误：
```json
{ "error": "Example custom error message" }
```

动态交接还支持通过自定义参数传递附加上下文（如 `customerAreaCode`、`customerIntent`、`customerSentiment`、`issueCategory`、`priority` 等）以实现智能路由。

### 3.6 Squad 级目标

可以将通话交接给另一个完整的 Squad：

```json
{
  "tools": [
    {
      "type": "handoff",
      "destinations": [
        {
          "type": "squad",
          "squadId": "your-squad-id",
          "description": "customer needs specialized support from the enterprise team",
          "entryAssistantName": "EnterpriseGreeter",
          "contextEngineeringPlan": { "type": "userAndAssistantMessages" }
        }
      ]
    }
  ]
}
```

也可以内联定义临时 squad（通过 `squad` 属性而非 `squadId`）。

Squad 目标属性：

| 属性 | 类型 | 说明 |
|------|------|------|
| `type` | `"squad"` | 必填，标识为 squad 目标 |
| `squadId` | string | 已保存 squad 的 ID（与 `squad` 二选一） |
| `squad` | object | 临时 squad 定义（与 `squadId` 二选一） |
| `entryAssistantName` | string | 入口助手名称，不提供则使用第一个成员 |
| `description` | string | 描述何时选择此目标 |
| `contextEngineeringPlan` | object | 控制传递到 squad 的对话历史 |
| `variableExtractionPlan` | object | 交接前提取结构化数据 |
| `squadOverrides` | object | 对 squad 配置的覆盖（映射到 `membersOverrides`） |

### 3.7 上下文工程（Context Engineering）

通过 `contextEngineeringPlan` 精确控制传递给下一个助手的对话历史：

| 类型 | 说明 | 适用场景 |
|------|------|----------|
| `all`（默认） | 传递完整对话历史 | 目标助手需要完整上下文 |
| `lastNMessages` | 仅传递最近 N 条消息 | 限制上下文大小以提升性能 |
| `userAndAssistantMessages` | 仅传递用户和助手消息，过滤系统消息和工具调用 | 目标助手不需要看到工具调用历史，产生更干净的上下文 |
| `previousAssistantMessages` | 仅传递当前助手会话**之前**的对话历史 | 处理敏感数据（如 PCI 合规支付流程），排除当前助手的工具调用数据 |
| `none` | 空白对话开始 | 目标助手不需要任何历史上下文 |

示例：

```json
// 最近 10 条消息
{ "contextEngineeringPlan": { "type": "lastNMessages", "maxMessages": 10 } }

// 仅用户和助手消息（过滤工具调用）
{ "contextEngineeringPlan": { "type": "userAndAssistantMessages" } }

// 排除当前助手会话（适用于 PCI 合规场景）
{ "contextEngineeringPlan": { "type": "previousAssistantMessages" } }
```

### 3.8 变量提取（Variable Extraction）

在交接过程中提取结构化数据。提取的变量在后续整个对话链中可用，同名变量会被新值覆盖。

#### 通过 `variableExtractionPlan.schema` 提取

此方式使用 OpenAI 结构化输出请求提取变量，适合多个目标各有不同提取变量的场景：

```json
{
  "variableExtractionPlan": {
    "schema": {
      "type": "object",
      "properties": {
        "customerName": { "type": "string", "description": "Full name of the customer" },
        "email": { "type": "string", "format": "email", "description": "Customer's email address" },
        "productIds": {
          "type": "array",
          "items": { "type": "string" },
          "description": "List of product IDs customer wants to order"
        },
        "shippingAddress": {
          "type": "object",
          "properties": {
            "street": { "type": "string" },
            "city": { "type": "string" },
            "state": { "type": "string" },
            "zipCode": { "type": "string" }
          }
        }
      },
      "required": ["customerName", "productIds"]
    }
  }
}
```

#### 变量访问模式

使用 Liquid 模板语法 `{{variableName}}` 访问变量：

| Schema 类型 | 访问模式 | 示例 |
|-------------|----------|------|
| 简单属性 | `{{propertyName}}` | `{{customerName}}` |
| 嵌套对象 | `{{object.property}}` | `{{name.first}}` |
| 数组元素 | `{{array[index]}}` | `{{zipCodes[0]}}` |
| 对象数组 | `{{array[index].property}}` | `{{people[0].name}}` |
| 嵌套数组 | `{{array[index].nestedArray[index]}}` | `{{people[0].zipCodes[1]}}` |

#### 变量别名（Aliases）

通过别名创建派生变量，支持 Liquid 模板语法进行转换和组合：

```json
{
  "variableExtractionPlan": {
    "schema": {
      "type": "object",
      "properties": {
        "firstName": { "type": "string", "description": "Customer's first name" },
        "lastName": { "type": "string", "description": "Customer's last name" },
        "company": { "type": "string", "description": "Customer's company name" }
      }
    },
    "aliases": [
      { "key": "fullName", "value": "{{firstName}} {{lastName}}" },
      { "key": "greeting", "value": "Hello {{firstName}}, welcome to {{company}}!" },
      { "key": "customerCity", "value": "{{addresses[0].city}}" }
    ]
  }
}
```

#### 通过 `tool.function` 提取

也可以通过 LLM 工具调用参数提取变量。需在 schema 中包含 `destination` 参数（`enum` 中包含助手名称或 ID），Vapi 使用它来确定交接目标。`destination` 参数本身不会被提取为变量：

```json
{
  "function": {
    "name": "handoff_to_order_processing_assistant",
    "parameters": {
      "type": "object",
      "properties": {
        "destination": {
          "type": "string",
          "enum": ["order-processing-assistant"]
        },
        "customerName": { "type": "string", "description": "Full name of the customer" },
        "email": { "type": "string", "format": "email" },
        "productIds": { "type": "array", "items": { "type": "string" } }
      },
      "required": ["destination", "customerName", "email"]
    }
  }
}
```

### 3.9 工具消息（Tool Messages）

控制助手在交接各阶段的口头提示：

| 消息类型 | 触发时机 | 默认行为 |
|----------|----------|----------|
| `request-start` | 交接开始执行 | 随机说一句填充语（"Hold on a sec" 等） |
| `request-complete` | 交接成功完成 | 模型生成响应 |
| `request-failed` | 交接失败 | 模型生成响应 |
| `request-response-delayed` | 服务器响应慢或用户在处理中说话 | 说 "Sorry, a few more seconds." |

示例配置：

```json
{
  "messages": [
    {
      "type": "request-start",
      "content": "Let me transfer you now. One moment please."
    },
    {
      "type": "request-complete",
      "content": "You're now connected. How can the next specialist help you?"
    },
    {
      "type": "request-failed",
      "content": "I'm sorry, I wasn't able to complete the transfer. Let me try to help you directly."
    },
    {
      "type": "request-response-delayed",
      "content": "Still working on the transfer, thank you for your patience.",
      "timingMilliseconds": 3000
    }
  ]
}
```

关键属性：
- `request-start`：支持 `blocking`（默认 false，为 true 时等待消息播放完毕再执行）
- `request-complete`：支持 `role`（"assistant" 说出声 / "system" 作为系统消息提示）、`endCallAfterSpokenEnabled`（消息播完后挂断）
- `request-response-delayed`：`timingMilliseconds` 范围 100–120000
- 所有消息类型均支持 `conditions`（条件触发）和 `contents`（多语言变体）

### 3.10 拒绝机制（Rejection Plan）

通过 `rejectionPlan` 根据对话状态阻止 handoff 执行。支持三种条件类型：

#### Regex 条件（正则匹配）

```json
{
  "rejectionPlan": {
    "conditions": [
      {
        "type": "regex",
        "regex": "(?i)\\b(cancel|stop|nevermind)\\b",
        "target": { "role": "user", "position": -1 }
      }
    ]
  }
}
```

#### Liquid 条件（模板逻辑）

```json
{
  "rejectionPlan": {
    "conditions": [
      {
        "type": "liquid",
        "liquid": "{% assign userMsgs = messages | where: 'role', 'user' %}{% if userMsgs.size < 3 %}true{% else %}false{% endif %}"
      }
    ]
  }
}
```

#### Group 条件（组合逻辑）

```json
{
  "rejectionPlan": {
    "conditions": [
      {
        "type": "group",
        "operator": "OR",
        "conditions": [
          { "type": "regex", "regex": "(?i)\\b(cancel|stop)\\b", "target": { "role": "user" } },
          { "type": "liquid", "liquid": "{% assign userMsgs = messages | where: 'role', 'user' %}{% if userMsgs.size < 2 %}true{% else %}false{% endif %}" }
        ]
      }
    ]
  }
}
```

默认所有顶层条件使用 **AND** 逻辑，使用 `group` + `operator: "OR"` 可实现"任一条件满足即拒绝"。

### 3.11 自定义函数定义

可覆盖默认函数定义以获得更多控制：

```json
{
  "function": {
    "name": "handoff_to_department",
    "description": "Transfer the customer to the appropriate department based on their needs.",
    "parameters": {
      "type": "object",
      "properties": {
        "destination": {
          "type": "string",
          "enum": ["sales-team", "technical-support", "billing-department", "management"]
        },
        "reason": { "type": "string", "description": "Brief reason for the transfer" },
        "urgency": { "type": "boolean", "description": "Whether this is an urgent transfer" }
      },
      "required": ["destination", "reason"]
    }
  }
}
```

---

## 4. 数据传递：智能体间上下文转发

当一个 squad 中的助手交接给另一个助手时，通常需要转发信息。Vapi 提供**三种机制**，每种在延迟、准确性和数据来源上各有取舍。选择错误的机制是 squad 交接感觉缓慢或不可靠的**最常见原因**。

### 4.1 三种方案对比

| 方案 | 数据来源 | LLM 参与？ | 延迟 | 幻觉风险 | 最佳用途 |
|------|----------|-----------|------|----------|----------|
| **方案一：Handoff 参数** (`function.parameters`) | 模型在同一次工具调用中内联决定 | 是 — 借助已进行的 LLM 调用 | 零额外延迟 | 有（模型填充值） | 分类、摘要、情感、意图 — 任何模型需从实时对话中推导的内容 |
| **方案二：变量提取** (`variableExtractionPlan.schema`) | 模型从完整对话记录中提取 | 是 — 独立的 LLM 调用 | 完整 LLM 往返（数百毫秒） | 有 | 需要专用提取提示词的结构化提取 — 如从用户最近的几句话中提取 `dateOfBirth`、`appointmentTime` |
| **方案三：Liquid 模板** | 已在变量包中（通话数据、前置工具结果、前置提取结果） | 否 — 纯模板替换 | 亚毫秒级渲染 | 无（确定性） | 转发已存在的值 — 主叫号码、前置 `lookupPatient` 结果、时间变量 |

### 4.2 方案一：Handoff 参数

在 handoff 工具上定义 `function.parameters`。正在生成 handoff 工具调用的 LLM 在同一次调用中填写自定义参数 — 无额外往返。

```json
{
  "type": "handoff",
  "function": {
    "name": "handoff_to_specialist",
    "description": "Hand off to the specialist when the customer is ready",
    "parameters": {
      "type": "object",
      "required": ["destination", "customerIntent", "customerSentiment"],
      "properties": {
        "destination": { "type": "string", "enum": ["specialist"] },
        "customerIntent": {
          "type": "string",
          "enum": ["new-customer", "existing-customer", "billing-issue"],
          "description": "What the customer is calling about"
        },
        "customerSentiment": {
          "type": "string",
          "enum": ["positive", "neutral", "frustrated"],
          "description": "Caller's overall sentiment"
        }
      }
    }
  },
  "destinations": [{ "type": "assistant", "assistantName": "Specialist" }]
}
```

下一个助手在变量包中接收 `customerIntent` 和 `customerSentiment`，可在提示词中通过 `{{customerIntent}}` / `{{customerSentiment}}` 引用。

- **使用场景**：值仅存在于"模型的判断中" — 必须从实时对话中推导，但不需要单独的专用提取调用
- **避免场景**：值已经存在于结构化数据中（前置工具结果、通话的 `customer.number` 等）— 模型可能听错或转述错误，应使用方案三

### 4.3 方案二：变量提取

在 handoff 目标上定义 `variableExtractionPlan.schema`。handoff 触发后，Vapi 对完整对话记录发起一次专用 LLM 调用来填充 schema，然后将结果合并到下一个助手的变量包中。

- **使用场景**：值分布在多个用户话语中，需要专用提取提示词才能可靠获取。Schema 验证提供类型化输出，可通过 JSON-Schema `enum`/`pattern` 约束值
- **避免场景**：零延迟至关重要时 — 此路径每次 handoff 增加一次完整 LLM 往返（通常数百毫秒）

### 4.4 方案三：Liquid 模板

变量包在通话生命期内**跨 squad 中所有助手共享**。任何已被放入变量包的内容（通过方案一、方案二、前置工具调用返回的 JSON、通话级数据如 `customer.number` 和 `phoneNumber.number`、时间变量如 `now` 和 `year`）都可从任何后续助手的提示词中通过 Liquid 语法访问。无需额外配置。

```
You are the scheduling specialist. The caller is {{customer.name}}, calling
from {{customer.number}}. Their patient ID is {{patientId}} (looked up earlier
this call). They want a {{preferredAppointmentType}} appointment.
Today is {{currentDateTime}}.
```

- **使用场景**：值已在变量包中 — 无需通过 LLM 重新提取已有的结构化数据
- **避免场景**：值尚未在变量包中 — Liquid 不能从对话中提取，只能转发已存在的值
- **安全注意**：敏感字段会被自动脱敏（`twilioAuthToken`、`twilioApiSecret`、`serverUrlSecret`、`accountSid`、`callToken`、`credentialId` 等），渲染为 `[REDACTED]` 而非实际凭据

### 4.5 决策流程图

```
需要下一个助手知道什么？
│
├─ "模型刚听到/分类/总结的内容"
│  └─→ 方案一：Handoff 参数
│      零额外延迟，模型内联填充
│
├─ "用户明确说出、需要专用的 schema 验证提取"
│  └─→ 方案二：variableExtractionPlan.schema
│      增加一次 LLM 往返，但获得结构化输出和聚焦的提取提示词
│
└─ "我已经有的数据 — 通话数据、前置工具结果、前置提取结果"
   └─→ 方案三：Liquid 模板直接引用
       无额外成本，直接使用 {{customer.number}}、{{patientId}} 等
```

### 4.6 常见模式

**模式："数据库查询后转发提取的 ID"**
- 助手 A 的 `lookupPatient` 工具返回了 `{patientId: "p_42"}`，助手 B 需要 `patientId`
- 使用**方案三** — 已在变量包中，助手 B 的提示词直接写 `{{patientId}}`
- 不要通过 schema 重新提取，模型可能听错数字

**模式："对客户需求进行分类并据此路由"**
- 客户用两句话描述了问题，需要分类意图并交接给对应专家
- 使用**方案一** — handoff 参数 + `enum` 约束 `intent`

**模式："从自由形式的语音中提取结构化预约请求"**
- "我想下周二下午两点左右来" → 需要 `{preferredDate, preferredTime, alternativesOK}`
- 使用**方案二** — `variableExtractionPlan.schema`，专用提取提示词 + schema 验证

**模式："混合使用"**
- 三种方案可在单次 handoff 中组合：handoff 参数用于 LLM 分类的意图、schema 提取用于一个需要专用提示词的结构化字段、Liquid 直接引用前置工具结果

### 4.7 提取失败的容错机制

Vapi 的 handoff 路径具有**失败隔离**特性：

- 空的 `variableExtractionPlan`（`{}`）是优雅的 no-op — 交接继续进行但不提取变量
- Schema 提取 LLM 失败（5xx、超时、限流）被记录日志，交接继续进行但不提取变量 — 不会中止 handoff
- Schema 提取结果不是普通对象（数组、原始值、null）在合并前被丢弃 — 不会污染变量包

提取是**尽力而为**的；如果变量对下一个助手至关重要，优先使用**方案一**（handoff 参数 — 由函数 schema 的 `required` 约束，阻塞 LLM 调用直到提供）或**方案三**（引用已有值）。

---

## 5. 最佳实践

基于 Vapi 官方文档，以下是构建 Squads 多智能体系统的核心最佳实践：

### 5.1 助手设计

1. **保持助手专注** — 每个助手应只有单一、明确的责任，最多 1-3 个目标。只分配该特定任务所需的工具。
2. **最小化 squad 规模** — 尽量减少 squad 成员数量。仅在存在明确功能边界时拆分为独立助手（如：潜在客户筛选 → 销售 → 预约）。
3. **定义清晰的交接条件** — 编写具体的 handoff 描述，明确说明触发条件和交接前需要收集的信息。确保在助手提示词和/或工具描述中体现。

### 5.2 上下文管理

4. **精心设计上下文工程** — 使用 `contextEngineeringPlan` 控制传递的对话历史。随着通话推进上下文增长，限制消息历史以减少 Token、提升性能、防止上下文污染。
5. **利用变量提取** — 在交接时保存信息并生成摘要传递给其他助手。

### 5.3 模型优化

6. **模型特定策略**：
   - OpenAI 模型：使用**多工具模式**（每个目标独立工具定义）
   - Anthropic 模型：使用**单工具模式**（一个工具包含多个目标选项）
7. **编写清晰的描述** — 为每个目标编写具体、可操作的描述。使用 `tool.function.name` 自定义提示词中引用的函数名称。

### 5.4 测试与监控

8. **充分测试** — 彻底测试 handoff 场景，包括边界情况和拒绝条件。
9. **启用监控** — 启用 `artifactPlan.fullMessageHistoryEnabled` 捕获跨 handoff 的完整消息历史。
10. **验证配置** — 确保 assistant ID 有效可访问、webhook 服务器 URL 可达且返回正确格式、自定义函数中的必需参数与目标匹配、监控上下文大小避免 Token 超限、用样本数据测试变量提取 schema、验证助手名称存在于同一 squad 中。

---

## 6. 示例一：电商订单管理

### 场景描述

一个电商客服 Squad，包含三个专业化助手：

| 助手 | 职责 | 工具 |
|------|------|------|
| **Orders（订单助手）** | 处理订单追踪和状态查询 | `ORDER_LOOKUP_ID` |
| **Returns（退货助手）** | 检查退货资格并生成退货标签 | `RETURNS_TOOL_ID` |
| **VIP（VIP 管家）** | 为高级客户提供白手套级别的 concierge 服务，协调解决方案 | `transfer_to_human` 工具 ID |

**核心能力**：
- 订单查询和状态更新
- 退货资格检查和标签创建
- VIP 路由和 concierge 服务
- 保留上下文的温转移（Warm Transfer）至人工坐席

### 转接规则配置

Vapi 中配置转接规则通过两种方式实现：**Squad 内的助手间转接**（使用系统提示词引导 LLM 决策）以及**动态转接工具**（用于转接到人工坐席）。

---

#### 规则一：订单 → 退货（退货申请时转接）

在 **Orders 助手**的系统提示词中，明确指示何时触发转接，Vapi 通过 Squad 成员列表自动路由到 Returns 助手。

```json
{
  "assistant": {
    "name": "Orders",
    "model": {
      "provider": "openai",
      "model": "gpt-4o",
      "messages": [
        {
          "role": "system",
          "content": "你是订单专员，负责处理订单追踪和配送问题。当客户提出退货申请时，立即将通话转接给退货专员（Returns assistant）。转接前，简要告知客户：'我将为您转接到退货专员，请稍候。'"
        }
      ]
    },
    "toolIds": ["ORDER_LOOKUP_ID"],
    "firstMessage": "您好，请问有什么可以帮您？",
    "firstMessageMode": "assistant-speaks-first"
  }
}
```

---

#### 规则二：任意助手 → VIP（高价值客户或情绪问题）

在**每个助手**的系统提示词中加入 VIP 转接条件，使任意助手都能识别并路由到 VIP 助手。

```json
{
  "assistant": {
    "name": "Returns",
    "model": {
      "provider": "openai",
      "model": "gpt-4o",
      "messages": [
        {
          "role": "system",
          "content": "你是退货专员，负责检查退货资格并生成退货标签。如果客户表现出强烈不满、愤怒情绪，或被识别为高价值/VIP客户，立即将通话转接给VIP礼宾专员（VIP assistant）。"
        }
      ]
    },
    "toolIds": ["RETURNS_TOOL_ID"]
  }
}
```

> **关键设计**：每个助手（Orders、Returns）的系统提示词中都包含 VIP 转接条件，确保无论客户从哪个助手进入，都能被正确识别并路由。

---

#### 规则三：温转总结到人工坐席（动态转接工具）

温转（Warm Transfer）需要创建一个**自定义动态转接工具**，在转接前将对话摘要传递给人工坐席。分三步完成：

**第一步：创建动态转接工具并获取 Tool ID**

```bash
curl -X POST https://api.vapi.ai/tool \
  -H "Authorization: Bearer $VAPI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "function",
    "async": true,
    "function": {
      "name": "transfer_to_human",
      "description": "将通话温转给人工坐席，并附带对话摘要",
      "parameters": {
        "type": "object",
        "properties": {
          "summary": {
            "type": "string",
            "description": "本次通话的摘要，包括客户问题、已尝试的解决方案和转接原因"
          },
          "reason": {
            "type": "string",
            "description": "转接原因，例如：vip_customer、emotional_escalation、unresolved_issue"
          },
          "urgency": {
            "type": "string",
            "enum": ["low", "medium", "high", "critical"],
            "description": "紧急程度"
          }
        },
        "required": ["summary", "reason"]
      }
    },
    "server": {
      "url": "https://your-server.com/webhook/transfer"
    }
  }'
```

API 返回的响应中包含 `id` 字段（例如 `"id": "tool_abc123def456"`），这就是后续配置中需要的 **`TRANSFER_TO_HUMAN_TOOL_ID`**。也可以在 [Vapi Dashboard](https://dashboard.vapi.ai/) 的 **Tools** 页面中查看已创建工具的 ID。

**第二步：Webhook 服务器处理温转逻辑**

```typescript
import express from 'express';
import axios from 'axios';

const app = express();
app.use(express.json());

app.post('/webhook/transfer', async (req, res) => {
  const { message } = req.body;

  // 获取 Live Call Control URL
  const controlUrl = message?.call?.monitor?.controlUrl;
  const toolCall = message?.toolWithToolCallList?.[0]?.toolCall;

  if (!controlUrl || !toolCall) {
    return res.status(400).json({ error: 'Missing required data' });
  }

  const { summary, reason, urgency } = toolCall.function.arguments;

  // 可选：将摘要写入 CRM 或通知人工坐席系统
  console.log(`[温转] 原因: ${reason} | 紧急度: ${urgency}`);
  console.log(`[摘要] ${summary}`);

  // 执行转接，并通过 content 字段向客户播报温转提示语
  await axios.post(`${controlUrl}/control`, {
    type: "transfer",
    destination: {
      type: "number",
      number: "+1234567890"  // 人工坐席号码
    },
    content: "感谢您的耐心等待，我现在为您转接人工专员，他已了解您的情况，无需重复说明。"
  }, {
    headers: { 'Content-Type': 'application/json' }
  });

  res.json({ success: true });
});

app.listen(3000);
```

**第三步：在 VIP 助手中挂载该工具**

```json
{
  "assistant": {
    "name": "VIP",
    "model": {
      "provider": "openai",
      "model": "gpt-4o",
      "messages": [
        {
          "role": "system",
          "content": "你是VIP礼宾专员，为高价值客户提供优先服务。如果问题无法在本次通话中解决，使用 transfer_to_human 工具将客户转接给人工坐席，并提供完整的对话摘要，包括：客户诉求、已尝试的解决方案、转接原因。"
        }
      ],
      "toolIds": ["tool_abc123def456"]
    }
  }
}
```

---

### 完整 Squad 配置

将以上所有规则整合到一个 Squad 调用中：

```json
{
  "squad": {
    "members": [
      {
        "assistant": {
          "name": "Orders",
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "messages": [
              {
                "role": "system",
                "content": "订单专员。处理追踪和配送问题。退货申请时转接 Returns。高价值客户或情绪激动时转接 VIP。"
              }
            ]
          },
          "toolIds": ["ORDER_LOOKUP_ID"],
          "firstMessage": "您好，请问有什么可以帮您？",
          "firstMessageMode": "assistant-speaks-first"
        }
      },
      {
        "assistant": {
          "name": "Returns",
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "messages": [
              {
                "role": "system",
                "content": "退货专员。检查退货资格并生成标签。高价值客户或情绪激动时转接 VIP。"
              }
            ]
          },
          "toolIds": ["RETURNS_TOOL_ID"]
        }
      },
      {
        "assistant": {
          "name": "VIP",
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "messages": [
              {
                "role": "system",
                "content": "VIP礼宾专员。优先处理高价值客户。无法解决时使用 transfer_to_human 工具温转人工，并附带完整摘要。"
              }
            ]
          },
          "toolIds": ["tool_abc123def456"]
        }
      }
    ]
  }
}
```

### 实现代码

**TypeScript（Server SDK）**：

```typescript
import { VapiClient } from "@vapi-ai/server-sdk";
const vapi = new VapiClient({ token: process.env.VAPI_API_KEY! });

await vapi.calls.create({
  transport: { type: "web" },
  squad: {
    members: [
      {
        assistant: {
          name: "Orders",
          model: {
            provider: "openai",
            model: "gpt-4o",
            messages: [{
              role: "system",
              content: "订单专员。处理追踪和配送问题。退货申请时转接 Returns。高价值客户或情绪激动时转接 VIP。"
            }]
          },
          firstMessage: "您好，请问有什么可以帮您？",
          firstMessageMode: "assistant-speaks-first"
        }
      },
      {
        assistant: {
          name: "Returns",
          model: {
            provider: "openai",
            model: "gpt-4o",
            messages: [{
              role: "system",
              content: "退货专员。检查退货资格并生成标签。高价值客户或情绪激动时转接 VIP。"
            }]
          }
        }
      },
      {
        assistant: {
          name: "VIP",
          model: {
            provider: "openai",
            model: "gpt-4o",
            messages: [{
              role: "system",
              content: "VIP礼宾专员。优先处理高价值客户。无法解决时使用 transfer_to_human 工具温转人工，并附带完整摘要。"
            }]
          }
        }
      }
    ],
  },
});
```

**Python（Server SDK）**：

```python
import os
from vapi import Vapi

client = Vapi(token=os.getenv("VAPI_API_KEY"))
client.calls.create(
    transport={"type": "web"},
    squad={
        "members": [
            {
                "assistant": {
                    "name": "Orders",
                    "model": {
                        "provider": "openai",
                        "model": "gpt-4o",
                        "messages": [{"role": "system", "content": "订单专员。处理追踪和配送问题。退货申请时转接 Returns。高价值客户或情绪激动时转接 VIP。"}]
                    },
                    "first_message": "您好，请问有什么可以帮您？",
                    "first_message_mode": "assistant-speaks-first"
                }
            },
            {
                "assistant": {
                    "name": "Returns",
                    "model": {
                        "provider": "openai",
                        "model": "gpt-4o",
                        "messages": [{"role": "system", "content": "退货专员。检查退货资格并生成标签。高价值客户或情绪激动时转接 VIP。"}]
                    }
                }
            },
            {
                "assistant": {
                    "name": "VIP",
                    "model": {
                        "provider": "openai",
                        "model": "gpt-4o",
                        "messages": [{"role": "system", "content": "VIP礼宾专员。优先处理高价值客户。无法解决时使用 transfer_to_human 工具温转人工，并附带完整摘要。"}]
                    }
                }
            }
        ]
    },
)
```

### 转接规则总结

| 触发条件 | 来源助手 | 目标 | 实现方式 |
|---|---|---|---|
| 客户提出退货申请 | Orders | Returns | Squad 内自动路由（系统提示词引导 LLM） |
| 高价值客户 / 情绪激动 | 任意助手 | VIP | Squad 内自动路由（系统提示词引导 LLM） |
| 问题无法解决 / 需人工介入 | VIP | 人工坐席 | 动态转接工具 `transfer_to_human` + `controlUrl` 温转摘要 |

### 架构要点

1. **Squad 内转接**：通过在系统提示词中明确转接条件，Vapi 的 LLM 自动判断何时路由到 Squad 中的其他助手，无需额外代码。
2. **温转人工**：需借助自定义动态转接工具（`type: "function"` + `async: true`），通过 `controlUrl` 在服务器端执行转接并传递摘要（`summary`、`reason`、`urgency`）。
3. **Tool ID 获取**：创建工具时 API 返回的 `id` 字段即为 Tool ID，也可在 Dashboard → Tools 页面查看。将 Tool ID 挂载到助手的 `toolIds` 数组即可使用。

---

## 7. 示例二：静默交接（Silent Handoffs）

### 场景描述

**问题**：传统 AI 通话流程中，交接时口头宣布"正在为您转接"会让客户感到困惑或被打断，破坏对话流畅性。

**解决方案**：静默交接保持通话体验**不中断**，用户不知道有多个助手参与，对话更加自然，提升客户满意度。

### 实现步骤

**步骤 1：设置目标助手的首条消息**
- 将助手的 `firstMessage` 设为**空字符串**
- 将助手的 `firstMessageMode` 设为 `assistant-speaks-first-with-model-generated-message`

**步骤 2：更新 Squad 的 handoff 消息**
- 对于每个 `members[*].model.tools/toolIds`，**取消设置** `messages` 属性（设为 null 或空数组）

**步骤 3：从源助手触发交接**
- 在源助手提示词中加入指令：
  ```
  trigger the 'handoff' tool with 'assistantName' Assistant.
  ```
- 将 `'assistantName'` 替换为下一个助手的实际名称

**步骤 4：指导目标助手行为**
- 在目标助手提示词中加入：
  ```
  Proceed directly to the Task section without any greetings or small talk.
  ```
- 确保没有尴尬的问候语

### 示例场景：商品购买流程

**HPMA（主助手）** → 确认订单详情 → 静默交接给 **HPPA（支付助手）** → 收款 → 静默交接给 **HPMA-SA（主子助手）** → 完成发货安排

整个过程客户感受不到切换，像一场连续对话。

### Squad 配置要点

```json
{
  "members": [
    {
      "name": "HPMA (Main Assistant)",
      "model": {
        "provider": "openai",
        "model": "gpt-4o",
        "tools": [
          {
            "type": "handoff",
            "destinations": [
              { "type": "assistant", "assistantName": "HPPA" }
            ],
            "messages": []
          }
        ]
      }
    },
    {
      "name": "HPPA",
      "model": {
        "tools": [
          {
            "type": "handoff",
            "destinations": [
              { "type": "assistant", "assistantName": "HPMA-SA" }
            ],
            "messages": null
          }
        ]
      }
    },
    {
      "name": "HPMA-SA"
    }
  ],
  "name": "HP Payment Squad With SubAgent"
}
```

### 助手提示词要点

**HPMA（主助手）关键指令**：
- 确认订单后：`trigger the handoff tool with Payment 'HPPA' Assistant`
- 禁止说 "function"、"tools"、函数名、"ending the call"、"transferring"

**HPPA（支付助手）关键指令**：
- 开头：`Proceed directly to the Task section without any greetings or small talk`
- 收款完成后：`trigger the handoff tool with Payment 'HPMA-SA' Assistant`

**HPMA-SA（主子助手）关键指令**：
- 同样以 `Proceed directly to the Task section without any greetings or small talk` 开头
- 负责收集发货地址、确认预计送达日期、结束通话

### 关键配置总结

| 配置项 | 设置值 |
|--------|--------|
| `firstMessage` | `""`（空字符串） |
| `firstMessageMode` | `assistant-speaks-first-with-model-generated-message` |
| `messages`（handoff 工具中） | `[]` 或 `null` |
| 目标助手提示词 | `Proceed directly to the Task section without any greetings or small talk.` |
| 源助手提示词 | `trigger the 'handoff' tool with 'assistantName' Assistant.` |

---

## 8. 示例三：多语言支持

### 场景描述

使用 Squad 提供结构化多语言支持：通过专职的**语言入口助手（Language Selector）**识别用户语言偏好，然后无缝路由到配有定制提示词和语音的专用英语/西班牙语/法语助手。

**核心能力**：
- 显示语言选择以明确用户偏好
- 各语言专用提示词和语音
- 无缝交接并保留上下文

### 8.1 入口流程（Entrance Flow）设计

Entrance Flow 是 Squad 中**第一个与用户交互的助手**，它的职责是识别用户语言偏好，然后将通话路由到对应的语言专属助手。它不处理任何业务逻辑，是一个纯粹的"路由分发器"。下面通过三种实现方式逐一展开说明。

---

#### 方式一：显式语言选择（推荐新手）

用户听到语音菜单后，说出或按键选择语言。这是最简单、最可靠的方式——准确率 100%，因为用户明确表达了自己的偏好。

**对话示例**：

```
助手：Welcome! Para español, diga "español". Pour le français, dites "français".
      For English, say "English" or just start speaking.

用户：Español

助手：（静默转接到 Soporte Español 助手）

Soporte Español：¡Hola! ¿En qué puedo ayudarle hoy?
```

**Entrance 助手配置**：

```json
{
  "assistant": {
    "name": "Language Selector",
    "firstMessage": "Welcome! Para español, diga 'español'. Pour le français, dites 'français'. For English, say 'English' or just start speaking.",
    "firstMessageMode": "assistant-speaks-first",
    "model": {
      "provider": "openai",
      "model": "gpt-4o",
      "messages": [
        {
          "role": "system",
          "content": "你是语言选择助手。你的唯一任务是识别用户的语言偏好并转接到对应助手。\n\n规则：\n- 用户说 'English' 或直接用英语说话 → 转接 English Support\n- 用户说 'español' 或直接用西班牙语说话 → 转接 Soporte Español\n- 用户说 'français' 或直接用法语说话 → 转接 Support Français\n- 识别后立即触发 handoff 工具，不要闲聊。\n- 如果无法识别，礼貌地重复一次选项。"
        }
      ],
      "tools": [
        {
          "type": "handoff",
          "destinations": [
            { "type": "assistant", "assistantName": "English Support" },
            { "type": "assistant", "assistantName": "Soporte Español" },
            { "type": "assistant", "assistantName": "Support Français" }
          ],
          "messages": []
        }
      ]
    }
  }
}
```

> **关键设计**：`messages: []` 表示静默交接——转接时不向前端发送任何消息，配合目标助手的空 `firstMessage` 实现无缝过渡。

---

#### 方式二：自动语言检测（推荐生产环境）

用户直接开口说话，系统通过多语言转录器自动检测语言并路由，无需用户做任何选择。用户体验最流畅，但依赖转录器的多语言识别能力。

**对话示例**：

```
助手：Hello! How can I help you today?

用户：Bonjour, j'ai un problème avec ma commande.

助手：（检测到法语，静默转接到 Support Français）

Support Français：Bonjour ! Je suis désolé d'apprendre que vous avez un problème.
                 Pouvez-vous me donner votre numéro de commande ?
```

**关键配置——转录器设置为多语言模式**：

```json
{
  "transcriber": {
    "provider": "deepgram",
    "model": "nova-2",
    "language": "multi"
  }
}
```

> **说明**：`"language": "multi"` 是 Deepgram 的多语言识别模式，能自动检测并转录多种语言。这是实现自动语言检测的基础设施前提——没有多语言转录器，系统无法知道用户在说什么语言。

**Entrance 助手系统提示词**：

```
你是语言检测助手。

规则：
- 分析用户第一句话的语言
- 英语 → 立即触发 handoff 到 English Support
- 西班牙语 → 立即触发 handoff 到 Soporte Español
- 法语 → 立即触发 handoff 到 Support Français
- 检测到语言后，不要回复任何内容，直接触发 handoff 工具
- 如果第一句话不足以判断，用三种语言各说一句问候，等待用户回应
```

> **与方式一的核心区别**：方式一通过 `firstMessage` 语音菜单引导用户主动选择；方式二通过多语言转录器自动识别，不给用户任何语音菜单，用户直接说需求即可。系统提示词从"引导选择"变为"检测并路由"，工具配置相同。

---

#### 方式三：自动检测 + 确认（平衡体验）

系统自动检测语言，但在转接前向用户确认，避免误判。这种方式牺牲了一点流畅性（多一轮确认对话），但获得了最高的准确率。

**对话示例**：

```
助手：Hello! How can I help you today?

用户：Hola, necesito ayuda con mi pedido.

助手：Entendido, le conecto con nuestro equipo en español. ¿Correcto?

用户：Sí.

助手：（转接到 Soporte Español）

Soporte Español：¡Hola! ¿En qué puedo ayudarle con su pedido?
```

**Entrance 助手系统提示词**：

```
你是语言检测助手。

步骤：
1. 分析用户第一句话的语言
2. 用检测到的语言确认：
   - 英语："I'll connect you with our English team. Is that correct?"
   - 西班牙语："Le conecto con nuestro equipo en español. ¿Correcto?"
   - 法语："Je vous connecte à notre équipe française. C'est bien ça ?"
3. 用户确认后，触发 handoff 工具转接到对应助手
4. 用户否认后，用三种语言列出选项让用户重新选择
```

> **与方式二的关键区别**：方式二"一言不发直接转"，方式三"检测后用目标语言确认一句再转"。方式三多了一轮交互（确认），但引入了人工纠错机制——万一转录器将西班牙语误判为法语，用户说 "No" 即可修正。适用于对路由准确率有极高要求的场景（如金融、医疗客服）。

---

#### 三种方式对比

| 方式 | 用户体验 | 准确率 | 实现复杂度 | 适用场景 |
|------|----------|--------|------------|----------|
| 显式选择 | 需要主动操作 | 100%（用户明确表达） | 低 | 新手、简单场景 |
| 自动检测 | 无感知，最流畅 | 高（依赖转录器质量） | 中 | 生产环境、追求极致体验 |
| 自动检测 + 确认 | 略有停顿，但安全 | 最高（有纠错机制） | 中 | 金融、医疗等高准确率要求场景 |

---

### 8.2 完整 Squad 配置（含 Entrance Flow）

将 Language Selector 放在 `members` 数组**第一位**，Vapi 会自动将其作为入口助手 [^1]：

```json
{
  "squad": {
    "members": [
      {
        "assistant": {
          "name": "Language Selector",
          "firstMessage": "Welcome! Para español, diga 'español'. Pour le français, dites 'français'. For English, say 'English'.",
          "firstMessageMode": "assistant-speaks-first",
          "transcriber": {
            "provider": "deepgram",
            "model": "nova-2",
            "language": "multi"
          },
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "messages": [
              {
                "role": "system",
                "content": "识别用户语言并立即触发 handoff 工具转接到对应助手。不要闲聊。"
              }
            ],
            "tools": [
              {
                "type": "handoff",
                "destinations": [
                  { "type": "assistant", "assistantName": "English Support" },
                  { "type": "assistant", "assistantName": "Soporte Español" },
                  { "type": "assistant", "assistantName": "Support Français" }
                ],
                "messages": []
              }
            ]
          }
        }
      },
      {
        "assistant": {
          "name": "English Support",
          "firstMessage": "",
          "firstMessageMode": "assistant-speaks-first-with-model-generated-message",
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "messages": [
              { "role": "system", "content": "English support. Direct, friendly, professional. Proceed directly to helping without greetings." }
            ]
          },
          "voice": { "provider": "azure", "voiceId": "en-US-AriaNeural" }
        }
      },
      {
        "assistant": {
          "name": "Soporte Español",
          "firstMessage": "",
          "firstMessageMode": "assistant-speaks-first-with-model-generated-message",
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "messages": [
              { "role": "system", "content": "Soporte en español. Cálido y respetuoso. Procede directamente a ayudar sin saludos." }
            ]
          },
          "voice": { "provider": "azure", "voiceId": "es-ES-ElviraNeural" }
        }
      },
      {
        "assistant": {
          "name": "Support Français",
          "firstMessage": "",
          "firstMessageMode": "assistant-speaks-first-with-model-generated-message",
          "model": {
            "provider": "openai",
            "model": "gpt-4o",
            "messages": [
              { "role": "system", "content": "Support français. Poli et courtois. Procède directement à l'aide sans salutations." }
            ]
          },
          "voice": { "provider": "azure", "voiceId": "fr-FR-DeniseNeural" }
        }
      }
    ]
  }
}
```

> **注意**：目标助手的 `firstMessage` 设为空字符串，`firstMessageMode` 设为 `assistant-speaks-first-with-model-generated-message`，可实现无缝静默转接——转接后助手不会重复说 "Hello, how can I help you?"，而是由模型根据上下文直接生成恰当的首次回复 [^2]。

### 8.3 实现代码（TypeScript）

```typescript
import { VapiClient } from "@vapi-ai/server-sdk";
const vapi = new VapiClient({ token: process.env.VAPI_API_KEY! });

await vapi.calls.create({
  transport: { type: "web" },
  squad: {
    members: [
      // 入口助手：Language Selector（置于 members 数组第一位）
      {
        assistant: {
          name: "Language Selector",
          firstMessage: "Welcome! Para español, diga 'español'. Pour le français, dites 'français'. For English, say 'English'.",
          firstMessageMode: "assistant-speaks-first",
          transcriber: { provider: "deepgram", model: "nova-2", language: "multi" },
          model: {
            provider: "openai",
            model: "gpt-4o",
            messages: [{ role: "system", content: "识别用户语言并立即触发 handoff 工具转接到对应助手。不要闲聊。" }],
            tools: [{
              type: "handoff",
              destinations: [
                { type: "assistant", assistantName: "English Support" },
                { type: "assistant", assistantName: "Soporte Español" },
                { type: "assistant", assistantName: "Support Français" }
              ],
              messages: []
            }]
          }
        }
      },
      {
        assistant: {
          name: "English Support",
          firstMessage: "",
          firstMessageMode: "assistant-speaks-first-with-model-generated-message",
          model: { provider: "openai", model: "gpt-4o", messages: [{ role: "system", content: "English support. Direct, friendly, professional. Proceed directly to helping without greetings." }] },
          voice: { provider: "azure", voiceId: "en-US-AriaNeural" }
        }
      },
      {
        assistant: {
          name: "Soporte Español",
          firstMessage: "",
          firstMessageMode: "assistant-speaks-first-with-model-generated-message",
          model: { provider: "openai", model: "gpt-4o", messages: [{ role: "system", content: "Soporte en español. Cálido y respetuoso. Procede directamente a ayudar sin saludos." }] },
          voice: { provider: "azure", voiceId: "es-ES-ElviraNeural" }
        }
      },
      {
        assistant: {
          name: "Support Français",
          firstMessage: "",
          firstMessageMode: "assistant-speaks-first-with-model-generated-message",
          model: { provider: "openai", model: "gpt-4o", messages: [{ role: "system", content: "Support français. Poli et courtois. Procède directement à l'aide sans salutations." }] },
          voice: { provider: "azure", voiceId: "fr-FR-DeniseNeural" }
        }
      }
    ]
  }
});
```

### 8.4 设计要点

- **Entrance Flow 三层架构**：Language Selector（入口路由）→ 语言专属助手（业务处理），入口助手不处理任何业务逻辑，纯粹做语言识别和路由分发
- **三种实现方式按需选择**：显式选择（新手/简单场景，准确率 100%）、自动检测（生产环境，用户无感知）、自动检测 + 确认（金融/医疗等高要求场景，有人工纠错机制）
- **多语言转录器是基础设施**：`transcriber.language: "multi"`（Deepgram nova-2）是实现方式二和方式三的前提——没有多语言识别能力，系统无法自动判断用户在说什么语言
- **静默交接实现无缝体验**：入口助手的 `messages: []` 配合目标助手的 `firstMessage: ""` + `firstMessageMode: "assistant-speaks-first-with-model-generated-message"`，转接过程用户无感知，不会出现重复问候
- **各语言独立提示词**：英文 "Direct, friendly, professional"、西语 "Cálido y respetuoso"、法语 "Poli et courtois"，针对各语言的文化习惯定制交互风格
- **各语言独立语音**：使用 Azure Neural 语音（`en-US-AriaNeural`、`es-ES-ElviraNeural`、`fr-FR-DeniseNeural`），确保发音地道
- **`members` 数组顺序决定入口**：Language Selector 放在第一位，Vapi 自动将其作为首个与用户交互的助手 [^1]

[^1]: https://docs.vapi.ai/squads/examples/multilingual-support
[^2]: https://docs.vapi.ai/squads/silent-handoffs

---

## 附录 A：Handoff 配置清单速查

| 配置维度 | 关键参数 | 说明 |
|----------|----------|------|
| 目标类型 | `assistantId` / `assistantName` / `dynamic` / `squadId` | 四种目标指定方式 |
| 模型适配 | OpenAI: 多工具模式 / Anthropic: 单工具模式 | 不同模型最优配置不同 |
| 上下文传递 | `all` / `lastNMessages` / `userAndAssistantMessages` / `previousAssistantMessages` / `none` | 五种上下文工程策略 |
| 变量提取 | `variableExtractionPlan.schema` + `aliases` + `function.parameters` | 三种变量提取/传递方式 |
| 消息定制 | `request-start` / `request-complete` / `request-failed` / `request-response-delayed` | 四种交接阶段消息 |
| 拒绝条件 | `regex` / `liquid` / `group`（AND/OR） | 三种条件类型 |
| 覆盖机制 | `assistantOverrides` / `memberOverrides` / `squadOverrides` | 三级覆盖体系 |

## 附录 B：Handoff 故障排查清单

- 确保 assistant ID 有效且可访问
- 验证 webhook 服务器 URL 可达并返回正确格式
- 检查自定义函数中的必需参数是否与目标匹配
- 监控上下文大小以避免 Token 超限
- 使用样本数据测试变量提取 schema
- 验证 assistant name 在同一 squad 中存在
- 验证拒绝计划条件使用正确的正则语法（JSON 中需双重转义 `\\`）

---

> **总结**：Vapi Squads 提供了一套完整的多智能体协作框架。核心思想是将复杂任务拆分为专业化助手，通过 Handoff 工具实现无缝交接，通过上下文工程和变量提取保持信息连续性，通过覆盖机制和拒绝条件实现灵活控制。三个示例（电商订单管理、静默交接、多语言支持）展示了不同场景下的最佳实践。
