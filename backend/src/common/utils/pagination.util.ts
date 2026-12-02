import { BadRequestException } from '@nestjs/common';

export function calculatePaginationOffset(
  page: number,
  pageSize: number,
): number {
  const offset: number = (page - 1) * pageSize;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(offset)
  ) {
    throw new BadRequestException('Trang phải là số nguyên dương hợp lệ');
  }

  return offset;
}
