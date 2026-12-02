import {
  BadRequestException,
  Injectable,
  ValidationPipe,
  type ArgumentMetadata,
  type PipeTransform,
  type Type,
} from '@nestjs/common';
import type { ValidationError } from 'class-validator';

function firstMessage(errors: ValidationError[]): string | undefined {
  for (const error of errors) {
    const message: string | undefined = Object.values(
      error.constraints ?? {},
    )[0];
    if (message) return message;
    const childMessage: string | undefined = firstMessage(error.children ?? []);
    if (childMessage) return childMessage;
  }
  return undefined;
}

function validationException(errors: ValidationError[]): BadRequestException {
  return new BadRequestException(
    firstMessage(errors) ?? 'Dữ liệu không hợp lệ',
  );
}

@Injectable()
export class OrderedValidationPipe implements PipeTransform<
  unknown,
  Promise<unknown>
> {
  constructor(private readonly arrayItemType?: Type<object>) {}

  private readonly stages: ValidationPipe[] = [
    'required',
    'type',
    'length',
    'format',
  ].map(
    (group: string): ValidationPipe =>
      new ValidationPipe({
        groups: [group],
        strictGroups: true,
        stopAtFirstError: true,
        forbidUnknownValues: false,
        exceptionFactory: validationException,
      }),
  );

  private readonly whitelist: ValidationPipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    stopAtFirstError: true,
    exceptionFactory: validationException,
  });

  async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    if (this.arrayItemType !== undefined) {
      return this.transformArray(value, metadata);
    }

    // Validate each stage across all fields before proceeding to the next one.
    for (const stage of this.stages) {
      await stage.transform(value, metadata);
    }
    const result: unknown = await this.whitelist.transform(value, metadata);
    return result;
  }

  private async transformArray(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown[]> {
    if (!Array.isArray(value) || value.length === 0) {
      throw new BadRequestException('Dữ liệu phải là danh sách không rỗng');
    }

    const items: unknown[] = value;
    for (const item of items) {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        throw new BadRequestException(
          'Mỗi phần tử trong danh sách phải là object',
        );
      }
    }

    const itemMetadata: ArgumentMetadata = {
      type: metadata.type,
      metatype: this.arrayItemType,
      data: metadata.data,
    };

    // Kiểm tra mỗi giai đoạn trên toàn danh sách trước khi sang giai đoạn tiếp.
    for (const stage of this.stages) {
      for (const item of items) {
        await stage.transform(item, itemMetadata);
      }
    }

    const results: unknown[] = [];
    for (const item of items) {
      const result: unknown = await this.whitelist.transform(
        item,
        itemMetadata,
      );
      results.push(result);
    }
    return results;
  }
}
