import { Module } from '@nestjs/common';
import { AppThrottlerModule } from './throttler/throttler.module';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ResponseInterceptor } from './interceptors/response.interceptor';

@Module({
  imports: [AppThrottlerModule],
  providers: [
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
  ],
  exports: [AppThrottlerModule],
})
export class HttpModule {}
