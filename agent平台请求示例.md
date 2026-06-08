# 阿里云百炼
```
curl -X POST https://dashscope.aliyuncs.com/api/v1/apps/APP_ID/completion \
--header "Authorization: Bearer $DASHSCOPE_API_KEY" \
--header 'Content-Type: application/json' \
--header 'X-DashScope-SSE: enable' \
--data '{
    "input": {
        "prompt": "你是谁？"

    },
    "parameters":  {
        "incremental_output":true
    },
    "debug": {}
}'
```
# 扣子 Coze
```
"curl -X POST 'https://api.coze.cn/v3/chat' \
--header 'Authorization: Bearer {api_key}' \
--header 'Content-Type: application/json' \
--data-raw '{
    ""bot_id"": ""7429712512134168626"",
    ""user_id"": ""123456789"",
    ""stream"": true,
    ""auto_save_history"":true,
    ""additional_messages"":[
        {
            ""role"":""user"",
            ""content"":""你好"",
            ""content_type"":""text""
        }
    ]
}'"
```
响应示例
```
"event:conversation.chat.created
data:{""id"":""7639314517680111622"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""created_at"":1778666517,""last_error"":{""code"":0,""msg"":""""},""status"":""created"",""usage"":{""token_count"":0,""output_count"":0,""input_count"":0},""section_id"":""7639314517680078854""}

event:conversation.chat.in_progress
data:{""id"":""7639314517680111622"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""created_at"":1778666517,""last_error"":{""code"":0,""msg"":""""},""status"":""in_progress"",""usage"":{""token_count"":0,""output_count"":0,""input_count"":0},""section_id"":""7639314517680078854"",""inserted_additional_messages"":[{""id"":""7639314517680095238""}]}

event:conversation.message.delta
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":""#"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854""}

event:conversation.message.delta
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":"" 差异化战略的特点\n根据波特基本"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854""}

event:conversation.message.delta
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":""竞争战略理论，差异化战略的特点如下：\n- "",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854""}

event:conversation.message.delta
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":""应用于**宽市场范围**\n- 通过"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854""}

event:conversation.message.delta
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":""交付独特、优质的产品，建立客户忠诚度"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854""}

event:conversation.message.delta
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":""来获取市场份额\n- 目标客户通常更关注"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854""}

event:conversation.message.delta
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":""产品质量与产品特性"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854"",""created_at"":1778666535,""time_cost"":{""total_duration_ms"":18035}}

event:conversation.message.completed
data:{""id"":""7639314592338870335"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""answer"",""content"":""# 差异化战略的特点\n根据波特基本竞争战略理论，差异化战略的特点如下：\n- 应用于**宽市场范围**\n- 通过交付独特、优质的产品，建立客户忠诚度来获取市场份额\n- 目标客户通常更关注产品质量与产品特性"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854"",""created_at"":1778666535,""time_cost"":{""total_duration_ms"":18035}}

event:conversation.message.completed
data:{""id"":""7639314598889291782"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""verbose"",""content"":""{\""msg_type\"":\""generate_answer_finish\"",\""data\"":\""\"",\""from_module\"":null,\""from_unit\"":null}"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854"",""created_at"":1778666535,""updated_at"":1778666535,""time_cost"":{""total_duration_ms"":18074}}

event:conversation.message.completed
data:{""id"":""7639314598889308166"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""role"":""assistant"",""type"":""verbose"",""content"":""{\""msg_type\"":\""generate_answer_finish\"",\""data\"":\""{\\\""finish_reason\\\"":0,\\\""FinData\\\"":\\\""\\\""}\"",\""from_module\"":null,\""from_unit\"":null}"",""content_type"":""text"",""chat_id"":""7639314517680111622"",""section_id"":""7639314517680078854"",""created_at"":1778666535,""updated_at"":1778666535,""time_cost"":{""total_duration_ms"":7}}

event:conversation.chat.completed
data:{""id"":""7639314517680111622"",""conversation_id"":""7639314517680078854"",""bot_id"":""7429712512134168626"",""created_at"":1778666517,""completed_at"":1778666535,""last_error"":{""code"":0,""msg"":""""},""status"":""completed"",""usage"":{""token_count"":2645,""output_count"":508,""input_count"":2137},""section_id"":""7639314517680078854"",""inserted_additional_messages"":[{""id"":""7639314517680095238""}],""time_cost"":{""total_duration_ms"":18035}}

event:done
data:""[DONE]""
"
```

# Dify
```
"curl -X POST 'https://api.dify.ai/v1/chat-messages' \
--header 'Authorization: Bearer {api_key}' \
--header 'Content-Type: application/json' \
--data-raw '{
  ""inputs"": {},
  ""query"": ""你好"",
  ""response_mode"": ""blocking"",
  ""conversation_id"": """",
  ""user"": ""abc-123""
}'"
```
响应示例
```
"{
    ""event"": ""message"",
    ""task_id"": ""8d06dd26-b630-4ff1-9d2b-fede3efd0852"",
    ""id"": ""6ce9345d-3963-4d15-bd64-9d6e7f771e16"",
    ""message_id"": ""6ce9345d-3963-4d15-bd64-9d6e7f771e16"",
    ""conversation_id"": ""a288a575-93e4-46da-b19a-30750631d8f6"",
    ""mode"": ""advanced-chat"",
    ""answer"": ""你好，请问有什么可以帮助您的吗？"",
    ""metadata"": {
        ""annotation_reply"": null,
        ""retriever_resources"": [],
        ""usage"": {
            ""prompt_tokens"": 1078,
            ""prompt_unit_price"": ""5"",
            ""prompt_price_unit"": ""0.000001"",
            ""prompt_price"": ""0.0025955"",
            ""completion_tokens"": 32,
            ""completion_unit_price"": ""15"",
            ""completion_price_unit"": ""0.000001"",
            ""completion_price"": ""0.000237"",
            ""total_tokens"": 1110,
            ""total_price"": ""0.0028325"",
            ""currency"": ""USD"",
            ""latency"": 1.2785632050001077,
            ""time_to_first_token"": 4.194,
            ""time_to_generate"": 0.0
        }
    },
    ""created_at"": 1778663666
}"
```

# fastgpt
```
"curl -X POST 'https://cloud.fastgpt.cn/api/v1/chat/completions' \
--header 'Authorization: Bearer API KEY' \
--header 'Content-Type: application/json' \
--data-raw '{
""chatId"": ""my_chatId"",
""stream"": false,
""detail"": false,
""responseChatItemId"": ""my_responseChatItemId"",
""variables"": {
    ""uid"": ""asdfadsfasfd2323"",
    ""name"": ""张三""
},
""messages"": [
    {
        ""role"": ""user"",
        ""content"": ""你好""
    }
]
}'"
```
响应示例
```
"{
    ""id"": ""my_chatId"",
    ""model"": """",
    ""usage"": {
        ""prompt_tokens"": 1,
        ""completion_tokens"": 1,
        ""total_tokens"": 1
    },
    ""choices"": [
        {
            ""message"": {
                ""role"": ""assistant"",
                ""content"": ""\n您说的情况我已了解，我正在飞速为您核实具体情况。\n您好！很高兴为您服务。请问有什么我可以帮您的吗？无论是关于订单查询、物流进度，还是售后服务问题，请随时告诉我，我会尽力为您解决。""
            },
            ""finish_reason"": ""stop"",
            ""index"": 0
        }
    ]
}"
```