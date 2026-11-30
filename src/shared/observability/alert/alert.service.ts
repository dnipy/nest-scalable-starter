import { Injectable } from '@nestjs/common';
import { TelegramNotifier } from './notifiers/telegram.service';
import { BaleNotifier } from './notifiers/bale.service';
import { createHash } from 'crypto';
import { RedisStoreService } from 'src/shared/infrastructure/redis-store/redis-store.service';

@Injectable()
export class AlertService {
  constructor(
    private readonly telegram: TelegramNotifier,
    private readonly bale: BaleNotifier,
    private readonly dataStore: RedisStoreService,
  ) {}

  async send(message: string, cooldownSeconds = 1500, bypassCooldown = false) {
    if (!bypassCooldown) {
      const key = this.buildKey(message);

      const shouldSend = await this.dataStore.setNX(key, '1', cooldownSeconds);

      if (!shouldSend) {
        return;
      }
    }

    await Promise.allSettled([
      this.telegram.send(message),
      this.bale.send(message),
    ]);
  }

  private buildKey(message: string): string {
    const hash = createHash('sha256').update(message).digest('hex');

    return `alert:${hash}`;
  }
}
