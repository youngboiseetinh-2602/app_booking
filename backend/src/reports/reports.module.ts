import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { Hotel } from '../hotels/entities/hotel.entity';
import { ReportsPolicy } from '../authorization/policies/reports.policy';

@Module({
  imports: [TypeOrmModule.forFeature([Booking, Hotel])],
  controllers: [ReportsController],
  providers: [ReportsService, ReportsPolicy],
})
export class ReportsModule {}
