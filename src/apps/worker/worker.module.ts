import { Module } from '@nestjs/common';
import { WorkerHealthModule } from 'src/shared/runtime/healthz/worker/worker-health.module';
import { SharedModule } from 'src/shared/shared.module';
import { WorkersModule } from 'src/workers/workers.module';

@Module({
  imports: [SharedModule, WorkerHealthModule, WorkersModule],
})
export class WorkerModule {}
