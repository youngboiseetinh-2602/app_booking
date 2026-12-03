import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Authenticate } from '@nestjs/authentication';
import { AuthorizationGuard, Can } from '@nestjs/authorization';
import { ReportsPolicy } from '../authorization/policies/reports.policy';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { BookingReportQueryDto } from './dto/bookingReportQuery.dto';
import type { BookingReportResponeDto } from './dto/bookingReportRespone.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(ReportsPolicy, 'getBookingReport')
  @Get('bookings')
  getBookingReport(
    @Query(new OrderedValidationPipe()) dto: BookingReportQueryDto,
  ): Promise<BookingReportResponeDto> {
    return this.reportsService.getBookingReport(dto);
  }
}
