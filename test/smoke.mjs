import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ChatApiWechatApi } = require('../dist/credentials/ChatApiWechatApi.credentials.js');
const { ChatApiWechat } = require('../dist/nodes/ChatApiWechat/ChatApiWechat.node.js');
const { ChatApiWechatTrigger } = require('../dist/nodes/ChatApiWechatTrigger/ChatApiWechatTrigger.node.js');

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

async function mockHttpRequest(options) {
  const url = new URL(options.url);
  if (options.qs) {
    for (const [k, v] of Object.entries(options.qs)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  const init = {
    method: options.method || 'GET',
    headers: options.headers || {},
  };
  if (options.body !== undefined) {
    init.body = Buffer.isBuffer(options.body) ? options.body : JSON.stringify(options.body);
  }
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}

async function main() {
  // 1. Validate credential & node metadata
  const cred = new ChatApiWechatApi();
  assert.equal(cred.name, 'chatApiWechatApi');
  assert.equal(cred.test.request.url, '/v1/accounts');

  const actionNode = new ChatApiWechat();
  assert.equal(actionNode.description.name, 'chatApiWechat');
  assert.equal(actionNode.description.usableAsTool, true);

  const triggerNode = new ChatApiWechatTrigger();
  assert.equal(triggerNode.description.name, 'chatApiWechatTrigger');

  // 2. Spin up mock ChatAPI REST server
  const calls = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      const isJson = String(req.headers['content-type'] || '').includes('application/json');
      const body = raw.length ? (isJson ? JSON.parse(raw.toString('utf8')) : raw) : null;
      calls.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/v1/accounts') {
        res.end(JSON.stringify({ items: [{ id: 'acc_1', state: 'online', display_name: 'Sourcing' }] }));
        return;
      }
      if (req.url.startsWith('/v1/accounts/acc_1/contacts')) {
        res.end(JSON.stringify({
          items: [
            { id: 'wxid_sz', wxid: 'wxid_sz', display_name: 'Shenzhen PCBA Factory', remark: 'PCB' },
            { id: 'wxid_other', wxid: 'wxid_other', display_name: 'Shanghai Forwarder', remark: 'Logistics' },
          ],
        }));
        return;
      }
      if (req.url.startsWith('/v1/accounts/acc_1/messages') && req.method === 'GET') {
        res.end(JSON.stringify({
          items: [
            { id: 'm1', direction: 'inbound', text: 'FOB USD 3.40' },
            { id: 'm2', direction: 'outbound', text: 'Confirmed' },
          ],
        }));
        return;
      }
      if (req.url === '/v1/webhooks/n8n-hook-1' && req.method === 'PUT') {
        res.end(JSON.stringify({ webhook: { id: 'n8n-hook-1', url: body.url, enabled: body.enabled } }));
        return;
      }
      if (req.url === '/v1/webhooks/n8n-hook-1' && req.method === 'GET') {
        res.end(JSON.stringify({ webhook: { id: 'n8n-hook-1', url: 'https://n8n.example.com/webhook/chatapi', enabled: true } }));
        return;
      }
      if (req.url === '/v1/webhooks/n8n-hook-1' && req.method === 'DELETE') {
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (req.url.startsWith('/v1/media')) {
        res.end(JSON.stringify({ media_id: 'med_uploaded_1' }));
        return;
      }
      if (req.url === '/v1/accounts/acc_1/messages') {
        res.end(JSON.stringify({ id: 'msg_sent_1', status: 'sent', echo: body }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'not_found' }));
    });
  });

  const port = await listen(server);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 3. Test Account -> List
    const ctxList = {
      getInputData: () => [{ json: {} }],
      getCredentials: async () => ({ apiBaseUrl: baseUrl, apiKey: 'test-key' }),
      getNodeParameter: (name) => ({ resource: 'account', operation: 'list' }[name]),
      helpers: { httpRequest: mockHttpRequest },
    };
    const [listOut] = await actionNode.execute.call(ctxList);
    assert.equal(listOut[0].json.items[0].id, 'acc_1');

    // 4. Test Message -> Send Text with @mentions
    const ctxSendText = {
      getInputData: () => [{ json: {} }],
      getCredentials: async () => ({ apiBaseUrl: baseUrl, apiKey: 'test-key' }),
      getNodeParameter: (name, _i, fallback) =>
        ({
          resource: 'message',
          operation: 'sendText',
          accountId: 'acc_1',
          conversationId: '8888@chatroom',
          text: 'Please confirm FOB Shenzhen lead time.',
          additionalFields: { mentions: 'wxid_lin, notify@all', replyToMessageId: 'msg_prev' },
        }[name] ?? fallback),
      helpers: { httpRequest: mockHttpRequest },
    };
    const [sendOut] = await actionNode.execute.call(ctxSendText);
    assert.equal(sendOut[0].json.id, 'msg_sent_1');
    assert.deepEqual(sendOut[0].json.echo.mentions, ['wxid_lin', 'notify@all']);
    assert.equal(sendOut[0].json.echo.content_type, 'text');

    // 5. Test Message -> Send File with auto base64 upload
    const ctxSendFile = {
      getInputData: () => [{ json: {} }],
      getCredentials: async () => ({ apiBaseUrl: baseUrl, apiKey: 'test-key' }),
      getNodeParameter: (name, _i, fallback) =>
        ({
          resource: 'message',
          operation: 'sendFile',
          accountId: 'acc_1',
          conversationId: '8888@chatroom',
          mediaId: '',
          dataBase64: Buffer.from('hello pdf').toString('base64'),
          filename: 'PO-2026.pdf',
        }[name] ?? fallback),
      helpers: { httpRequest: mockHttpRequest },
    };
    const [fileOut] = await actionNode.execute.call(ctxSendFile);
    assert.equal(fileOut[0].json.echo.content_type, 'file');
    assert.equal(fileOut[0].json.echo.media_id, 'med_uploaded_1');
    assert.equal(fileOut[0].json.echo.filename, 'PO-2026.pdf');

    // 6. Test Trigger with valid timestamped HMAC + groupsOnly
    const secret = 'whsec_test_secret';
    const ts = String(Math.floor(Date.now() / 1000));
    const envelope = {
      type: 'event',
      event_id: 'evt_1',
      account_id: 'acc_1',
      kind: 'message.received',
      payload: {
        id: 'msg_in_1',
        conversation_id: '8888@chatroom',
        conversation_name: 'Shenzhen PCBA Group',
        sender_name: 'Linda',
        direction: 'inbound',
        content_type: 'text',
        text: 'Sample ready for inspection',
      },
    };
    const rawBody = Buffer.from(JSON.stringify(envelope), 'utf8');
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${rawBody.toString('utf8')}`).digest('hex');

    let rejectedStatus = 0;
    const makeTriggerCtx = (headers, overrides = {}) => ({
      getRequestObject: () => ({ rawBody, headers, body: envelope }),
      getResponseObject: () => ({
        status: (code) => {
          rejectedStatus = code;
          return { json: () => {} };
        },
      }),
      getHeaderData: () => headers,
      getBodyData: () => envelope,
      getCredentials: async () => ({ apiBaseUrl: baseUrl, apiKey: 'test-key', webhookSecret: secret }),
      getNodeParameter: (name, fallback) =>
        ({
          events: ['message.received'],
          ignoreSelf: true,
          groupsOnly: true,
          accountIdFilter: '',
          verifySignature: true,
          webhookSecretOverride: '',
          ...overrides,
        }[name] ?? fallback),
      helpers: { returnJsonArray: (arr) => arr.map((json) => ({ json })) },
    });

    const trigOk = await triggerNode.webhook.call(
      makeTriggerCtx({
        'x-chatapi-event': 'message.received',
        'x-chatapi-timestamp': ts,
        'x-chatapi-signature': `sha256=${sig}`,
      }),
    );
    assert.equal(trigOk.workflowData[0][0].json.text, 'Sample ready for inspection');
    assert.equal(trigOk.workflowData[0][0].json.is_group, true);

    // 7. Test Trigger rejects bad HMAC
    const trigBad = await triggerNode.webhook.call(
      makeTriggerCtx({
        'x-chatapi-event': 'message.received',
        'x-chatapi-timestamp': ts,
        'x-chatapi-signature': 'sha256=deadbeef',
      }),
    );
    assert.equal(trigBad.noWebhookResponse, true);
    assert.equal(rejectedStatus, 401);

    // 8. Test Trigger webhookMethods checkExists/create/delete against wrapped { webhook: {...} } response
    const wmCtx = {
      getCredentials: async () => ({ apiBaseUrl: baseUrl, apiKey: 'test-key', webhookSecret: secret }),
      getNodeParameter: (name, fallback) =>
        ({
          autoRegisterWebhook: true,
          webhookSlug: 'n8n-hook-1',
          events: ['message.received'],
          accountIdFilter: '',
          webhookSecretOverride: '',
        }[name] ?? fallback),
      getNodeWebhookUrl: () => 'https://n8n.example.com/webhook/chatapi',
      helpers: { httpRequest: mockHttpRequest },
    };
    assert.equal(await triggerNode.webhookMethods.default.create.call(wmCtx), true);
    assert.equal(await triggerNode.webhookMethods.default.checkExists.call(wmCtx), true);
    assert.equal(await triggerNode.webhookMethods.default.delete.call(wmCtx), true);

    // 9. Test Contact search & Message direction filtering even when server returns unfiltered items
    const ctxContacts = {
      getInputData: () => [{ json: {} }],
      getCredentials: async () => ({ apiBaseUrl: baseUrl, apiKey: 'test-key' }),
      getNodeParameter: (name, _i, fallback) =>
        ({ resource: 'contact', operation: 'list', accountId: 'acc_1', query: 'shenzhen', refresh: false, limit: 50 }[name] ?? fallback),
      helpers: { httpRequest: mockHttpRequest },
    };
    const [contactOut] = await actionNode.execute.call(ctxContacts);
    assert.equal(contactOut[0].json.items.length, 1);
    assert.equal(contactOut[0].json.items[0].wxid, 'wxid_sz');

    const ctxMsgs = {
      getInputData: () => [{ json: {} }],
      getCredentials: async () => ({ apiBaseUrl: baseUrl, apiKey: 'test-key' }),
      getNodeParameter: (name, _i, fallback) =>
        ({ resource: 'message', operation: 'list', accountId: 'acc_1', conversationIdOptional: '', direction: 'inbound', before: '', limit: 50 }[name] ?? fallback),
      helpers: { httpRequest: mockHttpRequest },
    };
    const [msgOut] = await actionNode.execute.call(ctxMsgs);
    assert.equal(msgOut[0].json.items.length, 1);
    assert.equal(msgOut[0].json.items[0].id, 'm1');

    // 10. Test synthetic webhook.test event is gracefully ignored (HTTP 200)
    const testEnv = { event_id: 'evt_test', kind: 'webhook.test', account_id: 'test', payload: { message: 'ok' } };
    const testRaw = Buffer.from(JSON.stringify(testEnv), 'utf8');
    const testSig = crypto.createHmac('sha256', secret).update(`${ts}.${testRaw.toString('utf8')}`).digest('hex');
    const trigTest = await triggerNode.webhook.call({
      ...makeTriggerCtx(
        { 'x-chatapi-event': 'webhook.test', 'x-chatapi-timestamp': ts, 'x-chatapi-signature': `sha256=${testSig}` },
      ),
      getRequestObject: () => ({ rawBody: testRaw, headers: { 'x-chatapi-event': 'webhook.test', 'x-chatapi-timestamp': ts, 'x-chatapi-signature': `sha256=${testSig}` }, body: testEnv }),
      getBodyData: () => testEnv,
    });
    assert.equal(trigTest.webhookResponse?.ignored, true);

    console.log('All 10 n8n-nodes-chatapi-wechat E2E tests passed!');
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
