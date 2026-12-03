import type { FindManyOptions } from 'typeorm';
import type { Booking } from './entities/booking.entity';
import { BookingResponeDto } from './dto/bookingRespone.dto';

export function createBookingResponseQuery(): FindManyOptions<Booking> {
  return {
    relations: {
      user: true,
      room: {
        roomType: { hotel: true },
      },
    },
    select: {
      id: true,
      userId: true,
      roomId: true,
      guestCount: true,
      startTime: true,
      endTime: true,
      totalPrice: true,
      status: true,
      cancellationFee: true,
      createdAt: true,
      cancelledAt: true,
      user: {
        id: true,
        fullName: true,
      },
      room: {
        id: true,
        name: true,
        roomType: {
          id: true,
          name: true,
          hotelId: true,
          hotel: { id: true, name: true },
        },
      },
    },
  };
}

export function toBookingResponeDto(booking: Booking): BookingResponeDto {
  const response: BookingResponeDto = new BookingResponeDto();
  response.id = booking.id;
  response.userId = booking.userId;
  response.userName = booking.user.fullName;
  response.roomId = booking.roomId;
  response.roomName = booking.room.name;
  response.roomTypeName = booking.room.roomType.name;
  response.hotelId = booking.room.roomType.hotelId;
  response.hotelName = booking.room.roomType.hotel.name;
  response.guestCount = booking.guestCount;
  response.startTime = booking.startTime;
  response.endTime = booking.endTime;
  response.totalPrice = booking.totalPrice;
  response.status = booking.status;
  response.cancellationFee = booking.cancellationFee;
  response.createdAt = booking.createdAt;
  response.cancelledAt = booking.cancelledAt;
  return response;
}
