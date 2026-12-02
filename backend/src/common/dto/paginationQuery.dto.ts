import { IsOptional, IsString, Matches } from 'class-validator';

export class PaginationQueryDto {
  @IsOptional({ always: true })
  @IsString({
    groups: ['type'],
    message: 'Trang phải là số nguyên dương hợp lệ',
  })
  @Matches(/^[1-9]\d*$/, {
    groups: ['format'],
    message: 'Trang phải là số nguyên dương hợp lệ',
  })
  page?: string;
}
