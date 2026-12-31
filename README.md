# n8n-nodes-chatapi-wechat

Community nodes for **n8n** to connect **Personal WeChat (个人微信)** — including 1-on-1 chats and Chinese supplier/factory `@chatroom` groups — without needing WeCom (Enterprise WeChat), a Mainland China business license, or a Windows desktop running OCR macros.

Powered by [ChatAPI](https://chatapi.site).

## Why this node exists

Existing WeChat nodes for n8n target WeChat Official Accounts (公众号) or WeCom (企业微信). If you are an overseas importer, sourcing agency, hardware startup, or automation builder talking to Chinese factories and freight forwarders, those counterparties almost always run production chats inside **Personal WeChat groups**.

This package gives n8n two native nodes:

1. **ChatAPI WeChat Trigger** — receives real-time inbound WeChat webhooks with built-in timestamped `X-ChatAPI-Signature` HMAC-SHA256 verification, self-message echo protection, and an optional **Group Chats Only (`@chatroom`)** toggle.
2. **ChatAPI WeChat** (`usableAsTool: true` for n8n AI Agents) — sends text (with group `@mentions` and quote replies), images, and files (PDFs, Excel sheets, CAD drawings), lists conversations/contacts/group members, fetches original full-res QC photos on demand, and manages webhooks.

## Installation

### In n8n UI (Recommended)

1. Open **Settings → Community Nodes** in your self-hosted n8n instance.
2. Click **Install a community node**.
3. Enter `n8n-nodes-chatapi-wechat`, acknowledge the community node notice, and install.

### Manual npm installation

```bash
npm install n8n-nodes-chatapi-wechat
```

## Credentials Setup

1. Create an account and scan the QR code to connect a WeChat session at [chatapi.site](https://chatapi.site).
2. Generate an API key at [chatapi.site/keys](https://chatapi.site/keys).
3. In n8n, create a **ChatAPI WeChat API** credential:
   - **API Base URL**: `https://chatapi.site`
   - **API Key**: your Bearer API key
   - **Webhook Signing Secret** *(optional)*: your `whsec_...` secret if you use **ChatAPI WeChat Trigger** with HMAC verification.

## Common Workflows

- **China Sourcing & Supplier Group Translation**: `ChatAPI WeChat Trigger` (Groups Only) → OpenAI / Claude translate Mandarin factory shorthand (`打样`, `开模`, `交期`, `含税出厂价`) + extract SKU / MOQ / FOB price / tracking number → Slack / Notion / Odoo / Google Sheets.
- **Draft-First Human-in-the-Loop Replies**: Let your n8n AI Agent draft a Mandarin reply and send it to Slack/Telegram for approval before calling **ChatAPI WeChat → Message → Send Text**.
- **Shared Team Support Desk**: Combine with our MIT [Chatwoot ↔ Personal WeChat Bridge](https://github.com/chatapi-site/chatapi-chatwoot-bridge) or route directly into Zendesk / HubSpot / Odoo from n8n.

## Português (PT-BR) — Integração WeChat Pessoal no n8n

Para importadores no Brasil e na América Latina que negociam com fábricas chinesas no WeChat pessoal (sem precisar de CNPJ chinês nem WeCom): instale `n8n-nodes-chatapi-wechat` em **Settings → Community Nodes**, conecte sua sessão em [chatapi.site](https://chatapi.site) e use o **ChatAPI WeChat Trigger** para traduzir mensagens de grupos de fornecedores e enviar direto para Slack, Notion, Chatwoot ou Odoo.

## Operational Boundaries

- **Start with a dedicated business/sourcing WeChat account**, not your primary personal account.
- **Keep human review on outbound messages**: treat automated flows as read-heavy (capture, translate, archive, draft) and confirm before replying to factories or customers.
- **No bulk cold messaging or spam**: this node is built for legitimate operations, customer support, and supply-chain coordination.

## Related Open-Source Projects

- [chatapi-site/wechat-mcp](https://github.com/chatapi-site/wechat-mcp) — Remote & stdio MCP server for Claude, Cursor, ChatGPT, and AI agents (includes a ready-to-import China Supplier n8n JSON template).
- [chatapi-site/chatapi-chatwoot-bridge](https://github.com/chatapi-site/chatapi-chatwoot-bridge) — Lightweight MIT bidirectional bridge connecting Personal WeChat to Chatwoot.
- [Full Guide: Connecting Personal WeChat to Cursor, Claude & n8n for China Sourcing](https://chatapi.site/blog/china-supplier-wechat-mcp-n8n-guide)

## License

MIT — see [LICENSE](./LICENSE).
