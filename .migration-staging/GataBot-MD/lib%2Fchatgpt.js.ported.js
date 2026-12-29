'use strict';

const axios = require('axios');

const perplexity = {
  api: {
    base: 'https://api.perplexity.ai/chat/completions',

    models: {
      'sonar-medium-online': {
        description: 'Online-enabled medium model',
        context: 12000
      },
      'sonar-small-online': {
        description: 'Online-enabled small model',
        context: 12000
      },
      'sonar-medium-chat': {
        description: 'Optimized medium chat model',
        context: 12000
      },
      'sonar-small-chat': {
        description: 'Optimized small chat model',
        context: 12000
      },
      'sonar-reasoning-pro': {
        description: 'Advanced reasoning model with enhanced capabilities',
        context: 16384
      },
      'sonar-reasoning': {
        description: 'Balanced reasoning model',
        context: 8192
      },
      'sonar-pro': {
        description: 'Enhanced general-purpose model',
        context: 8192
      },
      sonar: {
        description: 'Fast and efficient model',
        context: 4096
      },
      'mixtral-8x7b-instruct': {
        description: 'Mixtral instruction model',
        context: 8192
      },
      'codellama-70b-instruct': {
        description: 'Code-specialized model',
        context: 8192
      },
      'llama-2-70b-chat': {
        description: 'LLaMA 2 chat model',
        context: 4096
      }
    },

    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'REDRAGON/1.0.0'
    },

    retry: {
      maxAttempts: 3,
      delayMs: 2000,
      timeoutMs: 60000
    }
  },

  isParams: (messages, model, temperature) => {
    const errors = [];

    if (!Array.isArray(messages) || messages.length === 0) {
      errors.push({
        param: 'messages',
        error: 'Provide at least one message.',
        example: [{ role: 'user', content: 'Your message here' }]
      });
    } else {
      messages.forEach((message, index) => {
        if (!message || !message.role || message.content === undefined || message.content === null || message.content === '') {
          errors.push({
            param: `messages[${index}]`,
            error: 'Each message must include a role and non-empty content.',
            example: { role: 'user', content: 'Your message here' }
          });
        }
      });
    }

    if (!model) {
      errors.push({
        param: 'model',
        error: 'A model is required.',
        available: Object.keys(perplexity.api.models)
      });
    } else if (!perplexity.api.models[model]) {
      errors.push({
        param: 'model',
        error: 'The requested model is not in the configured model list.',
        available: Object.keys(perplexity.api.models)
      });
    }

    if (temperature === undefined || temperature === null) {
      errors.push({
        param: 'temperature',
        error: 'Temperature is required.',
        range: '0.0 - 1.0',
        recommended: 0.7
      });
    } else if (typeof temperature !== 'number' || temperature < 0 || temperature > 1) {
      errors.push({
        param: 'temperature',
        error: 'Temperature must be a number from 0 to 1.',
        range: '0.0 - 1.0',
        recommended: 0.7
      });
    }

    return errors;
  },

  getApiKey: () => process.env.PERPLEXITY_API_KEY,

  delay: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),

  retry: async (operation, attempt = 1) => {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= perplexity.api.retry.maxAttempts) {
        throw error;
      }

      console.warn(`Perplexity request failed (attempt ${attempt}); retrying in ${perplexity.api.retry.delayMs * attempt}ms.`);
      await perplexity.delay(perplexity.api.retry.delayMs * attempt);
      return perplexity.retry(operation, attempt + 1);
    }
  },

  createAxiosInstance: () => axios.create({
    baseURL: perplexity.api.base,
    timeout: perplexity.api.retry.timeoutMs,
    maxContentLength: 10 * 1024 * 1024,
    maxBodyLength: 10 * 1024 * 1024
  }),

  getHeaders: (apiKey = perplexity.getApiKey()) => {
    if (!apiKey) {
      throw new Error('PERPLEXITY_API_KEY is not configured. Set it in the process environment.');
    }

    return {
      Authorization: `Bearer ${apiKey}`,
      ...perplexity.api.headers
    };
  },

  chat: async (messages, model = 'sonar', temperature = 0.7) => {
    const validationErrors = perplexity.isParams(messages, model, temperature);
    if (validationErrors.length > 0) {
      return {
        status: false,
        code: 400,
        result: {
          error: 'Invalid request parameters.',
          details: validationErrors
        }
      };
    }

    if (!perplexity.getApiKey()) {
      return {
        status: false,
        code: 500,
        result: {
          error: 'Perplexity API is not configured.',
          details: 'Set PERPLEXITY_API_KEY in the process environment.'
        }
      };
    }

    return perplexity.retry(async () => {
      const axiosInstance = perplexity.createAxiosInstance();
      try {
        const response = await axiosInstance.post('', {
          model,
          messages,
          temperature,
          max_tokens: 4096,
          stream: false
        }, {
          headers: perplexity.getHeaders()
        });

        const content = response.data?.choices?.[0]?.message?.content;
        if (typeof content !== 'string') {
          throw new Error('The Perplexity response did not contain message text.');
        }

        return {
          status: true,
          code: 200,
          result: {
            response: content,
            model: {
              name: model,
              ...perplexity.api.models[model]
            }
          }
        };
      } catch (error) {
        throw {
          status: false,
          code: error.response?.status || 500,
          result: {
            error: 'Perplexity request failed.',
            details: error.message,
            solution: 'Check the API configuration and try again later.'
          }
        };
      }
    });
  },

  stream: async (messages, model = 'sonar', temperature = 0.7, onChunk) => {
    const validationErrors = perplexity.isParams(messages, model, temperature);
    if (validationErrors.length > 0) {
      return {
        status: false,
        code: 400,
        result: {
          error: 'Invalid request parameters.',
          details: validationErrors
        }
      };
    }

    if (typeof onChunk !== 'function') {
      return {
        status: false,
        code: 400,
        result: {
          error: 'A streaming callback function is required.',
          details: [{
            param: 'onChunk',
            error: 'Provide a function to receive each streamed text fragment.',
            example: '(chunk) => console.log(chunk)'
          }]
        }
      };
    }

    if (!perplexity.getApiKey()) {
      return {
        status: false,
        code: 500,
        result: {
          error: 'Perplexity API is not configured.',
          details: 'Set PERPLEXITY_API_KEY in the process environment.'
        }
      };
    }

    return perplexity.retry(async () => {
      const axiosInstance = perplexity.createAxiosInstance();
      try {
        const response = await axiosInstance.post('', {
          model,
          messages,
          temperature,
          max_tokens: 4096,
          stream: true
        }, {
          headers: perplexity.getHeaders(),
          responseType: 'stream'
        });

        let responseText = '';
        let pendingLine = '';

        const processLine = async (line) => {
          if (!line.startsWith('data:')) return;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') return;

          const event = JSON.parse(payload);
          const content = event.choices?.[0]?.delta?.content;
          if (typeof content === 'string' && content.length > 0) {
            responseText += content;
            await onChunk(content);
          }
        };

        for await (const chunk of response.data) {
          pendingLine += chunk.toString();
          const lines = pendingLine.split(/\r?\n/);
          pendingLine = lines.pop() || '';

          for (const line of lines) {
            try {
              await processLine(line);
            } catch (error) {
              if (error instanceof SyntaxError) {
                console.warn('Unable to parse a Perplexity streaming event:', error.message);
              } else {
                throw error;
              }
            }
          }
        }

        if (pendingLine.trim()) {
          try {
            await processLine(pendingLine);
          } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
            console.warn('Unable to parse the final Perplexity streaming event:', error.message);
          }
        }

        return {
          status: true,
          code: 200,
          result: {
            response: responseText,
            model: {
              name: model,
              ...perplexity.api.models[model]
            }
          }
        };
      } catch (error) {
        throw {
          status: false,
          code: error.response?.status || 500,
          result: {
            error: 'Perplexity streaming request failed.',
            details: error.message,
            solution: 'Check the API configuration and try streaming again later.'
          }
        };
      }
    });
  }
};

module.exports = { perplexity };
