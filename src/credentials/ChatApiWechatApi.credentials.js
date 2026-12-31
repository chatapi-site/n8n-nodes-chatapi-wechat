'use strict';

class ChatApiWechatApi {
  constructor() {
    this.name = 'chatApiWechatApi';
    this.displayName = 'ChatAPI WeChat API';
    this.documentationUrl = 'https://chatapi.site/docs';
    this.properties = [
      {
        displayName: 'API Base URL',
        name: 'apiBaseUrl',
        type: 'string',
        default: 'https://chatapi.site',
        placeholder: 'https://chatapi.site',
        description: 'Base URL of your ChatAPI instance (default: https://chatapi.site)',
        required: true,
      },
      {
        displayName: 'API Key',
        name: 'apiKey',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        placeholder: 'Paste API key from https://chatapi.site/keys',
        description: 'Bearer API key created in the ChatAPI dashboard',
        required: true,
      },
      {
        displayName: 'Webhook Signing Secret',
        name: 'webhookSecret',
        type: 'string',
        typeOptions: { password: true },
        default: '',
        placeholder: 'whsec_...',
        description: 'Optional HMAC-SHA256 signing secret used by the ChatAPI WeChat Trigger node',
        required: false,
      },
    ];
    this.authenticate = {
      type: 'generic',
      properties: {
        headers: {
          Authorization: '=Bearer {{$credentials.apiKey}}',
        },
      },
    };
    this.test = {
      request: {
        baseURL: '={{$credentials.apiBaseUrl}}',
        url: '/v1/accounts',
        method: 'GET',
      },
    };
  }
}

exports.ChatApiWechatApi = ChatApiWechatApi;
