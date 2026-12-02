import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Authenticate, Public } from '@nestjs/authentication';
import { AuthorizationGuard, Can } from '@nestjs/authorization';
import { BookingsService } from './bookings.service';
import type { BookingResponeDto } from './dto/bookingRespone.dto';
import { BookingRequestDto } from './dto/bookingRequest.dto';
import { HotelBookingFilterDto } from './dto/hotelBookingFilter.dto';
import type { HotelBookingsResponeDto } from './dto/hotelBookingsRespone.dto';
import { OverlapCheckDto } from './dto/overlapCheck.dto';
import type { RoomResponeDto } from '../rooms/dto/roomRespone.dto';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { BookingsPolicy } from '../authorization/policies/bookings.policy';
import { BookingStatus } from '../common/enums/booking-status.enum';
import { CancelBookingDto } from './dto/cancelBooking.dto';
import type { CancellationQuoteDto } from './dto/cancellationQuote.dto';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Public()
  @Get('room-types/:roomTypeId/availability')
  overlapCheck(
    @Param('roomTypeId', new ParseUUIDPipe()) roomTypeId: string,
    @Query(new OrderedValidationPipe()) dto: OverlapCheckDto,
  ): Promise<RoomResponeDto[]> {
    return this.bookingsService.overlapCheck(roomTypeId, dto);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(BookingsPolicy, 'getHotelBookings')
  @Get('hotel')
  getHotelBookings(
    @Query(new OrderedValidationPipe()) dto: HotelBookingFilterDto,
  ): Promise<HotelBookingsResponeDto> {
    return this.bookingsService.getHotelBookings(dto);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(BookingsPolicy, 'updateStatus')
  @Patch(':id/status')
  updateBookingStatus(
    @Param('id', new ParseUUIDPipe()) bookingId: string,
    @Body('status', new ParseEnumPipe(BookingStatus)) status: BookingStatus,
  ): Promise<string> {
    return this.bookingsService.updateBookingStatus(bookingId, status);
  }

  @Authenticate()
  @UseGuards(AuthorizationGuard)
  @Can(BookingsPolicy, 'createBooking')
  @Post()
  createBooking(
    @Body(new OrderedValidationPipe()) dto: BookingRequestDto,
  ): Promise<string> {
    return this.bookingsService.createBooking(dto);
  }

  @Authenticate()
  @Get('me')
  getMyBooking(
    @Query('page', new DefaultValuePipe(1), new ParseIntPipe()) page: number,
  ): Promise<BookingResponeDto[]> {
    return this.bookingsService.getMyBooking(page);
  }

  @Authenticate()
  @Get(':id/cancellation-quote')
  getCancellationQuote(
    @Param('id', new ParseUUIDPipe()) bookingId: string,
  ): Promise<CancellationQuoteDto> {
    return this.bookingsService.getCancellationQuote(bookingId);
  }

  @Authenticate()
  @Patch(':id/cancel')
  cancelMyBooking(
    @Param('id', new ParseUUIDPipe()) bookingId: string,
    @Body(new OrderedValidationPipe()) dto: CancelBookingDto,
  ): Promise<BookingResponeDto> {
    return this.bookingsService.cancelMyBooking(bookingId, dto);
  }
}
