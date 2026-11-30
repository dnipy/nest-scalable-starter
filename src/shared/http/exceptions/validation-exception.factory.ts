import { HttpStatus } from '@nestjs/common';
import { ValidationError } from 'class-validator';

import { AppException } from './app.exception';
import { ErrorCode } from './error-code.enum';

export function validationExceptionFactory(errors: ValidationError[]) {
  return new AppException(
    ErrorCode.VALIDATION_ERROR,
    HttpStatus.BAD_REQUEST,
    formatValidationErrors(errors),
  );
}

function formatValidationErrors(errors: ValidationError[]) {
  return errors.map((error) => ({
    field: error.property,

    errors: Object.keys(error.constraints ?? {}),
  }));
}
