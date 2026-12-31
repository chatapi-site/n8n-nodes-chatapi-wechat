'use strict';

function normalizeBaseUrl(raw) {
  return String(raw || 'https://chatapi.site').trim().replace(/\/+$/, '');
}

function enc(value) {
  return encodeURIComponent(String(value || '').trim());
}

function decodeBase64(input) {
  const trimmed = String(input || '').trim();
  const match = /^data:([^;,]+)?;base64,([\s\S]+)$/i.exec(trimmed);
  if (match) {
    return {
      mimeType: match[1] || 'application/octet-stream',
      bytes: Buffer.from(match[2].replace(/\s+/g, ''), 'base64'),
    };
  }
  return {
    mimeType: 'application/octet-stream',
    bytes: Buffer.from(trimmed.replace(/\s+/g, ''), 'base64'),
  };
}

class ChatApiWechat {
  constructor() {
    this.description = {
      displayName: 'ChatAPI WeChat',
      name: 'chatApiWechat',
      icon: 'file:chatapi.svg',
      group: ['transform'],
      version: 1,
      subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
      description: 'Read and send Personal WeChat messages, group chats, media, and webhooks via ChatAPI',
      defaults: {
        name: 'ChatAPI WeChat',
      },
      inputs: ['main'],
      outputs: ['main'],
      usableAsTool: true,
      credentials: [
        {
          name: 'chatApiWechatApi',
          required: true,
        },
      ],
      properties: [
        {
          displayName: 'Resource',
          name: 'resource',
          type: 'options',
          noDataExpression: true,
          options: [
            { name: 'Message', value: 'message' },
            { name: 'Conversation', value: 'conversation' },
            { name: 'Contact', value: 'contact' },
            { name: 'Account', value: 'account' },
            { name: 'Webhook', value: 'webhook' },
          ],
          default: 'message',
        },

        // ---------------- Message Operations ----------------
        {
          displayName: 'Operation',
          name: 'operation',
          type: 'options',
          noDataExpression: true,
          displayOptions: { show: { resource: ['message'] } },
          options: [
            { name: 'Send Text', value: 'sendText', action: 'Send a text message' },
            { name: 'Send Image', value: 'sendImage', action: 'Send an image message' },
            { name: 'Send File', value: 'sendFile', action: 'Send a file attachment' },
            { name: 'List Messages', value: 'list', action: 'List message history' },
            { name: 'Fetch Full Media', value: 'fetchMedia', action: 'Fetch full-resolution media on demand' },
            { name: 'Revoke Message', value: 'revoke', action: 'Recall a sent message' },
          ],
          default: 'sendText',
        },

        // ---------------- Conversation Operations ----------------
        {
          displayName: 'Operation',
          name: 'operation',
          type: 'options',
          noDataExpression: true,
          displayOptions: { show: { resource: ['conversation'] } },
          options: [
            { name: 'List Conversations', value: 'list', action: 'List recent conversations' },
            { name: 'Get Group Members', value: 'getMembers', action: 'List members of a WeChat group' },
            { name: 'Mark Read', value: 'markRead', action: 'Mark a conversation as read' },
            { name: 'Sync History', value: 'syncHistory', action: 'Backfill older conversation messages' },
          ],
          default: 'list',
        },

        // ---------------- Contact Operations ----------------
        {
          displayName: 'Operation',
          name: 'operation',
          type: 'options',
          noDataExpression: true,
          displayOptions: { show: { resource: ['contact'] } },
          options: [
            { name: 'List / Search Contacts', value: 'list', action: 'Search contacts and groups' },
          ],
          default: 'list',
        },

        // ---------------- Account Operations ----------------
        {
          displayName: 'Operation',
          name: 'operation',
          type: 'options',
          noDataExpression: true,
          displayOptions: { show: { resource: ['account'] } },
          options: [
            { name: 'List Accounts', value: 'list', action: 'List all WeChat accounts' },
            { name: 'Get Account', value: 'get', action: 'Get details for a WeChat account' },
            { name: 'Start QR Login', value: 'startQrLogin', action: 'Initiate QR code login' },
            { name: 'Get Login QR', value: 'getLoginQr', action: 'Check QR login state and image' },
          ],
          default: 'list',
        },

        // ---------------- Webhook Operations ----------------
        {
          displayName: 'Operation',
          name: 'operation',
          type: 'options',
          noDataExpression: true,
          displayOptions: { show: { resource: ['webhook'] } },
          options: [
            { name: 'List Webhooks', value: 'list', action: 'List configured webhooks' },
            { name: 'Create / Update Webhook', value: 'upsert', action: 'Create or update a webhook' },
            { name: 'Delete Webhook', value: 'delete', action: 'Delete a webhook' },
            { name: 'Send Test Event', value: 'test', action: 'Send a synthetic webhook test event' },
          ],
          default: 'list',
        },

        // ---------------- Shared Account ID ----------------
        {
          displayName: 'Account ID',
          name: 'accountId',
          type: 'string',
          required: true,
          default: '',
          placeholder: 'acc_...',
          description: 'ChatAPI WeChat account ID (from Account: List Accounts)',
          displayOptions: {
            show: {
              resource: ['message', 'conversation', 'contact', 'account'],
            },
            hide: {
              resource: ['account'],
              operation: ['list'],
            },
          },
        },

        // ---------------- Conversation ID ----------------
        {
          displayName: 'Conversation ID',
          name: 'conversationId',
          type: 'string',
          required: true,
          default: '',
          placeholder: '12345678@chatroom or wxid_... or filehelper',
          description: 'Target contact wxid, group @chatroom ID, or filehelper',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['sendText', 'sendImage', 'sendFile'],
            },
          },
        },
        {
          displayName: 'Conversation ID',
          name: 'conversationId',
          type: 'string',
          required: true,
          default: '',
          placeholder: '12345678@chatroom',
          displayOptions: {
            show: {
              resource: ['conversation'],
              operation: ['getMembers', 'markRead', 'syncHistory'],
            },
          },
        },
        {
          displayName: 'Conversation ID (Optional)',
          name: 'conversationIdOptional',
          type: 'string',
          default: '',
          description: 'Filter message history to a single contact or @chatroom group',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['list'],
            },
          },
        },

        // ---------------- Send Text Fields ----------------
        {
          displayName: 'Text',
          name: 'text',
          type: 'string',
          typeOptions: { rows: 4 },
          required: true,
          default: '',
          description: 'Message text to send (up to 4096 characters)',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['sendText'],
            },
          },
        },
        {
          displayName: 'Additional Fields',
          name: 'additionalFields',
          type: 'collection',
          placeholder: 'Add Field',
          default: {},
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['sendText'],
            },
          },
          options: [
            {
              displayName: 'Mentions (Comma-Separated wxids)',
              name: 'mentions',
              type: 'string',
              default: '',
              placeholder: 'wxid_abc,wxid_def or notify@all',
              description: 'Group member wxids to @mention (use notify@all for @All)',
            },
            {
              displayName: 'Reply To Message ID',
              name: 'replyToMessageId',
              type: 'string',
              default: '',
              description: 'Quote/reply to an existing message_id in the same conversation',
            },
            {
              displayName: 'Client Message ID',
              name: 'clientMessageId',
              type: 'string',
              default: '',
              description: 'Optional idempotency key to prevent duplicate sends on retry',
            },
          ],
        },

        // ---------------- Send Image / File Fields ----------------
        {
          displayName: 'Media ID (Optional if Base64 Provided)',
          name: 'mediaId',
          type: 'string',
          default: '',
          description: 'Existing ChatAPI media_id; leave empty if providing Data Base64 below',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['sendImage', 'sendFile'],
            },
          },
        },
        {
          displayName: 'Data Base64',
          name: 'dataBase64',
          type: 'string',
          typeOptions: { rows: 3 },
          default: '',
          description: 'Raw base64 or data URI bytes to upload and send automatically',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['sendImage', 'sendFile'],
            },
          },
        },
        {
          displayName: 'Filename',
          name: 'filename',
          type: 'string',
          default: '',
          placeholder: 'quote.pdf or qc-photo.png',
          description: 'Filename shown in WeChat (recommended for Send File)',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['sendImage', 'sendFile'],
            },
          },
        },

        // ---------------- Message ID (Fetch Media / Revoke) ----------------
        {
          displayName: 'Message ID',
          name: 'messageId',
          type: 'string',
          required: true,
          default: '',
          description: 'ChatAPI message ID',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['fetchMedia', 'revoke'],
            },
          },
        },

        // ---------------- List Messages Options ----------------
        {
          displayName: 'Direction',
          name: 'direction',
          type: 'options',
          options: [
            { name: 'All', value: '' },
            { name: 'Inbound Only', value: 'inbound' },
            { name: 'Outbound Only', value: 'outbound' },
          ],
          default: '',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['list'],
            },
          },
        },
        {
          displayName: 'Limit',
          name: 'limit',
          type: 'number',
          typeOptions: { minValue: 1, maxValue: 200 },
          default: 50,
          displayOptions: {
            show: {
              resource: ['message', 'conversation', 'contact'],
              operation: ['list'],
            },
          },
        },
        {
          displayName: 'Before Cursor',
          name: 'before',
          type: 'string',
          default: '',
          description: 'Pagination cursor from previous next_before',
          displayOptions: {
            show: {
              resource: ['message'],
              operation: ['list'],
            },
          },
        },

        // ---------------- Conversation List & Sync Options ----------------
        {
          displayName: 'Unread Only',
          name: 'unreadOnly',
          type: 'boolean',
          default: false,
          displayOptions: {
            show: {
              resource: ['conversation'],
              operation: ['list'],
            },
          },
        },
        {
          displayName: 'Conversation Kind',
          name: 'kind',
          type: 'options',
          options: [
            { name: 'All', value: '' },
            { name: 'Group Chats', value: 'group' },
            { name: 'Direct Chats', value: 'direct' },
            { name: 'OpenIM (WeCom External)', value: 'openim' },
            { name: 'File Helper', value: 'file_helper' },
          ],
          default: '',
          displayOptions: {
            show: {
              resource: ['conversation'],
              operation: ['list'],
            },
          },
        },
        {
          displayName: 'Force Live Refresh',
          name: 'refresh',
          type: 'boolean',
          default: false,
          displayOptions: {
            show: {
              resource: ['conversation', 'contact'],
              operation: ['list'],
            },
          },
        },
        {
          displayName: 'History Count',
          name: 'count',
          type: 'number',
          typeOptions: { minValue: 1, maxValue: 200 },
          default: 50,
          displayOptions: {
            show: {
              resource: ['conversation'],
              operation: ['syncHistory'],
            },
          },
        },

        // ---------------- Contact Search ----------------
        {
          displayName: 'Search Query',
          name: 'query',
          type: 'string',
          default: '',
          placeholder: 'Supplier name, remark, group name, or wxid',
          displayOptions: {
            show: {
              resource: ['contact'],
              operation: ['list'],
            },
          },
        },

        // ---------------- Webhook Management Fields ----------------
        {
          displayName: 'Webhook ID',
          name: 'webhookId',
          type: 'string',
          required: true,
          default: '',
          placeholder: 'n8n-supplier-hook',
          displayOptions: {
            show: {
              resource: ['webhook'],
              operation: ['upsert', 'delete', 'test'],
            },
          },
        },
        {
          displayName: 'Callback URL',
          name: 'webhookUrl',
          type: 'string',
          required: true,
          default: '',
          placeholder: 'https://n8n.example.com/webhook/...',
          displayOptions: {
            show: {
              resource: ['webhook'],
              operation: ['upsert'],
            },
          },
        },
        {
          displayName: 'Signing Secret',
          name: 'webhookSecret',
          type: 'string',
          typeOptions: { password: true },
          default: '',
          description: 'HMAC-SHA256 signing secret (required when creating a new webhook)',
          displayOptions: {
            show: {
              resource: ['webhook'],
              operation: ['upsert'],
            },
          },
        },
        {
          displayName: 'Event Kinds',
          name: 'webhookKinds',
          type: 'multiOptions',
          options: [
            { name: 'message.received', value: 'message.received' },
            { name: 'message.sent', value: 'message.sent' },
            { name: 'message.media_ready', value: 'message.media_ready' },
            { name: 'login.state', value: 'login.state' },
            { name: 'account.status', value: 'account.status' },
          ],
          default: ['message.received'],
          displayOptions: {
            show: {
              resource: ['webhook'],
              operation: ['upsert'],
            },
          },
        },
        {
          displayName: 'Enabled',
          name: 'webhookEnabled',
          type: 'boolean',
          default: true,
          displayOptions: {
            show: {
              resource: ['webhook'],
              operation: ['upsert'],
            },
          },
        },
      ],
    };
  }

  async execute() {
    const items = this.getInputData();
    const creds = await this.getCredentials('chatApiWechatApi');
    const baseUrl = normalizeBaseUrl(creds.apiBaseUrl);
    const apiKey = String(creds.apiKey || '').trim();
    const returnData = [];

    const apiRequest = async (method, path, { qs, body } = {}) => {
      const options = {
        method,
        url: `${baseUrl}${path}`,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
        json: true,
      };
      if (qs) {
        const cleanQs = {};
        for (const [k, v] of Object.entries(qs)) {
          if (v !== undefined && v !== null && v !== '') cleanQs[k] = v;
        }
        if (Object.keys(cleanQs).length) options.qs = cleanQs;
      }
      if (body !== undefined) {
        options.headers['Content-Type'] = 'application/json';
        options.body = body;
      }
      return this.helpers.httpRequest(options);
    };

    const uploadBase64Media = async (dataBase64, filename) => {
      const { mimeType, bytes } = decodeBase64(dataBase64);
      const res = await this.helpers.httpRequest({
        method: 'POST',
        url: `${baseUrl}/v1/media`,
        qs: { filename: filename || 'upload.bin' },
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
          'Content-Type': mimeType,
        },
        body: bytes,
        json: true,
      });
      const id = res?.media_id || res?.id;
      if (!id) throw new Error('ChatAPI /v1/media upload did not return a media_id');
      return id;
    };

    for (let i = 0; i < items.length; i++) {
      try {
        const resource = this.getNodeParameter('resource', i);
        const operation = this.getNodeParameter('operation', i);
        let response;

        if (resource === 'account') {
          if (operation === 'list') {
            response = await apiRequest('GET', '/v1/accounts');
          } else {
            const accountId = this.getNodeParameter('accountId', i);
            if (operation === 'get') {
              response = await apiRequest('GET', `/v1/accounts/${enc(accountId)}`);
            } else if (operation === 'startQrLogin') {
              response = await apiRequest('POST', `/v1/accounts/${enc(accountId)}/login`);
            } else if (operation === 'getLoginQr') {
              response = await apiRequest('GET', `/v1/accounts/${enc(accountId)}/login/qr`);
            }
          }
        } else if (resource === 'contact') {
          const accountId = this.getNodeParameter('accountId', i);
          const q = String(this.getNodeParameter('query', i, '') || '').trim();
          const refresh = this.getNodeParameter('refresh', i, false);
          const limit = this.getNodeParameter('limit', i, 50);
          const res = await apiRequest('GET', `/v1/accounts/${enc(accountId)}/contacts`, {
            qs: { q, refresh: refresh ? '1' : undefined },
          });
          let list = Array.isArray(res?.items) ? res.items : [];
          if (q) {
            const needle = q.toLowerCase();
            list = list.filter((c) =>
              [c?.display_name, c?.nickname, c?.remark, c?.alias, c?.wxid, c?.contact_id, c?.id]
                .some((v) => typeof v === 'string' && v.toLowerCase().includes(needle)),
            );
          }
          response = {
            ...res,
            count: list.length,
            total: list.length,
            truncated: list.length > limit,
            items: list.slice(0, limit),
          };
        } else if (resource === 'conversation') {
          const accountId = this.getNodeParameter('accountId', i);
          if (operation === 'list') {
            const refresh = this.getNodeParameter('refresh', i, false);
            const unreadOnly = this.getNodeParameter('unreadOnly', i, false);
            const kind = this.getNodeParameter('kind', i, '');
            const limit = this.getNodeParameter('limit', i, 50);
            const res = await apiRequest('GET', `/v1/accounts/${enc(accountId)}/conversations`, {
              qs: { refresh: refresh ? '1' : undefined },
            });
            let list = Array.isArray(res?.items) ? res.items : [];
            if (unreadOnly) list = list.filter((c) => (c?.unread_count ?? 0) > 0);
            if (kind) list = list.filter((c) => c?.kind === kind);
            response = { ...res, total: list.length, truncated: list.length > limit, items: list.slice(0, limit) };
          } else if (operation === 'getMembers') {
            const cid = this.getNodeParameter('conversationId', i);
            response = await apiRequest('GET', `/v1/accounts/${enc(accountId)}/conversations/${enc(cid)}/members`);
          } else if (operation === 'markRead') {
            const cid = this.getNodeParameter('conversationId', i);
            response = await apiRequest('POST', `/v1/accounts/${enc(accountId)}/conversations/${enc(cid)}/read`);
          } else if (operation === 'syncHistory') {
            const cid = this.getNodeParameter('conversationId', i);
            const count = this.getNodeParameter('count', i, 50);
            response = await apiRequest(
              'POST',
              `/v1/accounts/${enc(accountId)}/conversations/${enc(cid)}/history/sync`,
              { body: { count } },
            );
          }
        } else if (resource === 'message') {
          const accountId = this.getNodeParameter('accountId', i);
          if (operation === 'list') {
            const cid = this.getNodeParameter('conversationIdOptional', i, '');
            const direction = String(this.getNodeParameter('direction', i, '') || '').trim();
            const before = this.getNodeParameter('before', i, '');
            const limit = this.getNodeParameter('limit', i, 50);
            const res = await apiRequest('GET', `/v1/accounts/${enc(accountId)}/messages`, {
              qs: { conversation_id: cid, direction, before, limit },
            });
            if (direction && Array.isArray(res?.items)) {
              const filtered = res.items.filter((m) => m?.direction === direction);
              response = { ...res, items: filtered };
            } else {
              response = res;
            }
          } else if (operation === 'sendText') {
            const cid = this.getNodeParameter('conversationId', i);
            const text = this.getNodeParameter('text', i);
            const extra = this.getNodeParameter('additionalFields', i, {});
            const body = { conversation_id: cid, content_type: 'text', text };
            if (extra.mentions) {
              const list = String(extra.mentions)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              if (list.length) body.mentions = list;
            }
            if (extra.replyToMessageId) body.reply_to_message_id = String(extra.replyToMessageId).trim();
            if (extra.clientMessageId) body.client_message_id = String(extra.clientMessageId).trim();
            response = await apiRequest('POST', `/v1/accounts/${enc(accountId)}/messages`, { body });
          } else if (operation === 'sendImage' || operation === 'sendFile') {
            const cid = this.getNodeParameter('conversationId', i);
            let mediaId = String(this.getNodeParameter('mediaId', i, '')).trim();
            const dataBase64 = String(this.getNodeParameter('dataBase64', i, '')).trim();
            const filename = String(this.getNodeParameter('filename', i, '')).trim();
            if (!mediaId && !dataBase64) {
              throw new Error('Provide either Media ID or Data Base64');
            }
            if (!mediaId) {
              mediaId = await uploadBase64Media(
                dataBase64,
                filename || (operation === 'sendImage' ? 'image.png' : 'attachment.bin'),
              );
            }
            const body = {
              conversation_id: cid,
              content_type: operation === 'sendImage' ? 'image' : 'file',
              media_id: mediaId,
            };
            if (operation === 'sendFile' && filename) body.filename = filename;
            response = await apiRequest('POST', `/v1/accounts/${enc(accountId)}/messages`, { body });
          } else if (operation === 'fetchMedia') {
            const mid = this.getNodeParameter('messageId', i);
            response = await apiRequest('POST', `/v1/accounts/${enc(accountId)}/messages/${enc(mid)}/media/fetch`);
          } else if (operation === 'revoke') {
            const mid = this.getNodeParameter('messageId', i);
            response = await apiRequest('POST', `/v1/accounts/${enc(accountId)}/messages/${enc(mid)}/revoke`);
          }
        } else if (resource === 'webhook') {
          if (operation === 'list') {
            response = await apiRequest('GET', '/v1/webhooks');
          } else if (operation === 'upsert') {
            const wid = this.getNodeParameter('webhookId', i);
            const url = this.getNodeParameter('webhookUrl', i);
            const secret = this.getNodeParameter('webhookSecret', i, '');
            const kinds = this.getNodeParameter('webhookKinds', i, ['message.received']);
            const enabled = this.getNodeParameter('webhookEnabled', i, true);
            const body = { url, kinds, enabled };
            if (secret) body.secret = secret;
            response = await apiRequest('PUT', `/v1/webhooks/${enc(wid)}`, { body });
          } else if (operation === 'delete') {
            const wid = this.getNodeParameter('webhookId', i);
            response = await apiRequest('DELETE', `/v1/webhooks/${enc(wid)}`);
          } else if (operation === 'test') {
            const wid = this.getNodeParameter('webhookId', i);
            response = await apiRequest('POST', `/v1/webhooks/${enc(wid)}/test`);
          }
        }

        returnData.push({
          json: typeof response === 'object' && response !== null ? response : { result: response },
          pairedItem: { item: i },
        });
      } catch (err) {
        if (this.continueOnFail && this.continueOnFail()) {
          returnData.push({
            json: { error: err instanceof Error ? err.message : String(err) },
            pairedItem: { item: i },
          });
          continue;
        }
        throw err;
      }
    }

    return [returnData];
  }
}

exports.ChatApiWechat = ChatApiWechat;
