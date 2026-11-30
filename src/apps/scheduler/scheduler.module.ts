import { Module } from '@nestjs/common';
import { SchedulersModule } from 'src/schedulers/schedulers.module';
import { SchedulerHeartbeatModule } from 'src/shared/runtime/healthz/scheduler/scheduler-heartbeat.module';
import { SharedModule } from 'src/shared/shared.module';

@Module({
  imports: [SharedModule, SchedulersModule, SchedulerHeartbeatModule],
})
export class SchedulerModule {}
