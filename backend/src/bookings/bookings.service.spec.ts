import { jest } from '@jest/globals';
import { AuthenticationContext } from '@nestjs/authentication';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  And,
  DataSource,
  EntityManager,
  EntitySchema,
  In,
  LessThan,
  MoreThan,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import { BookingStatus } from '../common/enums/booking-status.enum';
import { BookingResponeDto } from './dto/bookingRespone.dto';
import type { Booking } from './entities/booking.entity';
import type { BookingsService } from './bookings.service';
import { BookingRequestDto } from './dto/bookingRequest.dto';
import { HotelBookingFilterDto } from './dto/hotelBookingFilter.dto';
import { HotelBookingsResponeDto } from './dto/hotelBookingsRespone.dto';
import { OverlapCheckDto } from './dto/overlapCheck.dto';
import { RoomResponeDto } from '../rooms/dto/roomRespone.dto';
import type { Room } from '../rooms/entities/room.entity';
import type { RoomType } from '../room-types/entities/room-type.entity';
import type { Hotel } from '../hotels/entities/hotel.entity';
import { RoomStatus } from '../common/enums/room-status.enum';
import { HotelStatus } from '../common/enums/hotel-status.enum';
import type { NotificationsService } from '../notifications/notifications.service';
import { CreateNotificationDto } from '../notifications/dto/createNotification.dto';

