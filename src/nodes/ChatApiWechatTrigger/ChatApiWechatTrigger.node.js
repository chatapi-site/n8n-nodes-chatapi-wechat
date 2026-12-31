'use strict';

const crypto = require('node:crypto');

function normalizeBaseUrl(raw) {
  return String(raw || 'https://chatapi.site').trim().replace(/\/+$/, '');
}

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? String(v[0] || '') : String(v || '');
    }
  }
  return '';
}

function verifyChatApiSignature(rawBodyBuffer, sigHeader, timestampHeader, secret) {
  if (!secret) return true;
  if (!sigHeader) return false;
  const cleaned = String(sigHeader).replace(/^sha256=/i, '').trim();
  const payload = timestampHeader
    ? Buffer.concat([Buffer.from(`${String(timestampHeader).trim()}.`, 'utf8'), rawBodyBuffer])
    : rawBodyBuffer;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(cleaned, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

class ChatApiWechatTrigger {
  constructor() {
    this.description = {
      displayName: 'ChatAPI WeChat Trigger',
      name: 'chatApiWechatTrigger',
      icon: 'file:chatapi.svg',
      group: ['trigger'],
      version: 1,
      subtitle: '={{($parameter["events"] || ["message.received"]).join(", ")}}',
      description: 'Starts a workflow whenever a Personal WeChat message or event arrives from ChatAPI',
      defaults: {
        name: 'ChatAPI WeChat Trigger',
      },
      inputs: [],
      outputs: ['main'],
      credentials: [
        {
          name: 'chatApiWechatApi',
          required: false,
        },
      ],
      webhooks: [
        {
          name: 'default',
          httpMethod: 'POST',
          responseMode: 'onReceived',
          path: 'webhook',
        },
      ],
      properties: [
        {
          displayName: 'Events',
          name: 'events',
          type: 'multiOptions',
          options: [
            { name: 'Message Received (Inbound)', value: 'message.received' },
            { name: 'Message Sent (Outbound)', value: 'message.sent' },
            { name: 'Message Media Ready', value: 'message.media_ready' },
            { name: 'Login State Changed', value: 'login.state' },
            { name: 'Account Status Changed', value: 'account.status' },
          ],
          default: ['message.received'],
          required: true,
          description: 'ChatAPI webhook event kinds to trigger on',
        },
        {
          displayName: 'Ignore Self / Outbound Messages',
          name: 'ignoreSelf',
          type: 'boolean',
          default: true,
          description: 'Skip outbound messages sent by your own WeChat account to prevent reply loops',
        },
        {
          displayName: 'Group Chats Only (@chatroom)',
          name: 'groupsOnly',
          type: 'boolean',
          default: false,
          description: 'Only trigger for WeChat group chats (conversation_id ending in @chatroom)',
        },
        {
          displayName: 'Filter Account ID (Optional)',
          name: 'accountIdFilter',
          type: 'string',
          default: '',
          placeholder: 'acc_...',
          description: 'Only accept events from this ChatAPI account_id',
        },
        {
          displayName: 'Verify HMAC-SHA256 Signature',
          name: 'verifySignature',
          type: 'boolean',
          default: true,
          description: 'Validate X-ChatAPI-Signature using the secret from credentials or the override field below',
        },
        {
          displayName: 'Webhook Secret Override (Optional)',
          name: 'webhookSecretOverride',
          type: 'string',
          typeOptions: { password: true },
          default: '',
          description: 'Optional HMAC secret if you are not attaching ChatAPI WeChat API credentials',
        },
        {
          displayName: 'Auto-Register Webhook in ChatAPI',
          name: 'autoRegisterWebhook',
          type: 'boolean',
          default: false,
          description: 'Automatically register/remove this n8n webhook URL in ChatAPI when the workflow is activated/deactivated (requires public HTTPS n8n URL and credentials)',
        },
        {
          displayName: 'Webhook Slug',
          name: 'webhookSlug',
          type: 'string',
          default: 'n8n-wechat-trigger',
          displayOptions: { show: { autoRegisterWebhook: [true] } },
          description: 'Unique webhook ID slug created in ChatAPI via PUT /v1/webhooks/{slug}',
        },
      ],
    };

    this.webhookMethods = {
      default: {
        async checkExists() {
          const auto = this.getNodeParameter('autoRegisterWebhook', false);
          if (!auto) return true;
          const creds = await this.getCredentials('chatApiWechatApi');
          const baseUrl = normalizeBaseUrl(creds.apiBaseUrl);
          const slug = String(this.getNodeParameter('webhookSlug', 'n8n-wechat-trigger')).trim();
          const webhookUrl = this.getNodeWebhookUrl('default');
          try {
            const existing = await this.helpers.httpRequest({
              method: 'GET',
              url: `${baseUrl}/v1/webhooks/${encodeURIComponent(slug)}`,
              headers: { Authorization: `Bearer ${creds.apiKey}`, Accept: 'application/json' },
              json: true,
            });
            const hook = existing?.webhook || existing;
            return Boolean(hook && hook.url === webhookUrl && hook.enabled);
          } catch {
            return false;
          }
        },
        async create() {
          const auto = this.getNodeParameter('autoRegisterWebhook', false);
          if (!auto) return true;
          const creds = await this.getCredentials('chatApiWechatApi');
          const baseUrl = normalizeBaseUrl(creds.apiBaseUrl);
          const slug = String(this.getNodeParameter('webhookSlug', 'n8n-wechat-trigger')).trim();
          const events = this.getNodeParameter('events', ['message.received']);
          const accountIdFilter = String(this.getNodeParameter('accountIdFilter', '')).trim();
          const secret =
            String(this.getNodeParameter('webhookSecretOverride', '')).trim() ||
            String(creds.webhookSecret || '').trim();
          const webhookUrl = this.getNodeWebhookUrl('default');
          const body = {
            url: webhookUrl,
            kinds: events,
            enabled: true,
          };
          if (secret) body.secret = secret;
          if (accountIdFilter) body.filters = { account_ids: [accountIdFilter] };

          await this.helpers.httpRequest({
            method: 'PUT',
            url: `${baseUrl}/v1/webhooks/${encodeURIComponent(slug)}`,
            headers: {
              Authorization: `Bearer ${creds.apiKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body,
            json: true,
          });
          return true;
        },
        async delete() {
          const auto = this.getNodeParameter('autoRegisterWebhook', false);
          if (!auto) return true;
          const creds = await this.getCredentials('chatApiWechatApi');
          const baseUrl = normalizeBaseUrl(creds.apiBaseUrl);
          const slug = String(this.getNodeParameter('webhookSlug', 'n8n-wechat-trigger')).trim();
          try {
            await this.helpers.httpRequest({
              method: 'DELETE',
              url: `${baseUrl}/v1/webhooks/${encodeURIComponent(slug)}`,
              headers: { Authorization: `Bearer ${creds.apiKey}`, Accept: 'application/json' },
              json: true,
            });
          } catch {
            // Ignore already-deleted webhook
          }
          return true;
        },
      },
    };
  }

  async webhook() {
    const req = this.getRequestObject();
    const res = this.getResponseObject();
    const headers = this.getHeaderData() || req.headers || {};
    const body = this.getBodyData() || req.body || {};

    const verifySig = this.getNodeParameter('verifySignature', true);
    let secret = String(this.getNodeParameter('webhookSecretOverride', '') || '').trim();
    if (!secret) {
      try {
        const creds = await this.getCredentials('chatApiWechatApi');
        secret = String(creds?.webhookSecret || '').trim();
      } catch {
        // Optional credentials not configured
      }
    }

    if (verifySig && secret) {
      const rawBuf = Buffer.isBuffer(req.rawBody)
        ? req.rawBody
        : typeof req.rawBody === 'string'
          ? Buffer.from(req.rawBody, 'utf8')
          : Buffer.from(JSON.stringify(body), 'utf8');
      const sigHeader = getHeader(headers, 'x-chatapi-signature');
      const tsHeader = getHeader(headers, 'x-chatapi-timestamp');
      if (!verifyChatApiSignature(rawBuf, sigHeader, tsHeader, secret)) {
        if (res && typeof res.status === 'function') {
          res.status(401).json({ error: 'invalid_signature' });
        }
        return { noWebhookResponse: true };
      }
    }

    const allowedEvents = this.getNodeParameter('events', ['message.received']);
    const ignoreSelf = this.getNodeParameter('ignoreSelf', true);
    const groupsOnly = this.getNodeParameter('groupsOnly', false);
    const accountIdFilter = String(this.getNodeParameter('accountIdFilter', '') || '').trim();

    const kind = String(
      body.kind || getHeader(headers, 'x-chatapi-event') || body.event || '',
    ).trim();
    const payload = body.payload || body.message || {};
    const accountId = String(body.account_id || payload.account_id || '').trim();

    if (Array.isArray(allowedEvents) && allowedEvents.length > 0 && kind && !allowedEvents.includes(kind)) {
      return { webhookResponse: { ignored: true, reason: 'event_filtered' } };
    }
    if (accountIdFilter && accountId && accountId !== accountIdFilter) {
      return { webhookResponse: { ignored: true, reason: 'account_filtered' } };
    }
    if (ignoreSelf && (payload.direction === 'outbound' || payload.is_self === true)) {
      return { webhookResponse: { ignored: true, reason: 'self_message' } };
    }
    const conversationId = String(payload.conversation_id || '').trim();
    if (groupsOnly && !conversationId.endsWith('@chatroom')) {
      return { webhookResponse: { ignored: true, reason: 'non_group_filtered' } };
    }

    const normalized = {
      event_id: body.event_id || getHeader(headers, 'x-chatapi-event-id') || '',
      kind,
      account_id: accountId,
      occurred_at: body.occurred_at || payload.created_at || new Date().toISOString(),
      is_group: conversationId.endsWith('@chatroom'),
      ...payload,
      raw_envelope: body,
    };

    return {
      workflowData: [this.helpers.returnJsonArray([normalized])],
    };
  }
}

exports.ChatApiWechatTrigger = ChatApiWechatTrigger;
exports.verifyChatApiSignature = verifyChatApiSignature;
