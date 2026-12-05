import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { logEvent } from '../utils/logger';

export interface NotificationDispatchRequest {
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string | null;
  channel: 'sms' | 'email';
  message: string;
}

export interface NotificationDispatchResult {
  delivered: boolean;
  status: 'sent' | 'failed';
  provider: string;
  providerMessageId?: string;
  errorMessage?: string;
}

export interface NotificationProvider {
  readonly providerName: string;
  send(request: NotificationDispatchRequest): Promise<NotificationDispatchResult>;
}

export interface SnsClientLike {
  send: (command: PublishCommand) => Promise<{ MessageId?: string }>;
}

function normalizeE164Phone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').trim();
}

function isValidE164Phone(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}

function isTransientSnsError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: string; $metadata?: { httpStatusCode?: number } };
  const status = e.$metadata?.httpStatusCode;
  if (typeof status === 'number' && (status === 429 || status >= 500)) {
    return true;
  }
  const code = String(e.name || e.code || '');
  return (
    code === 'Throttling' ||
    code === 'ThrottlingException' ||
    code === 'TooManyRequestsException' ||
    code === 'InternalError' ||
    code === 'ServiceUnavailable' ||
    code === 'TimeoutError' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT'
  );
}

/**
 * Explicitly labelled local-development mock provider.
 * Never used in production and never pretends to be a live telecom carrier.
 */
export class LocalDevMockNotificationProvider implements NotificationProvider {
  public readonly providerName = 'local-dev-mock';

  async send(request: NotificationDispatchRequest): Promise<NotificationDispatchResult> {
    const id = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    console.info(
      `[LOCAL-DEV-MOCK] Simulated ${request.channel.toUpperCase()} dispatch to ${request.recipientName} (id=${id})`
    );
    return {
      delivered: true,
      status: 'sent',
      provider: this.providerName,
      providerMessageId: id,
    };
  }
}

/**
 * Fail-closed provider used when no live notification provider (e.g., AWS SNS) is configured.
 * Records failures truthfully so the UI presents manual emergency call fallback options.
 */
export class UnconfiguredNotificationProvider implements NotificationProvider {
  public readonly providerName = 'unconfigured';

  async send(_request: NotificationDispatchRequest): Promise<NotificationDispatchResult> {
    return {
      delivered: false,
      status: 'failed',
      provider: this.providerName,
      errorMessage: 'No live SMS notification provider is enabled on this environment.',
    };
  }
}

/**
 * Production Amazon SNS SMS notification provider.
 * Uses the default AWS SDK credential chain (ECS Task Role IAM permissions) with zero hardcoded keys.
 * Marks SMS as 'sent' only when SNS Publish returns a confirmed MessageId (never claims handset 'delivered' without delivery receipts).
 */
export class AmazonSnsNotificationProvider implements NotificationProvider {
  public readonly providerName = 'aws-sns';
  private readonly client: SnsClientLike;
  private readonly smsType: 'Transactional' | 'Promotional';
  private readonly senderId?: string;
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;

  constructor(opts: {
    region: string;
    smsType?: 'Transactional' | 'Promotional';
    senderId?: string;
    client?: SnsClientLike;
    maxRetries?: number;
    baseBackoffMs?: number;
  }) {
    this.client = opts.client || new SNSClient({ region: opts.region });
    this.smsType = opts.smsType || 'Transactional';
    this.senderId = opts.senderId?.trim() ? opts.senderId.trim().slice(0, 11) : undefined;
    this.maxRetries = Math.max(0, opts.maxRetries ?? 2);
    this.baseBackoffMs = Math.max(10, opts.baseBackoffMs ?? 250);
  }

  async send(request: NotificationDispatchRequest): Promise<NotificationDispatchResult> {
    if (request.channel !== 'sms') {
      return {
        delivered: false,
        status: 'failed',
        provider: this.providerName,
        errorMessage: 'Amazon SNS SMS provider only supports SMS notifications.',
      };
    }

    const phone = normalizeE164Phone(request.recipientPhone);
    if (!isValidE164Phone(phone)) {
      return {
        delivered: false,
        status: 'failed',
        provider: this.providerName,
        errorMessage: 'Recipient phone number must be valid E.164 format (e.g., +6591234567).',
      };
    }

    const messageAttributes: Record<string, { DataType: string; StringValue: string }> = {
      'AWS.SNS.SMS.SMSType': {
        DataType: 'String',
        StringValue: this.smsType,
      },
    };
    if (this.senderId && /^[A-Za-z0-9]{1,11}$/.test(this.senderId)) {
      messageAttributes['AWS.SNS.SMS.SenderID'] = {
        DataType: 'String',
        StringValue: this.senderId,
      };
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const command = new PublishCommand({
          PhoneNumber: phone,
          Message: request.message.slice(0, 1400),
          MessageAttributes: messageAttributes,
        });
        const response = await this.client.send(command);
        if (response.MessageId) {
          logEvent('info', 'sns_sms_accepted', {
            provider: this.providerName,
            messageId: response.MessageId,
          });
          return {
            delivered: true,
            status: 'sent',
            provider: this.providerName,
            providerMessageId: response.MessageId,
          };
        }

        return {
          delivered: false,
          status: 'failed',
          provider: this.providerName,
          errorMessage: 'Amazon SNS did not return a confirmation MessageId.',
        };
      } catch (err) {
        lastError = err;
        if (attempt < this.maxRetries && isTransientSnsError(err)) {
          await new Promise((resolve) => setTimeout(resolve, this.baseBackoffMs * (attempt + 1)));
          continue;
        }
        break;
      }
    }

    const errName = (lastError as { name?: string })?.name || 'SnsPublishError';
    const errMsg = (lastError as { message?: string })?.message || 'Amazon SNS SMS dispatch failed.';
    logEvent('error', 'sns_sms_failed', {
      provider: this.providerName,
      errorCode: errName,
    });

    return {
      delivered: false,
      status: 'failed',
      provider: this.providerName,
      errorMessage: `${errName}: ${errMsg}`,
    };
  }
}

export function createDefaultNotificationProvider(
  mode: 'sns' | 'mock' | 'none',
  isProduction: boolean,
  opts?: {
    awsRegion?: string;
    awsSnsEnabled?: boolean;
    awsSnsSenderId?: string;
    awsSnsSmsType?: 'Transactional' | 'Promotional';
  }
): NotificationProvider {
  if (!isProduction && mode === 'mock') {
    return new LocalDevMockNotificationProvider();
  }

  if (isProduction && mode === 'sns' && opts?.awsSnsEnabled === true) {
    return new AmazonSnsNotificationProvider({
      region: opts.awsRegion || 'ap-southeast-1',
      senderId: opts.awsSnsSenderId,
      smsType: opts.awsSnsSmsType || 'Transactional',
    });
  }

  return new UnconfiguredNotificationProvider();
}