jest.unstable_mockModule('../rooms/entities/room.entity', () => ({
  Room: class Room {},
}));
jest.unstable_mockModule('../room-types/entities/room-type.entity', () => ({
  RoomType: class RoomType {},
}));
jest.unstable_mockModule('../hotels/entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));

jest.unstable_mockModule('./entities/booking.entity', () => ({
  Booking: class Booking {},
}));
jest.unstable_mockModule('../users/entities/user.entity', () => ({
  User: class User {},
}));
jest.unstable_mockModule(
  '../notifications/entities/notification.entity',
  () => ({
    Notification: class Notification {},
  }),
);

class MetadataDataSource extends DataSource {
  async prepareEntities(): Promise<void> {
    await this.buildMetadatas();
  }
}

describe('BookingsService.getMyBooking', (): void => {
  let service: BookingsService;
  let Service: typeof import('./bookings.service').BookingsService;
  let BookingEntity: typeof import('./entities/booking.entity').Booking;
  let RoomEntity: typeof import('../rooms/entities/room.entity').Room;
  let RoomTypeEntity: typeof import('../room-types/entities/room-type.entity').RoomType;
  let HotelEntity: typeof import('../hotels/entities/hotel.entity').Hotel;
  let NotificationEntity: typeof import('../notifications/entities/notification.entity').Notification;
  let UserEntity: typeof import('../users/entities/user.entity').User;
  let NotificationService: typeof import('../notifications/notifications.service').NotificationsService;
  let notificationsService: NotificationsService;
  let roomTypesRepository: Repository<RoomType>;
  let hotelsRepository: Repository<Hotel>;
  let roomsRepository: Repository<Room>;
  const find = jest.fn<Repository<Booking>['find']>();
  const findAndCount = jest.fn<Repository<Booking>['findAndCount']>();
  const createNotification =
    jest.fn<NotificationsService['createNotification']>();
  const context: AuthenticationContext<AuthenticatedUser> =
    new AuthenticationContext<AuthenticatedUser>();
  const currentUser: AuthenticatedUser = {
    id: '8c1de0c4-d314-419b-9610-df2ba1677ae0',
    username: 'customer',
    role: Role.CUSTOMER,
    hotelId: null,
  };

  function setBookingDisplayNames(booking: Booking): void {
    Reflect.set(booking, 'user', {
      id: booking.userId,
      fullName: 'Nguyễn Hữu Duy',
      passwordHash: 'private-password-hash',
    });
    Reflect.set(booking, 'room', {
      id: booking.roomId,
      name: '101',
      roomType: {
        id: 'room-type-id',
        name: 'Aurora Deluxe',
        hotelId: 'hotel-id',
        hotel: { id: 'hotel-id', name: 'Aurora Hotel' },
      },
    });
  }

  beforeAll(async (): Promise<void> => {
    Service = (await import('./bookings.service.js')).BookingsService;
    BookingEntity = (await import('./entities/booking.entity.js')).Booking;
    RoomEntity = (await import('../rooms/entities/room.entity.js')).Room;
    RoomTypeEntity = (
      await import('../room-types/entities/room-type.entity.js')
    ).RoomType;
    HotelEntity = (await import('../hotels/entities/hotel.entity.js')).Hotel;
    NotificationEntity = (
      await import('../notifications/entities/notification.entity.js')
    ).Notification;
    UserEntity = (await import('../users/entities/user.entity.js')).User;
    NotificationService = (
      await import('../notifications/notifications.service.js')
    ).NotificationsService;
  });

  beforeEach((): void => {
    find.mockReset();
    find.mockResolvedValue([]);
    findAndCount.mockReset();
    findAndCount.mockResolvedValue([[], 0]);
    createNotification.mockReset();
    createNotification.mockResolvedValue('tạo thông báo thành công');
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    const repository: Repository<Booking> =
      manager.getRepository(BookingEntity);
    roomTypesRepository = manager.getRepository(RoomTypeEntity);
    hotelsRepository = manager.getRepository(HotelEntity);
    roomsRepository = manager.getRepository(RoomEntity);
    notificationsService = new NotificationService(
      manager.getRepository(NotificationEntity),
      manager.getRepository(UserEntity),
      context,
    );
    jest
      .spyOn(notificationsService, 'createNotification')
      .mockImplementation(createNotification);
    jest.spyOn(repository, 'find').mockImplementation(find);
    jest.spyOn(repository, 'findAndCount').mockImplementation(findAndCount);
    service = new Service(
      repository,
      roomTypesRepository,
      hotelsRepository,
      roomsRepository,
      context,
      notificationsService,
    );
  });

  describe('getHotelBookings', (): void => {
    const staff: AuthenticatedUser = {
      id: 'staff-id',
      username: 'staff',
      role: Role.STAFF,
      hotelId: 'hotel-id',
    };
    const filters: HotelBookingFilterDto = {
      start: '2020-11-01T00:00:00Z',
      end: '2020-12-01T00:00:00Z',
      status: BookingStatus.PENDING,
    };

    function list(
      dto: HotelBookingFilterDto = {},
      user: AuthenticatedUser = staff,
    ): Promise<HotelBookingsResponeDto> {
      return context.run({ user: user }, (): Promise<HotelBookingsResponeDto> =>
        service.getHotelBookings(dto),
      );
    }

    it('returns a page of allowed booking fields and the total across all pages', async (): Promise<void> => {
      const booking: Booking = new BookingEntity();
      booking.id = 'booking-id';
      booking.userId = currentUser.id;
      booking.roomId = 'room-id';
      booking.guestCount = 2;
      booking.startTime = new Date('2099-12-01T03:00:00Z');
      booking.endTime = new Date('2099-12-01T05:00:00Z');
      booking.totalPrice = 200000;
      booking.status = BookingStatus.PENDING;
      booking.cancellationFee = 0;
      booking.cancelledAt = null;
      booking.createdAt = new Date('2026-11-26T03:00:00Z');
      setBookingDisplayNames(booking);
      findAndCount.mockResolvedValue([[booking], 23]);

      const response: HotelBookingsResponeDto = await list();
      expect(response).toBeInstanceOf(HotelBookingsResponeDto);
      expect(response.total).toBe(23);
      expect(response.bookings).toHaveLength(1);
      expect(response.bookings[0]).toBeInstanceOf(BookingResponeDto);
      expect(response.bookings[0]).toMatchObject({
        id: booking.id,
        userName: 'Nguyễn Hữu Duy',
        roomName: '101',
        roomTypeName: 'Aurora Deluxe',
      });
      expect(response.bookings[0]).not.toHaveProperty('user');
      expect(response.bookings[0]).not.toHaveProperty('room');
      expect(response.bookings[0]).not.toHaveProperty('passwordHash');
      expect(findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { room: { roomType: { hotelId: staff.hotelId } } },
          order: { createdAt: 'DESC', id: 'DESC' },
          skip: 0,
          take: 10,
          relations: { user: true, room: { roomType: { hotel: true } } },
        }),
      );
      expect(find).not.toHaveBeenCalled();
    });

    it('uses the same hotel, creation date and status filters for the list and total', async (): Promise<void> => {
      findAndCount.mockResolvedValue([[], 23]);
      const response: HotelBookingsResponeDto = await list({
        ...filters,
        page: '2',
      });
      expect(response).toEqual({ bookings: [], total: 23 });
      expect(findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            room: { roomType: { hotelId: staff.hotelId } },
            createdAt: And(
              MoreThanOrEqual(new Date('2020-11-01T00:00:00Z')),
              LessThan(new Date('2020-12-01T00:00:00Z')),
            ),
            status: BookingStatus.PENDING,
          },
          skip: 10,
          take: 10,
        }),
      );
    });

    it.each(Object.values(BookingStatus))(
      'supports status-only filtering for %s',
      async (status: BookingStatus): Promise<void> => {
        await expect(list({ status: status })).resolves.toEqual({
          bookings: [],
          total: 0,
        });
        expect(findAndCount).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              room: { roomType: { hotelId: staff.hotelId } },
              status: status,
            },
          }),
        );
      },
    );

    it('supports a date range without a status filter', async (): Promise<void> => {
      await list({ start: filters.start, end: filters.end });
      expect(findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            room: { roomType: { hotelId: staff.hotelId } },
            createdAt: And(
              MoreThanOrEqual(new Date('2020-11-01T00:00:00Z')),
              LessThan(new Date('2020-12-01T00:00:00Z')),
            ),
          },
        }),
      );
    });

    it('returns an empty list and zero when no bookings match', async (): Promise<void> => {
      await expect(list()).resolves.toEqual({ bookings: [], total: 0 });
    });

    it('requires authentication before querying', async (): Promise<void> => {
      await expect(service.getHotelBookings()).rejects.toThrow();
      expect(findAndCount).not.toHaveBeenCalled();
    });

    it.each([Role.CUSTOMER, Role.MANAGER, Role.ADMIN])(
      'denies role %s',
      async (role: Role): Promise<void> => {
        await expect(list({}, { ...staff, role: role })).rejects.toBeInstanceOf(
          ForbiddenException,
        );
        expect(findAndCount).not.toHaveBeenCalled();
      },
    );

    it('denies staff without a hotel assignment', async (): Promise<void> => {
      await expect(
        list({}, { ...staff, hotelId: null }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(findAndCount).not.toHaveBeenCalled();
    });

    it.each(['0', '-1', '1.5', 'abc', '9007199254740991'])(
      'rejects invalid page %s before querying',
      async (page: string): Promise<void> => {
        await expect(list({ page: page })).rejects.toBeInstanceOf(
          BadRequestException,
        );
        expect(findAndCount).not.toHaveBeenCalled();
      },
    );

    it.each([
      { start: filters.start },
      { end: filters.end },
      { ...filters, start: 'invalid' },
      { ...filters, end: 'invalid' },
      { ...filters, end: filters.start },
      { ...filters, start: filters.end, end: filters.start },
    ])(
      'rejects incomplete or invalid date ranges',
      async (input: HotelBookingFilterDto): Promise<void> => {
        await expect(list(input)).rejects.toBeInstanceOf(BadRequestException);
        expect(findAndCount).not.toHaveBeenCalled();
      },
    );

    it('propagates database failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      findAndCount.mockRejectedValue(error);
      await expect(list()).rejects.toBe(error);
    });
  });

  describe('overlapCheck', (): void => {
    let repository: Repository<Booking>;
    let roomType: RoomType;
    let hotel: Hotel;
    let room: Room;
    let findRooms: jest.SpiedFunction<Repository<Room>['find']>;
    let findRoomType: jest.SpiedFunction<Repository<RoomType>['findOne']>;
    let bookingExists: jest.SpiedFunction<Repository<Booking>['exists']>;
    const dto: OverlapCheckDto = {
      startTime: '2099-12-01T03:00:00Z',
      endTime: '2099-12-01T05:00:00Z',
    };

    beforeEach((): void => {
      const manager: EntityManager = new EntityManager(
        new DataSource({ type: 'postgres' }),
      );
      repository = manager.getRepository(BookingEntity);
      roomType = new RoomTypeEntity();
      roomType.id = 'room-type';
      roomType.hotelId = 'hotel';
      roomType.isActive = true;
      hotel = new HotelEntity();
      hotel.status = HotelStatus.ACTIVE;
      room = new RoomEntity();
      room.id = 'available-room';
      room.roomTypeId = roomType.id;
      room.name = '101';
      room.status = RoomStatus.ACTIVE;
      findRoomType = jest
        .spyOn(roomTypesRepository, 'findOne')
        .mockResolvedValue(roomType);
      jest.spyOn(hotelsRepository, 'findOne').mockResolvedValue(hotel);
      findRooms = jest.spyOn(roomsRepository, 'find').mockResolvedValue([room]);
      bookingExists = jest.spyOn(repository, 'exists').mockResolvedValue(false);
      service = new Service(
        repository,
        roomTypesRepository,
        hotelsRepository,
        roomsRepository,
        context,
        notificationsService,
      );
    });

    it('returns only available room DTOs without authentication or booking details', async (): Promise<void> => {
      const responses: RoomResponeDto[] = await service.overlapCheck(
        roomType.id,
        dto,
      );
      expect(responses).toHaveLength(1);
      expect(responses[0]).toBeInstanceOf(RoomResponeDto);
      expect(responses[0]).toEqual({
        id: room.id,
        roomTypeId: roomType.id,
        name: room.name,
        status: RoomStatus.ACTIVE,
      });
      expect(findRooms).toHaveBeenCalledTimes(1);
      expect(bookingExists).not.toHaveBeenCalled();
    });

    it('returns an empty list when every room is occupied', async (): Promise<void> => {
      findRooms.mockResolvedValue([]);
      await expect(service.overlapCheck(roomType.id, dto)).resolves.toEqual([]);
    });

    it('returns an empty list when there are no active rooms', async (): Promise<void> => {
      findRooms.mockResolvedValue([]);
      await expect(service.overlapCheck(roomType.id, dto)).resolves.toEqual([]);
      expect(bookingExists).not.toHaveBeenCalled();
    });

    it.each([
      { startTime: 'invalid', endTime: dto.endTime },
      { startTime: dto.startTime, endTime: 'invalid' },
      { startTime: dto.startTime, endTime: dto.startTime },
      { startTime: dto.endTime, endTime: dto.startTime },
      { startTime: '2000-01-01T00:00:00Z', endTime: dto.endTime },
    ])(
      'rejects invalid time ranges before querying',
      async (input: OverlapCheckDto): Promise<void> => {
        await expect(
          service.overlapCheck(roomType.id, input),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(findRoomType).not.toHaveBeenCalled();
      },
    );

    it('returns 404 for an unknown room type', async (): Promise<void> => {
      findRoomType.mockResolvedValue(null);
      await expect(service.overlapCheck('missing', dto)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it.each(['roomType', 'hotel'])(
      'rejects inactive %s before listing rooms',
      async (target: string): Promise<void> => {
        if (target === 'roomType') {
          roomType.isActive = false;
        } else {
          hotel.status = HotelStatus.INACTIVE;
        }
        await expect(
          service.overlapCheck(roomType.id, dto),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(findRooms).not.toHaveBeenCalled();
      },
    );

    it('propagates overlap query failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      findRooms.mockRejectedValue(error);
      await expect(service.overlapCheck(roomType.id, dto)).rejects.toBe(error);
    });

    it('generates one correlated NOT EXISTS query with strict time boundaries and bound values', async (): Promise<void> => {
      await service.overlapCheck(roomType.id, dto);
      const connection: MetadataDataSource = new MetadataDataSource({
        type: 'postgres',
        entities: [
          new EntitySchema<Room>({
            name: 'Room',
            target: RoomEntity,
            tableName: 'rooms',
            columns: {
              id: { type: 'uuid', primary: true },
              roomTypeId: { type: 'uuid' },
              name: { type: 'varchar' },
              status: { type: 'enum', enum: RoomStatus },
            },
          }),
        ],
      });
      await connection.prepareEntities();
      const options = findRooms.mock.calls[0][0];
      const [sql, parameters] = connection
        .getRepository(RoomEntity)
        .createQueryBuilder('Room')
        .setFindOptions(options ?? {})
        .getQueryAndParameters();
      expect(sql).toContain('NOT EXISTS');
      expect(sql).toContain('"Room"."id" = "booking"."roomId"');
      expect(sql).toContain('"booking"."status" IN ($3, $4)');
      expect(sql).toContain('"booking"."startTime" < $5');
      expect(sql).toContain('"booking"."endTime" > $6');
      expect(sql).toContain('ORDER BY "Room"."name" ASC, "Room"."id" ASC');
      expect(parameters).toEqual([
        roomType.id,
        RoomStatus.ACTIVE,
        BookingStatus.PENDING,
        BookingStatus.ACCEPT,
        new Date(dto.endTime),
        new Date(dto.startTime),
      ]);
    });

    it('does not add per-room booking queries when the result grows to 100 rooms', async (): Promise<void> => {
      const rooms: Room[] = [];
      for (let index: number = 0; index < 100; index++) {
        const candidate: Room = new RoomEntity();
        candidate.id = `room-${index}`;
        candidate.roomTypeId = roomType.id;
        candidate.name = String(index);
        candidate.status = RoomStatus.ACTIVE;
        rooms.push(candidate);
      }
      findRooms.mockResolvedValue(rooms);
      await expect(
        service.overlapCheck(roomType.id, dto),
      ).resolves.toHaveLength(100);
      expect(findRooms).toHaveBeenCalledTimes(1);
      expect(bookingExists).not.toHaveBeenCalled();
    });
  });

  describe('createBooking', (): void => {
    let manager: EntityManager;
    let repository: Repository<Booking>;
    let room: Room;
    let roomType: RoomType;
    let hotel: Hotel;
    let saveBooking: jest.SpiedFunction<Repository<Booking>['save']>;
    let bookingExists: jest.SpiedFunction<Repository<Booking>['exists']>;
    let findRoom: jest.SpiedFunction<Repository<Room>['findOne']>;
    let findHotel: jest.SpiedFunction<Repository<Hotel>['findOne']>;
    let transaction: jest.SpiedFunction<EntityManager['transaction']>;
    const dto: BookingRequestDto = {
      roomId: '27ab2c50-c5c6-42cf-928a-140143c0d8f2',
      guestCount: 2,
      startTime: '2099-12-01T03:00:00.000Z',
      endTime: '2099-12-01T04:30:00.000Z',
    };

    beforeEach((): void => {
      manager = new EntityManager(new DataSource({ type: 'postgres' }));
      repository = manager.getRepository(BookingEntity);
      room = new RoomEntity();
      room.id = dto.roomId;
      room.name = '101';
      room.roomTypeId = 'room-type';
      room.status = RoomStatus.ACTIVE;
      roomType = new RoomTypeEntity();
      roomType.hotelId = 'hotel';
      roomType.isActive = true;
      roomType.capacity = 2;
      roomType.pricePerHour = 100000;
      hotel = new HotelEntity();
      hotel.id = 'hotel';
      hotel.status = HotelStatus.ACTIVE;
      hotel.freeCancellationHours = 24;
      hotel.cancellationFeePercent = 30;
      findRoom = jest
        .spyOn(manager.getRepository(RoomEntity), 'findOne')
        .mockResolvedValue(room);
      jest
        .spyOn(manager.getRepository(RoomTypeEntity), 'findOne')
        .mockResolvedValue(roomType);
      findHotel = jest
        .spyOn(manager.getRepository(HotelEntity), 'findOne')
        .mockResolvedValue(hotel);
      bookingExists = jest.spyOn(repository, 'exists').mockResolvedValue(false);
      jest.spyOn(repository, 'create').mockReturnValue(new BookingEntity());
      saveBooking = jest
        .spyOn(repository, 'save')
        .mockResolvedValue(new BookingEntity());
      transaction = jest
        .spyOn(manager, 'transaction')
        .mockImplementation(async (isolation, callback): Promise<unknown> => {
          if (typeof isolation === 'function' || callback === undefined) {
            throw new Error('Expected explicit transaction isolation');
          }
          return callback(manager);
        });
      service = new Service(
        repository,
        roomTypesRepository,
        hotelsRepository,
        roomsRepository,
        context,
        notificationsService,
      );
    });

    function create(input: BookingRequestDto = dto): Promise<string> {
      return context.run({ user: currentUser }, (): Promise<string> =>
        service.createBooking(input),
      );
    }

    it('locks the room, bills rounded hours and saves only trusted fields', async (): Promise<void> => {
      await expect(create()).resolves.toBe(
        'Tạo yêu cầu thành công, chờ thông báo từ khách sạn',
      );
      expect(transaction).toHaveBeenCalledWith(
        'READ COMMITTED',
        expect.any(Function),
      );
      expect(findRoom).toHaveBeenCalledWith({
        where: { id: dto.roomId },
        lock: { mode: 'pessimistic_write' },
      });
      expect(saveBooking).toHaveBeenCalledTimes(1);
      expect(saveBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: currentUser.id,
          roomId: dto.roomId,
          guestCount: 2,
          totalPrice: 200000,
          status: BookingStatus.PENDING,
          cancellationFee: 0,
          cancelledAt: null,
        }),
      );
      expect(bookingExists).toHaveBeenCalledWith({
        where: {
          roomId: dto.roomId,
          status: In([BookingStatus.PENDING, BookingStatus.ACCEPT]),
          startTime: LessThan(new Date(dto.endTime)),
          endTime: MoreThan(new Date(dto.startTime)),
        },
      });
    });

    it('requires authentication', async (): Promise<void> => {
      await expect(service.createBooking(dto)).rejects.toThrow();
      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN])(
      'allows %s to book personally regardless of the assigned hotel',
      async (role: Role): Promise<void> => {
        const actor: AuthenticatedUser = {
          ...currentUser,
          id: '27ab2c50-c5c6-42cf-928a-140143c0d8f2',
          role: role,
          hotelId: null,
        };
        if (role === Role.STAFF || role === Role.MANAGER) {
          actor.hotelId = 'another-hotel';
        }
        await expect(
          context.run({ user: actor }, (): Promise<string> =>
            service.createBooking(dto),
          ),
        ).resolves.toBe('Tạo yêu cầu thành công, chờ thông báo từ khách sạn');
        expect(saveBooking).toHaveBeenCalledWith(
          expect.objectContaining({
            userId: actor.id,
            roomId: dto.roomId,
            status: BookingStatus.PENDING,
            totalPrice: 200000,
          }),
        );
      },
    );

    it.each([
      { ...dto, endTime: dto.startTime },
      { ...dto, endTime: '2099-12-01T02:00:00Z' },
      { ...dto, startTime: 'invalid' },
      { ...dto, startTime: '2000-01-01T00:00:00Z' },
    ])(
      'rejects invalid or past time ranges',
      async (input: BookingRequestDto): Promise<void> => {
        await expect(create(input)).rejects.toBeInstanceOf(BadRequestException);
        expect(saveBooking).not.toHaveBeenCalled();
      },
    );

    it('returns 404 for a missing room', async (): Promise<void> => {
      findRoom.mockResolvedValue(null);
      await expect(create()).rejects.toBeInstanceOf(NotFoundException);
      expect(saveBooking).not.toHaveBeenCalled();
    });

    it.each(['room', 'roomType', 'hotel'])(
      'rejects inactive %s',
      async (target: string): Promise<void> => {
        if (target === 'room') {
          room.status = RoomStatus.INACTIVE;
        }
        if (target === 'roomType') {
          roomType.isActive = false;
        }
        if (target === 'hotel') {
          hotel.status = HotelStatus.INACTIVE;
        }
        await expect(create()).rejects.toBeInstanceOf(BadRequestException);
        expect(saveBooking).not.toHaveBeenCalled();
      },
    );

    it.each([0, -1, 1.5, 3])(
      'rejects invalid guest count %s',
      async (guestCount: number): Promise<void> => {
        await expect(create({ ...dto, guestCount })).rejects.toBeInstanceOf(
          BadRequestException,
        );
        expect(saveBooking).not.toHaveBeenCalled();
      },
    );

    it('rejects overlapping reservations', async (): Promise<void> => {
      bookingExists.mockResolvedValue(true);
      await expect(create()).rejects.toBeInstanceOf(ConflictException);
      expect(saveBooking).not.toHaveBeenCalled();
    });

    it('rejects price overflow', async (): Promise<void> => {
      roomType.pricePerHour = 2147483647;
      await expect(create()).rejects.toBeInstanceOf(BadRequestException);
      expect(saveBooking).not.toHaveBeenCalled();
    });

    it('propagates persistence failure through the transaction', async (): Promise<void> => {
      const error: Error = new Error('database unavailable');
      saveBooking.mockRejectedValue(error);
      await expect(create()).rejects.toBe(error);
    });

    describe('cancelMyBooking', (): void => {
      let booking: Booking;
      let findBooking: jest.SpiedFunction<Repository<Booking>['findOne']>;

      beforeEach((): void => {
        jest.useFakeTimers({ now: new Date('2099-12-01T02:00:00.000Z') });
        booking = new BookingEntity();
        booking.id = 'booking-id';
        booking.userId = currentUser.id;
        booking.roomId = room.id;
        booking.guestCount = 2;
        booking.startTime = new Date(dto.startTime);
        booking.endTime = new Date(dto.endTime);
        booking.totalPrice = 200000;
        booking.status = BookingStatus.PENDING;
        booking.cancellationFee = 0;
        booking.cancelledAt = null;
        booking.createdAt = new Date();
        setBookingDisplayNames(booking);
        findBooking = jest
          .spyOn(repository, 'findOne')
          .mockResolvedValue(booking);
        saveBooking.mockResolvedValue(booking);
      });

      afterEach((): void => {
        jest.useRealTimers();
      });

      function cancel(): Promise<BookingResponeDto> {
        return context.run(
          { user: currentUser },
          (): Promise<BookingResponeDto> => service.cancelMyBooking(booking.id),
        );
      }

      it.each([BookingStatus.PENDING, BookingStatus.ACCEPT])(
        'blocks cancellation and quotes for overdue %s before the next background sweep',
        async (status: BookingStatus): Promise<void> => {
          booking.status = status;
          jest.setSystemTime(new Date(booking.endTime.getTime() + 1));
          await expect(cancel()).rejects.toBeInstanceOf(ConflictException);
          await expect(
            context.run({ user: currentUser }, (): Promise<unknown> =>
              service.getCancellationQuote(booking.id),
            ),
          ).rejects.toBeInstanceOf(ConflictException);
          expect(saveBooking).not.toHaveBeenCalled();
          expect(booking.status).toBe(status);
        },
      );

      it('allows cancellation at the exact endTime because expiration is strictly after checkout', async (): Promise<void> => {
        jest.setSystemTime(booking.endTime);
        await expect(cancel()).resolves.toMatchObject({
          status: BookingStatus.CANCEL,
        });
      });

      it('cancels an owned pending booking for free and returns only DTO fields', async (): Promise<void> => {
        const response: BookingResponeDto = await cancel();

        expect(transaction).toHaveBeenCalledWith(
          'READ COMMITTED',
          expect.any(Function),
        );
        expect(findBooking).toHaveBeenCalledWith({
          where: { id: booking.id },
          lock: { mode: 'pessimistic_write' },
        });
        expect(saveBooking).toHaveBeenCalledTimes(1);
        expect(response).toBeInstanceOf(BookingResponeDto);
        expect(response).toMatchObject({
          id: booking.id,
          userId: currentUser.id,
          userName: 'Nguyễn Hữu Duy',
          roomName: '101',
          roomTypeName: 'Aurora Deluxe',
          status: BookingStatus.CANCEL,
          totalPrice: 200000,
          cancellationFee: 0,
        });
        expect(response.cancelledAt).toBeInstanceOf(Date);
        expect(response).not.toHaveProperty('user');
        expect(response).not.toHaveProperty('room');
      });

      it.each([
        [200000, 60000],
        [100001, 30000],
        [100002, 30001],
        [0, 0],
      ])(
        'charges the configured 30 percent for late cancellation of price %s, rounded to %s',
        async (totalPrice: number, expectedFee: number): Promise<void> => {
          booking.status = BookingStatus.ACCEPT;
          booking.totalPrice = totalPrice;
          const response: BookingResponeDto = await cancel();

          expect(response.status).toBe(BookingStatus.CANCEL);
          expect(response.cancellationFee).toBe(expectedFee);
          expect(response.totalPrice).toBe(totalPrice);
          expect(response.cancelledAt).toBeInstanceOf(Date);
          expect(saveBooking).toHaveBeenCalledTimes(1);
        },
      );

      it.each([
        ['before', '2099-11-30T02:59:59.999Z', 0],
        ['at', '2099-11-30T03:00:00.000Z', 0],
        ['after', '2099-11-30T03:00:00.001Z', 60000],
      ])(
        'handles cancellation %s the hotel free deadline',
        async (_label, now, fee): Promise<void> => {
          jest.setSystemTime(new Date(now));
          booking.status = BookingStatus.ACCEPT;
          const response: BookingResponeDto = await cancel();
          expect(response.cancellationFee).toBe(fee);
          expect(response.cancelledAt).toEqual(new Date(now));
        },
      );

      it.each([
        [6, 20, 40000],
        [12, 25, 50000],
        [24, 80, 160000],
        [0, 0, 0],
        [0, 100, 200000],
      ])(
        'uses hotel policy %s hours and %s percent, producing fee %s',
        async (hours: number, percent: number, fee: number): Promise<void> => {
          booking.status = BookingStatus.ACCEPT;
          booking.startTime = new Date('2099-12-01T01:00:00.000Z');
          hotel.freeCancellationHours = hours;
          hotel.cancellationFeePercent = percent;
          roomType.pricePerHour = 900000;
          const response: BookingResponeDto = await cancel();
          expect(response.cancellationFee).toBe(fee);
          expect(response.totalPrice).toBe(200000);
        },
      );

      it('uses zero hours without replacing it with a default', async (): Promise<void> => {
        booking.status = BookingStatus.ACCEPT;
        hotel.freeCancellationHours = 0;
        jest.setSystemTime(booking.startTime);
        const response: BookingResponeDto = await cancel();
        expect(response.cancellationFee).toBe(0);
      });

      it('quotes the current hotel policy and fee without changing the booking', async (): Promise<void> => {
        booking.status = BookingStatus.ACCEPT;
        hotel.freeCancellationHours = 6;
        hotel.cancellationFeePercent = 25;
        const quote = await context.run({ user: currentUser }, () =>
          service.getCancellationQuote(booking.id),
        );
        expect(quote).toEqual({
          bookingId: booking.id,
          hotelId: hotel.id,
          status: BookingStatus.ACCEPT,
          startTime: booking.startTime,
          totalPrice: 200000,
          freeCancellationHours: 6,
          cancellationFeePercent: 25,
          freeCancellationUntil: new Date('2099-11-30T21:00:00.000Z'),
          estimatedCancellationFee: 50000,
          quotedAt: new Date('2099-12-01T02:00:00.000Z'),
        });
        expect(saveBooking).not.toHaveBeenCalled();
        expect(booking.status).toBe(BookingStatus.ACCEPT);
        expect(findBooking).toHaveBeenCalledWith({
          where: { id: booking.id },
          lock: { mode: 'pessimistic_read' },
        });
        expect(findHotel).toHaveBeenCalledWith({
          where: { id: roomType.hotelId },
          lock: { mode: 'pessimistic_read' },
        });
      });

      it('keeps pending cancellations free even within the penalty period', async (): Promise<void> => {
        hotel.freeCancellationHours = 48;
        hotel.cancellationFeePercent = 100;
        const response: BookingResponeDto = await cancel();
        expect(response.cancellationFee).toBe(0);
      });

      it('requires confirmation again when the hotel changes the fee after the quote', async (): Promise<void> => {
        booking.status = BookingStatus.ACCEPT;
        const quote = await context.run({ user: currentUser }, () =>
          service.getCancellationQuote(booking.id),
        );
        hotel.cancellationFeePercent = 50;
        await expect(
          context.run({ user: currentUser }, () =>
            service.cancelMyBooking(booking.id, {
              expectedCancellationFee: quote.estimatedCancellationFee,
            }),
          ),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(booking.status).toBe(BookingStatus.ACCEPT);
        expect(booking.cancellationFee).toBe(0);
        expect(saveBooking).not.toHaveBeenCalled();
      });

      it('does not charge a new fee when time crosses the quoted free deadline', async (): Promise<void> => {
        booking.status = BookingStatus.ACCEPT;
        jest.setSystemTime(new Date('2099-11-30T03:00:00.000Z'));
        const quote = await context.run({ user: currentUser }, () =>
          service.getCancellationQuote(booking.id),
        );
        expect(quote.estimatedCancellationFee).toBe(0);
        jest.setSystemTime(new Date('2099-11-30T03:00:00.001Z'));
        await expect(
          context.run({ user: currentUser }, () =>
            service.cancelMyBooking(booking.id, { expectedCancellationFee: 0 }),
          ),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(saveBooking).not.toHaveBeenCalled();
      });

      it('saves the confirmed fee using the same policy as the quote', async (): Promise<void> => {
        booking.status = BookingStatus.ACCEPT;
        hotel.cancellationFeePercent = 20;
        const quote = await context.run({ user: currentUser }, () =>
          service.getCancellationQuote(booking.id),
        );
        const response = await context.run({ user: currentUser }, () =>
          service.cancelMyBooking(booking.id, {
            expectedCancellationFee: quote.estimatedCancellationFee,
          }),
        );
        expect(response.cancellationFee).toBe(40000);
      });

      it.each(['room', 'roomType', 'hotel'])(
        'does not cancel when %s cannot be read',
        async (missing: string): Promise<void> => {
          if (missing === 'room') {
            findRoom.mockResolvedValue(null);
          } else if (missing === 'roomType') {
            jest
              .spyOn(manager.getRepository(RoomTypeEntity), 'findOne')
              .mockResolvedValue(null);
          } else {
            jest
              .spyOn(manager.getRepository(HotelEntity), 'findOne')
              .mockResolvedValue(null);
          }
          await expect(cancel()).rejects.toBeInstanceOf(NotFoundException);
          expect(saveBooking).not.toHaveBeenCalled();
        },
      );

      it('requires authentication before accessing the database', async (): Promise<void> => {
        await expect(service.cancelMyBooking(booking.id)).rejects.toThrow();
        expect(transaction).not.toHaveBeenCalled();
      });

      it('rejects another user booking without changing it', async (): Promise<void> => {
        booking.userId = 'another-user';
        await expect(cancel()).rejects.toBeInstanceOf(ForbiddenException);
        expect(saveBooking).not.toHaveBeenCalled();
        expect(booking.status).toBe(BookingStatus.PENDING);
        expect(booking.cancelledAt).toBeNull();
        expect(booking.cancellationFee).toBe(0);
      });

      it('rejects a missing booking', async (): Promise<void> => {
        findBooking.mockResolvedValue(null);
        await expect(cancel()).rejects.toBeInstanceOf(NotFoundException);
        expect(saveBooking).not.toHaveBeenCalled();
      });

      it.each([BookingStatus.CANCEL, BookingStatus.EXPIRED])(
        'rejects booking status %s without overwriting recorded fees',
        async (status: BookingStatus): Promise<void> => {
          booking.status = status;
          booking.cancellationFee = 60000;
          await expect(cancel()).rejects.toBeInstanceOf(ConflictException);
          expect(saveBooking).not.toHaveBeenCalled();
          expect(booking.cancellationFee).toBe(60000);
        },
      );

      it('rejects repeated cancellation without charging again', async (): Promise<void> => {
        booking.status = BookingStatus.ACCEPT;
        await cancel();
        const cancelledAt: Date | null = booking.cancelledAt;
        await expect(cancel()).rejects.toBeInstanceOf(ConflictException);
        expect(saveBooking).toHaveBeenCalledTimes(1);
        expect(booking.cancellationFee).toBe(60000);
        expect(booking.cancelledAt).toBe(cancelledAt);
      });

      it('propagates save failures through the transaction', async (): Promise<void> => {
        const error: Error = new Error('Database unavailable');
        saveBooking.mockRejectedValue(error);
        await expect(cancel()).rejects.toBe(error);
      });

      it('propagates response query failures through the cancellation transaction', async (): Promise<void> => {
        const error: Error = new Error('Response query unavailable');
        findBooking.mockResolvedValueOnce(booking).mockRejectedValueOnce(error);
        await expect(cancel()).rejects.toBe(error);
        expect(saveBooking).toHaveBeenCalledTimes(1);
      });
    });

    describe('updateBookingStatus', (): void => {
      let booking: Booking;
      let findBooking: jest.SpiedFunction<Repository<Booking>['findOne']>;
      const notificationDto: CreateNotificationDto = {
        title: 'Thông báo do staff nhập',
        message: 'Nội dung do staff nhập khi xử lý đơn',
      };
      const staff: AuthenticatedUser = {
        id: 'staff-id',
        username: 'staff',
        role: Role.STAFF,
        hotelId: 'hotel',
      };

      beforeEach((): void => {
        booking = new BookingEntity();
        booking.id = 'booking-id';
        booking.roomId = room.id;
        booking.userId = currentUser.id;
        booking.startTime = new Date(dto.startTime);
        booking.endTime = new Date(dto.endTime);
        booking.status = BookingStatus.PENDING;
        booking.totalPrice = 200000;
        booking.cancellationFee = 0;
        booking.cancelledAt = null;
        setBookingDisplayNames(booking);
        findBooking = jest
          .spyOn(repository, 'findOne')
          .mockResolvedValue(booking);
      });

      function update(status: BookingStatus): Promise<string> {
        return context.run({ user: staff }, (): Promise<string> =>
          service.updateBookingStatus(booking.id, status, notificationDto),
        );
      }

      it.each([BookingStatus.ACCEPT, BookingStatus.CANCEL])(
        'blocks staff decision %s after checkout before the next sweep',
        async (status: BookingStatus): Promise<void> => {
          booking.endTime = new Date(Date.now() - 1);
          await expect(update(status)).rejects.toBeInstanceOf(
            ConflictException,
          );
          expect(saveBooking).not.toHaveBeenCalled();
          expect(booking.status).toBe(BookingStatus.PENDING);
        },
      );

      it('charges the accepted cancellation fee when staff accepts before the owner cancels', async (): Promise<void> => {
        booking.startTime = new Date(Date.now() + 3600000);
        saveBooking.mockResolvedValue(booking);
        await update(BookingStatus.ACCEPT);
        const response: BookingResponeDto = await context.run(
          { user: currentUser },
          (): Promise<BookingResponeDto> => service.cancelMyBooking(booking.id),
        );
        expect(response.status).toBe(BookingStatus.CANCEL);
        expect(response.cancellationFee).toBe(60000);
        expect(response.totalPrice).toBe(200000);
        expect(saveBooking).toHaveBeenCalledTimes(2);
      });

      it('rejects staff acceptance after the owner has already cancelled for free', async (): Promise<void> => {
        saveBooking.mockResolvedValue(booking);
        await context.run(
          { user: currentUser },
          (): Promise<BookingResponeDto> => service.cancelMyBooking(booking.id),
        );
        await expect(update(BookingStatus.ACCEPT)).rejects.toBeInstanceOf(
          ConflictException,
        );
        expect(booking.status).toBe(BookingStatus.CANCEL);
        expect(booking.cancellationFee).toBe(0);
        expect(saveBooking).toHaveBeenCalledTimes(1);
      });

      it('accepts pending booking without changing its price or owner', async (): Promise<void> => {
        await expect(update(BookingStatus.ACCEPT)).resolves.toBe(
          'Cập nhật trạng thái booking thành công',
        );
        expect(findBooking).toHaveBeenCalledWith({
          where: { id: booking.id },
          lock: { mode: 'pessimistic_write' },
        });
        expect(saveBooking).toHaveBeenCalledTimes(1);
        expect(booking.status).toBe(BookingStatus.ACCEPT);
        expect(booking.userId).toBe(currentUser.id);
        expect(booking.totalPrice).toBe(200000);
        expect(booking.cancelledAt).toBeNull();
        expect(createNotification).toHaveBeenCalledTimes(1);
        expect(createNotification).toHaveBeenCalledWith(
          booking.userId,
          notificationDto,
          manager,
        );
      });

      it.each([BookingStatus.ACCEPT, BookingStatus.CANCEL])(
        'does not create duplicate notifications when staff retries status %s',
        async (status: BookingStatus): Promise<void> => {
          await update(status);
          await expect(update(status)).rejects.toBeInstanceOf(
            ConflictException,
          );
          expect(createNotification).toHaveBeenCalledTimes(1);
        },
      );

      it.each([BookingStatus.ACCEPT, BookingStatus.CANCEL])(
        'propagates notification failure through the booking transaction for %s',
        async (status: BookingStatus): Promise<void> => {
          const error: Error = new Error('Notification insert failed');
          createNotification.mockRejectedValue(error);
          await expect(update(status)).rejects.toBe(error);
          expect(transaction).toHaveBeenCalledWith(
            'READ COMMITTED',
            expect.any(Function),
          );
          expect(createNotification).toHaveBeenCalledWith(
            booking.userId,
            expect.anything(),
            manager,
          );
        },
      );

      it('cancels pending booking with a timestamp and no customer cancellation fee', async (): Promise<void> => {
        await update(BookingStatus.CANCEL);
        expect(booking.status).toBe(BookingStatus.CANCEL);
        expect(booking.cancelledAt).toBeInstanceOf(Date);
        expect(booking.cancellationFee).toBe(0);
        expect(booking.totalPrice).toBe(200000);
        expect(createNotification).toHaveBeenCalledTimes(1);
        expect(createNotification).toHaveBeenCalledWith(
          booking.userId,
          notificationDto,
          manager,
        );
      });

      it('requires authentication', async (): Promise<void> => {
        await expect(
          service.updateBookingStatus(
            booking.id,
            BookingStatus.ACCEPT,
            notificationDto,
          ),
        ).rejects.toThrow();
        expect(transaction).not.toHaveBeenCalled();
      });

      it.each([Role.CUSTOMER, Role.MANAGER, Role.ADMIN])(
        'rejects role %s',
        async (role: Role): Promise<void> => {
          await expect(
            context.run({ user: { ...staff, role } }, (): Promise<string> =>
              service.updateBookingStatus(
                booking.id,
                BookingStatus.ACCEPT,
                notificationDto,
              ),
            ),
          ).rejects.toBeInstanceOf(ForbiddenException);
          expect(transaction).not.toHaveBeenCalled();
        },
      );

      it('rejects staff without an assigned hotel', async (): Promise<void> => {
        await expect(
          context.run(
            { user: { ...staff, hotelId: null } },
            (): Promise<string> =>
              service.updateBookingStatus(
                booking.id,
                BookingStatus.ACCEPT,
                notificationDto,
              ),
          ),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(transaction).not.toHaveBeenCalled();
      });

      it('rejects bookings from another hotel before saving', async (): Promise<void> => {
        roomType.hotelId = 'another-hotel';
        await expect(update(BookingStatus.ACCEPT)).rejects.toBeInstanceOf(
          ForbiddenException,
        );
        expect(saveBooking).not.toHaveBeenCalled();
        expect(createNotification).not.toHaveBeenCalled();
      });

      it('rejects missing bookings', async (): Promise<void> => {
        findBooking.mockResolvedValue(null);
        await expect(update(BookingStatus.ACCEPT)).rejects.toBeInstanceOf(
          NotFoundException,
        );
        expect(saveBooking).not.toHaveBeenCalled();
      });

      it.each([BookingStatus.PENDING, BookingStatus.EXPIRED])(
        'rejects requested status %s',
        async (status: BookingStatus): Promise<void> => {
          await expect(update(status)).rejects.toBeInstanceOf(
            BadRequestException,
          );
          expect(transaction).not.toHaveBeenCalled();
        },
      );

      it.each([
        BookingStatus.ACCEPT,
        BookingStatus.CANCEL,
        BookingStatus.EXPIRED,
      ])(
        'rejects processed booking %s',
        async (status: BookingStatus): Promise<void> => {
          booking.status = status;
          await expect(update(BookingStatus.ACCEPT)).rejects.toBeInstanceOf(
            ConflictException,
          );
          expect(saveBooking).not.toHaveBeenCalled();
        },
      );

      it('propagates save failures', async (): Promise<void> => {
        const error: Error = new Error('Database unavailable');
        saveBooking.mockRejectedValue(error);
        await expect(update(BookingStatus.ACCEPT)).rejects.toBe(error);
        expect(createNotification).not.toHaveBeenCalled();
      });
    });
  });

  it('requires a signed-in user before querying bookings', async (): Promise<void> => {
    await expect(service.getMyBooking()).rejects.toThrow();
    expect(find).not.toHaveBeenCalled();
  });

  it('returns 404 when the current user has no bookings', async (): Promise<void> => {
    await expect(
      context.run({ user: currentUser }, (): Promise<BookingResponeDto[]> =>
        service.getMyBooking(),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: currentUser.id },
        relations: { user: true, room: { roomType: { hotel: true } } },
        order: { createdAt: 'DESC', id: 'DESC' },
        skip: 0,
        take: 10,
      }),
    );
  });

  it('requests the second page of the current user bookings and returns 404 for an empty page', async (): Promise<void> => {
    await expect(
      context.run({ user: currentUser }, (): Promise<BookingResponeDto[]> =>
        service.getMyBooking(2),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: currentUser.id },
        order: { createdAt: 'DESC', id: 'DESC' },
        skip: 10,
        take: 10,
      }),
    );
  });

  it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])(
    'rejects invalid current user booking page %s before querying',
    async (page: number): Promise<void> => {
      await expect(
        context.run({ user: currentUser }, (): Promise<BookingResponeDto[]> =>
          service.getMyBooking(page),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(find).not.toHaveBeenCalled();
    },
  );

  it('returns DTOs in repository order without user or room relations', async (): Promise<void> => {
    const booking: Booking = new BookingEntity();
    booking.id = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    booking.userId = currentUser.id;
    booking.roomId = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    booking.guestCount = 2;
    booking.startTime = new Date('2026-12-01T03:00:00.000Z');
    booking.endTime = new Date('2026-12-01T05:00:00.000Z');
    booking.totalPrice = 200000;
    booking.status = BookingStatus.CANCEL;
    booking.cancellationFee = 20000;
    booking.createdAt = new Date('2026-11-25T01:00:00.000Z');
    booking.cancelledAt = new Date('2026-11-25T02:00:00.000Z');
    // Relation có dữ liệu nhạy cảm cũng không được mapper sao chép sang DTO.
    setBookingDisplayNames(booking);
    find.mockResolvedValue([booking]);

    const responses: BookingResponeDto[] = await context.run(
      { user: currentUser },
      (): Promise<BookingResponeDto[]> => service.getMyBooking(),
    );
    expect(responses).toHaveLength(1);
    expect(responses[0]).toBeInstanceOf(BookingResponeDto);
    expect(responses[0]).toMatchObject({
      id: booking.id,
      userId: booking.userId,
      userName: 'Nguyễn Hữu Duy',
      roomId: booking.roomId,
      roomName: '101',
      roomTypeName: 'Aurora Deluxe',
      guestCount: booking.guestCount,
      hotelId: 'hotel-id',
      hotelName: 'Aurora Hotel',
      startTime: booking.startTime,
      endTime: booking.endTime,
      totalPrice: booking.totalPrice,
      status: booking.status,
      cancellationFee: booking.cancellationFee,
      createdAt: booking.createdAt,
      cancelledAt: booking.cancelledAt,
    });
    expect(responses[0]).not.toHaveProperty('user');
    expect(responses[0]).not.toHaveProperty('room');
    expect(responses[0]).not.toHaveProperty('passwordHash');
    expect(find).toHaveBeenCalledTimes(1);
    expect(find.mock.calls[0][0]).toHaveProperty('select.user', {
      id: true,
      fullName: true,
    });
    expect(find.mock.calls[0][0]).toHaveProperty('select.room', {
      id: true,
      name: true,
      roomType: {
        id: true,
        name: true,
        hotelId: true,
        hotel: { id: true, name: true },
      },
    });
  });

  it('propagates database failures instead of treating them as an empty list', async (): Promise<void> => {
    const error: Error = new Error('Database unavailable');
    find.mockRejectedValue(error);
    await expect(
      context.run({ user: currentUser }, (): Promise<BookingResponeDto[]> =>
        service.getMyBooking(),
      ),
    ).rejects.toBe(error);
  });
});
