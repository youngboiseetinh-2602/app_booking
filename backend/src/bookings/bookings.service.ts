import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import {
  And,
  In,
  LessThan,
  MoreThan,
  MoreThanOrEqual,
  Repository,
  type EntityManager,
  type FindManyOptions,
  type FindOptionsWhere,
} from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Booking } from './entities/booking.entity';
import { BookingResponeDto } from './dto/bookingRespone.dto';
import { BookingRequestDto } from './dto/bookingRequest.dto';
import { HotelBookingFilterDto } from './dto/hotelBookingFilter.dto';
import { HotelBookingsResponeDto } from './dto/hotelBookingsRespone.dto';
import { OverlapCheckDto } from './dto/overlapCheck.dto';
import { Role } from '../common/enums/role.enum';
import { BookingStatus } from '../common/enums/booking-status.enum';
import { RoomStatus } from '../common/enums/room-status.enum';
import { HotelStatus } from '../common/enums/hotel-status.enum';
import { Room } from '../rooms/entities/room.entity';
import { RoomResponeDto } from '../rooms/dto/roomRespone.dto';
import { RoomType } from '../room-types/entities/room-type.entity';
import { Hotel } from '../hotels/entities/hotel.entity';
import { calculatePaginationOffset } from '../common/utils/pagination.util';
import { CancelBookingDto } from './dto/cancelBooking.dto';
import { CancellationQuoteDto } from './dto/cancellationQuote.dto';

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking)
    private readonly bookingsRepository: Repository<Booking>,
    @InjectRepository(RoomType)
    private readonly roomTypesRepository: Repository<RoomType>,
    @InjectRepository(Hotel)
    private readonly hotelsRepository: Repository<Hotel>,
    @InjectRepository(Room)
    private readonly roomsRepository: Repository<Room>,
    private readonly authenticationContext: AuthenticationContext<AuthenticatedUser>,
  ) {}

  public async overlapCheck(
    roomTypeId: string,
    dto: OverlapCheckDto,
  ): Promise<RoomResponeDto[]> {
    const startTime: Date = new Date(dto.startTime);
    const endTime: Date = new Date(dto.endTime);
    this.validateTimeRange(startTime, endTime);
    if (startTime.getTime() <= Date.now()) {
      throw new BadRequestException('Thời gian bắt đầu phải ở tương lai');
    }

    const roomType: RoomType | null = await this.roomTypesRepository.findOne({
      where: { id: roomTypeId },
    });
    if (roomType === null) {
      throw new NotFoundException('Không tìm thấy loại phòng');
    }
    if (!roomType.isActive) {
      throw new BadRequestException('Loại phòng không hoạt động');
    }

    const hotel: Hotel | null = await this.hotelsRepository.findOne({
      where: { id: roomType.hotelId },
    });
    if (hotel === null || hotel.status !== HotelStatus.ACTIVE) {
      throw new BadRequestException('Khách sạn không hoạt động');
    }

    const rooms: Room[] = await this.roomsRepository.find({
      where: { roomTypeId: roomTypeId, status: RoomStatus.ACTIVE },
      order: { name: 'ASC', id: 'ASC' },
    });

    const responses: RoomResponeDto[] = [];
    for (const room of rooms) {
      const overlaps: boolean = await this.checkBookingOverlap(
        this.bookingsRepository,
        room.id,
        startTime,
        endTime,
      );
      if (!overlaps) {
        const response: RoomResponeDto = new RoomResponeDto();
        response.id = room.id;
        response.roomTypeId = room.roomTypeId;
        response.name = room.name;
        response.status = room.status;
        responses.push(response);
      }
    }

    // Kết quả tra cứu không giữ phòng; khi đặt vẫn kiểm tra lại trong transaction.
    return responses;
  }

  async createBooking(dto: BookingRequestDto): Promise<string> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();
    if (currentUser.role !== Role.CUSTOMER) {
      throw new ForbiddenException('Chỉ customer mới được phép đặt phòng');
    }

    const startTime: Date = new Date(dto.startTime);
    const endTime: Date = new Date(dto.endTime);
    this.validateTimeRange(startTime, endTime);
    if (startTime.getTime() <= Date.now()) {
      throw new BadRequestException('Thời gian bắt đầu phải ở tương lai');
    }

    await this.bookingsRepository.manager.transaction(
      'READ COMMITTED',
      async (manager: EntityManager): Promise<void> => {
        // Khóa phòng trước khi kiểm tra lịch để các request cùng phòng chờ nhau.
        const room: Room | null = await manager.getRepository(Room).findOne({
          where: { id: dto.roomId },
          lock: { mode: 'pessimistic_write' },
        });
        if (room === null) {
          throw new NotFoundException('Không tìm thấy phòng');
        }
        if (room.status !== RoomStatus.ACTIVE) {
          throw new BadRequestException('Phòng không hoạt động');
        }

        const roomType: RoomType | null = await manager
          .getRepository(RoomType)
          .findOne({
            where: { id: room.roomTypeId },
            lock: { mode: 'pessimistic_read' },
          });
        if (roomType === null || !roomType.isActive) {
          throw new BadRequestException('Loại phòng không hoạt động');
        }
        const hotel: Hotel | null = await manager.getRepository(Hotel).findOne({
          where: { id: roomType.hotelId },
          lock: { mode: 'pessimistic_read' },
        });
        if (hotel === null || hotel.status !== HotelStatus.ACTIVE) {
          throw new BadRequestException('Khách sạn không hoạt động');
        }
        if (
          !Number.isInteger(dto.guestCount) ||
          dto.guestCount < 1 ||
          dto.guestCount > roomType.capacity
        ) {
          throw new BadRequestException(
            'Số khách phải lớn hơn 0 và không vượt sức chứa của loại phòng',
          );
        }

        const repository: Repository<Booking> = manager.getRepository(Booking);
        const overlaps: boolean = await this.checkBookingOverlap(
          repository,
          room.id,
          startTime,
          endTime,
        );
        if (overlaps) {
          throw new ConflictException(
            'Phòng đã được đặt trong khoảng thời gian này',
          );
        }
        if (startTime.getTime() <= Date.now()) {
          throw new BadRequestException('Thời gian bắt đầu phải ở tương lai');
        }

        const durationMilliseconds: number =
          endTime.getTime() - startTime.getTime();
        const billedHours: number = Math.ceil(durationMilliseconds / 3600000);
        const totalPrice: number = billedHours * roomType.pricePerHour;
        if (
          !Number.isSafeInteger(totalPrice) ||
          totalPrice < 0 ||
          totalPrice > 2147483647
        ) {
          throw new BadRequestException('Tổng tiền vượt giới hạn cho phép');
        }
        const booking: Booking = repository.create({});
        booking.userId = currentUser.id;
        booking.roomId = room.id;
        booking.guestCount = dto.guestCount;
        booking.startTime = startTime;
        booking.endTime = endTime;
        booking.totalPrice = totalPrice;
        booking.status = BookingStatus.PENDING;
        booking.cancellationFee = 0;
        booking.cancelledAt = null;
        await repository.save(booking);
      },
    );

    return 'Tạo yêu cầu thành công, chờ thông báo từ khách sạn';
  }

  async updateBookingStatus(
    bookingId: string,
    status: BookingStatus,
  ): Promise<string> {
    const staff: AuthenticatedUser = this.authenticationContext.requireUser();
    if (staff.role !== Role.STAFF || staff.hotelId === null) {
      throw new ForbiddenException(
        'Chỉ staff được phân công khách sạn mới được xử lý booking',
      );
    }
    if (status !== BookingStatus.ACCEPT && status !== BookingStatus.CANCEL) {
      throw new BadRequestException(
        'Trạng thái chỉ được là ACCEPT hoặc CANCEL',
      );
    }
    await this.bookingsRepository.manager.transaction(
      'READ COMMITTED',
      async (manager: EntityManager): Promise<void> => {
        const repository: Repository<Booking> = manager.getRepository(Booking);
        // Khóa booking để hai staff không thể xử lý cùng một yêu cầu đồng thời.
        const booking: Booking | null = await repository.findOne({
          where: { id: bookingId },
          lock: { mode: 'pessimistic_write' },
        });
        if (booking === null) {
          throw new NotFoundException('Không tìm thấy booking');
        }
        const room: Room | null = await manager.getRepository(Room).findOne({
          where: { id: booking.roomId },
          lock: { mode: 'pessimistic_read' },
        });
        if (room === null) {
          throw new NotFoundException('Không tìm thấy phòng');
        }
        const roomType: RoomType | null = await manager
          .getRepository(RoomType)
          .findOne({
            where: { id: room.roomTypeId },
            lock: { mode: 'pessimistic_read' },
          });
        if (roomType === null || roomType.hotelId !== staff.hotelId) {
          throw new ForbiddenException(
            'Bạn không được xử lý booking của khách sạn khác',
          );
        }
        if (booking.status !== BookingStatus.PENDING) {
          throw new ConflictException('Chỉ được xử lý booking đang PENDING');
        }
        booking.status = status;
        if (status === BookingStatus.CANCEL) {
          // Khách sạn từ chối yêu cầu chờ duyệt nên không thu phí hủy của khách.
          booking.cancelledAt = new Date();
          booking.cancellationFee = 0;
        }
        await repository.save(booking);
      },
    );
    return 'Cập nhật trạng thái booking thành công';
  }

  async getCancellationQuote(bookingId: string): Promise<CancellationQuoteDto> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();
    return this.bookingsRepository.manager.transaction(
      'READ COMMITTED',
      async (manager: EntityManager): Promise<CancellationQuoteDto> => {
        const booking: Booking = await this.findOwnedBookingForCancellation(
          manager,
          bookingId,
          currentUser.id,
          'pessimistic_read',
        );
        const hotel: Hotel = await this.findCancellationHotel(manager, booking);
        const quotedAt: Date = new Date();
        const response: CancellationQuoteDto = new CancellationQuoteDto();
        response.bookingId = booking.id;
        response.hotelId = hotel.id;
        response.status = booking.status;
        response.startTime = booking.startTime;
        response.totalPrice = booking.totalPrice;
        response.freeCancellationHours = hotel.freeCancellationHours;
        response.cancellationFeePercent = hotel.cancellationFeePercent;
        response.freeCancellationUntil = new Date(
          booking.startTime.getTime() - hotel.freeCancellationHours * 3600000,
        );
        response.estimatedCancellationFee = this.calculateCancellationFee(
          booking,
          hotel,
          quotedAt,
        );
        response.quotedAt = quotedAt;
        return response;
      },
    );
  }

  async cancelMyBooking(
    bookingId: string,
    dto: CancelBookingDto = {},
  ): Promise<BookingResponeDto> {
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();
    return this.bookingsRepository.manager.transaction(
      'READ COMMITTED',
      async (manager: EntityManager): Promise<BookingResponeDto> => {
        const repository: Repository<Booking> = manager.getRepository(Booking);
        // Khóa cùng bản ghi với luồng staff duyệt, đọc chính sách hiện tại trong transaction.
        const booking: Booking = await this.findOwnedBookingForCancellation(
          manager,
          bookingId,
          currentUser.id,
          'pessimistic_write',
        );
        const hotel: Hotel = await this.findCancellationHotel(manager, booking);
        const cancelledAt: Date = new Date();
        const cancellationFee: number = this.calculateCancellationFee(
          booking,
          hotel,
          cancelledAt,
        );
        if (
          dto.expectedCancellationFee !== undefined &&
          dto.expectedCancellationFee !== cancellationFee
        ) {
          throw new ConflictException(
            'Phí hủy đã thay đổi. Vui lòng xem lại chính sách và xác nhận lại.',
          );
        }

        booking.status = BookingStatus.CANCEL;
        booking.cancellationFee = cancellationFee;
        booking.cancelledAt = cancelledAt;
        await repository.save(booking);

        // Tải tên hiển thị sau khi lưu; khóa booking vẫn được giữ trong transaction.
        const responseQuery: FindManyOptions<Booking> =
          this.createBookingResponseQuery();
        responseQuery.where = { id: booking.id };

        const responseBooking: Booking | null =
          await repository.findOne(responseQuery);
        if (responseBooking === null) {
          throw new NotFoundException('Không tìm thấy booking');
        }
        return this.toBookingResponeDto(responseBooking);
      },
    );
  }

  private async findOwnedBookingForCancellation(
    manager: EntityManager,
    bookingId: string,
    userId: string,
    lockMode: 'pessimistic_read' | 'pessimistic_write',
  ): Promise<Booking> {
    const booking: Booking | null = await manager
      .getRepository(Booking)
      .findOne({
        where: { id: bookingId },
        lock: { mode: lockMode },
      });
    if (booking === null) {
      throw new NotFoundException('Không tìm thấy booking');
    }
    if (booking.userId !== userId) {
      throw new ForbiddenException('Bạn chỉ được hủy booking của chính mình');
    }
    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.ACCEPT
    ) {
      throw new ConflictException(
        'Chỉ được hủy booking đang PENDING hoặc ACCEPT',
      );
    }
    return booking;
  }

  private async findCancellationHotel(
    manager: EntityManager,
    booking: Booking,
  ): Promise<Hotel> {
    const room: Room | null = await manager.getRepository(Room).findOne({
      where: { id: booking.roomId },
      lock: { mode: 'pessimistic_read' },
    });
    if (room === null) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    const roomType: RoomType | null = await manager
      .getRepository(RoomType)
      .findOne({
        where: { id: room.roomTypeId },
        lock: { mode: 'pessimistic_read' },
      });
    if (roomType === null) {
      throw new NotFoundException('Không tìm thấy loại phòng');
    }
    const hotel: Hotel | null = await manager.getRepository(Hotel).findOne({
      where: { id: roomType.hotelId },
      lock: { mode: 'pessimistic_read' },
    });
    if (hotel === null) {
      throw new NotFoundException('Không tìm thấy khách sạn');
    }
    return hotel;
  }

  private calculateCancellationFee(
    booking: Booking,
    hotel: Hotel,
    cancelledAt: Date,
  ): number {
    if (booking.status === BookingStatus.PENDING) {
      return 0;
    }
    const freeCancellationUntil: number =
      booking.startTime.getTime() - hotel.freeCancellationHours * 3600000;
    if (cancelledAt.getTime() <= freeCancellationUntil) {
      return 0;
    }
    // Chỉ dùng tổng tiền đã ghi nhận, làm tròn phí đến đơn vị tiền gần nhất.
    return Math.round(
      (booking.totalPrice * hotel.cancellationFeePercent) / 100,
    );
  }

  async getHotelBookings(
    dto: HotelBookingFilterDto = {},
  ): Promise<HotelBookingsResponeDto> {
    const staff: AuthenticatedUser = this.authenticationContext.requireUser();
    if (staff.role !== Role.STAFF || staff.hotelId === null) {
      throw new ForbiddenException(
        'Chỉ staff được phân công khách sạn mới được xem booking của khách sạn',
      );
    }
    let page: number = 1;
    if (dto.page !== undefined) {
      page = Number(dto.page);
    }
    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);
    const where: FindOptionsWhere<Booking> = {
      room: { roomType: { hotelId: staff.hotelId } },
    };
    if (dto.start !== undefined || dto.end !== undefined) {
      if (dto.start === undefined || dto.end === undefined) {
        throw new BadRequestException(
          'Phải gửi cả thời gian bắt đầu và kết thúc',
        );
      }
      const start: Date = new Date(dto.start);
      const end: Date = new Date(dto.end);
      this.validateTimeRange(start, end);
      // Lọc theo ngày tạo, gồm mốc start và không gồm mốc end.
      where.createdAt = And(MoreThanOrEqual(start), LessThan(end));
    }
    if (dto.status !== undefined) {
      if (!Object.values(BookingStatus).includes(dto.status)) {
        throw new BadRequestException(
          'Trạng thái booking chỉ được là PENDING, ACCEPT, CANCEL hoặc EXPIRED',
        );
      }
      where.status = dto.status;
    }

    // Danh sách và tổng số đơn dùng cùng bộ lọc, khách sạn lấy từ context.
    const query: FindManyOptions<Booking> = this.createBookingResponseQuery();
    query.where = where;
    query.order = { createdAt: 'DESC', id: 'DESC' };
    query.skip = offset;
    query.take = pageSize;

    const result: [Booking[], number] =
      await this.bookingsRepository.findAndCount(query);
    const bookings: Booking[] = result[0];
    const total: number = result[1];

    const responses: BookingResponeDto[] = [];
    for (const booking of bookings) {
      const response: BookingResponeDto = this.toBookingResponeDto(booking);
      responses.push(response);
    }
    const response: HotelBookingsResponeDto = new HotelBookingsResponeDto();
    response.bookings = responses;
    response.total = total;
    return response;
  }

  async getMyBooking(page: number = 1): Promise<BookingResponeDto[]> {
    // 1. Lấy người đăng nhập, không nhận userId từ frontend.
    const currentUser: AuthenticatedUser =
      this.authenticationContext.requireUser();

    const pageSize: number = 10;
    const offset: number = calculatePaginationOffset(page, pageSize);

    // 2. Chỉ lấy một trang booking của người đăng nhập, mới nhất trước.
    const query: FindManyOptions<Booking> = this.createBookingResponseQuery();
    query.where = { userId: currentUser.id };
    query.order = { createdAt: 'DESC', id: 'DESC' };
    query.skip = offset;
    query.take = pageSize;

    const bookings: Booking[] = await this.bookingsRepository.find(query);

    if (bookings.length === 0) {
      throw new NotFoundException('Không có booking nào của bạn ở trang này');
    }

    // 3. Duyệt từng booking và map sang các field được phép trong DTO.
    const responses: BookingResponeDto[] = [];

    for (const booking of bookings) {
      const response: BookingResponeDto = this.toBookingResponeDto(booking);

      responses.push(response);
    }

    return responses;
  }

  private createBookingResponseQuery(): FindManyOptions<Booking> {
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

  private toBookingResponeDto(booking: Booking): BookingResponeDto {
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

  private validateTimeRange(startTime: Date, endTime: Date): void {
    if (
      !Number.isFinite(startTime.getTime()) ||
      !Number.isFinite(endTime.getTime()) ||
      endTime.getTime() <= startTime.getTime()
    ) {
      throw new BadRequestException(
        'Thời gian kết thúc phải sau thời gian bắt đầu',
      );
    }
  }

  private async checkBookingOverlap(
    repository: Repository<Booking>,
    roomId: string,
    startTime: Date,
    endTime: Date,
  ): Promise<boolean> {
    // Hai khoảng liền kề được phép; PENDING và ACCEPT đang giữ phòng.
    const overlaps: boolean = await repository.exists({
      where: {
        roomId: roomId,
        status: In([BookingStatus.PENDING, BookingStatus.ACCEPT]),
        startTime: LessThan(endTime),
        endTime: MoreThan(startTime),
      },
    });
    return overlaps;
  }
}
