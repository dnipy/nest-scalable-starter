import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

import { PaginatedResponse } from '../responses/paginated-response';
import { ApiSuccessResponse, ResponseMeta } from '../responses/response.types';

interface RequestWithId {
  id?: string;
}

@Injectable()
export class ResponseInterceptor implements NestInterceptor<
  unknown,
  ApiSuccessResponse<unknown> | StreamableFile
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiSuccessResponse<unknown> | StreamableFile> {
    const request = context.switchToHttp().getRequest<RequestWithId>();

    const meta: ResponseMeta = {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    };

    return next.handle().pipe(
      map((result) => {
        // File downloads should not be wrapped in JSON.
        if (result instanceof StreamableFile) {
          return result;
        }

        if (result instanceof PaginatedResponse) {
          return {
            success: true,
            data: result.items,
            meta: {
              ...meta,
              pagination: result.pagination,
            },
          };
        }

        return {
          success: true,
          data: result ?? null,
          meta,
        };
      }),
    );
  }
}
