import { Module } from '@nestjs/common';
import { SchedulerHeartbeatService } from './scheduler-heartbeat.service';

@Module({
  providers: [SchedulerHeartbeatService],
})
export class SchedulerHeartbeatModule {}
