import { Module } from '@nestjs/common';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { BookingExpirationService } from './booking-expiration.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from './entities/booking.entity';
import { RoomType } from '../room-types/entities/room-type.entity';
import { Hotel } from '../hotels/entities/hotel.entity';
import { Room } from '../rooms/entities/room.entity';
import { BookingsPolicy } from '../authorization/policies/bookings.policy';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Booking, RoomType, Hotel, Room]),
    NotificationsModule,
  ],
  controllers: [BookingsController],
  providers: [BookingsService, BookingsPolicy, BookingExpirationService],
})
export class BookingsModule {}
