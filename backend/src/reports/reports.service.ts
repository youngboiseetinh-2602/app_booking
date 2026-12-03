import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Booking } from '../bookings/entities/booking.entity';
import {
  createBookingResponseQuery,
  toBookingResponeDto,
} from '../bookings/booking-response';
import { Hotel } from '../hotels/entities/hotel.entity';
import { Role } from '../common/enums/role.enum';
import { BookingStatus } from '../common/enums/booking-status.enum';
import { calculatePaginationOffset } from '../common/utils/pagination.util';
import { BookingReportQueryDto } from './dto/bookingReportQuery.dto';
import {
  BookingReportResponeDto,
  BookingReportSummaryDto,
} from './dto/bookingReportRespone.dto';

interface BookingStatusCount {
  status: BookingStatus;
  count: string;
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    @InjectRepository(Hotel)
    private readonly hotelsRepository: Repository<Hotel>,
    private readonly authenticationContext: AuthenticationContext<AuthenticatedUser>,
  ) {}

  async getBookingReport(
    dto: BookingReportQueryDto,
  ): Promise<BookingReportResponeDto> {
    const user: AuthenticatedUser = this.authenticationContext.requireUser();
    let hotelId: string;
    if (user.role === Role.ADMIN) {
      if (dto.hotelId === undefined) {
        throw new BadRequestException(
          'Vui lòng chọn khách sạn để xem thống kê',
        );
      }
      hotelId = dto.hotelId;
    } else if (user.role === Role.MANAGER && user.hotelId !== null) {
      if (dto.hotelId !== undefined && dto.hotelId !== user.hotelId) {
        throw new ForbiddenException(
          'Bạn chỉ được xem thống kê khách sạn phụ trách',
        );
      }
      hotelId = user.hotelId;
    } else {
      throw new ForbiddenException(
        'Chỉ ADMIN và MANAGER được xem thống kê booking',
      );
    }

    // Khoảng lọc áp dụng cho ngày tạo đơn, gồm start và không gồm end.
    let start: Date | undefined;
    let end: Date | undefined;
    if (dto.start !== undefined || dto.end !== undefined) {
      if (dto.start === undefined || dto.end === undefined) {
        throw new BadRequestException(
          'Phải gửi cả thời gian bắt đầu và kết thúc',
        );
      }
      start = new Date(dto.start);
      end = new Date(dto.end);
      if (
        !Number.isFinite(start.getTime()) ||
        !Number.isFinite(end.getTime()) ||
        end.getTime() <= start.getTime()
      ) {
        throw new BadRequestException(
          'Thời gian kết thúc phải sau thời gian bắt đầu',
        );
      }
    }
    const offset: number = calculatePaginationOffset(Number(dto.page ?? 1), 10);
    if (!(await this.hotelsRepository.existsBy({ id: hotelId }))) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }

    const scope = this.bookingsRepository
      .createQueryBuilder('booking')
      .innerJoin('booking.room', 'room')
      .innerJoin('room.roomType', 'roomType')
      .where('roomType.hotelId = :hotelId', { hotelId: hotelId });
    if (start !== undefined && end !== undefined) {
      scope.andWhere(
        'booking.createdAt >= :start AND booking.createdAt < :end',
        { start: start, end: end },
      );
    }

    // Tổng hợp toàn khoảng thời gian ngay tại database, không đếm riêng trang hiện tại.
    const counts: BookingStatusCount[] = await scope
      .clone()
      .select('booking.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('booking.status')
      .getRawMany<BookingStatusCount>();
    const summary: BookingReportSummaryDto = new BookingReportSummaryDto();
    summary.total = 0;
    summary.pending = 0;
    summary.accepted = 0;
    summary.cancelled = 0;
    summary.expired = 0;
    for (const item of counts) {
      const count: number = Number(item.count);
      summary.total += count;
      if (item.status === BookingStatus.PENDING) {
        summary.pending = count;
      } else if (item.status === BookingStatus.ACCEPT) {
        summary.accepted = count;
      } else if (item.status === BookingStatus.CANCEL) {
        summary.cancelled = count;
      } else if (item.status === BookingStatus.EXPIRED) {
        summary.expired = count;
      }
    }

    const list = scope.clone();
    if (dto.status !== undefined) {
      list.andWhere('booking.status = :status', { status: dto.status });
    }
    // Chỉ chọn các trường phản hồi công khai, không tải passwordHash của người đặt.
    list.setFindOptions(createBookingResponseQuery());
    const result: [Booking[], number] = await list
      .orderBy('booking.createdAt', 'DESC')
      .addOrderBy('booking.id', 'DESC')
      .skip(offset)
      .take(10)
      .getManyAndCount();
    const response: BookingReportResponeDto = new BookingReportResponeDto();
    response.hotelId = hotelId;
    response.summary = summary;
    response.bookings = [];
    for (const booking of result[0]) {
      response.bookings.push(toBookingResponeDto(booking));
    }
    response.total = result[1];
    return response;
  }
}
