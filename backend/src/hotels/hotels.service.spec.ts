import { jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { DataSource, EntityManager, ILike, Repository } from 'typeorm';
import { HotelStatus } from '../common/enums/hotel-status.enum';
import { HotelResponeDto } from './dto/hotelRespone.dto';
import { HotelDetailResponeDto } from './dto/hotelDetailRespone.dto';
import type { Hotel } from './entities/hotel.entity';
import type { HotelsService } from './hotels.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import type { RoomType } from '../room-types/entities/room-type.entity';
import { RoomTypeResponeDto } from '../room-types/dto/roomTypeRespone.dto';
import { HotelFilterDto } from './dto/hotelFilter.dto';
import { CreateHotelDto } from './dto/createHotel.dto';
import { UpdateHotelDto } from './dto/updateHotel.dto';

jest.unstable_mockModule('../rooms/entities/room.entity', () => ({
  Room: class Room {},
}));

jest.unstable_mockModule('../room-types/entities/room-type.entity', () => ({
  RoomType: class RoomType {},
}));

jest.unstable_mockModule('./entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));

describe('HotelsService.getAllHotel', (): void => {
  let service: HotelsService;
  let Service: typeof import('./hotels.service').HotelsService;
  let HotelEntity: typeof import('./entities/hotel.entity').Hotel;
  let RoomTypeEntity: typeof import('../room-types/entities/room-type.entity').RoomType;
  let RoomTypesServiceClass: typeof import('../room-types/room-types.service').RoomTypesService;
  let RoomsServiceClass: typeof import('../rooms/rooms.service').RoomsService;
  let RoomEntity: typeof import('../rooms/entities/room.entity').Room;
  const find = jest.fn<Repository<Hotel>['find']>();
  let repository: Repository<Hotel>;
  let roomTypesRepository: Repository<RoomType>;
  const context: AuthenticationContext<AuthenticatedUser> =
    new AuthenticationContext<AuthenticatedUser>();

  beforeAll(async (): Promise<void> => {
    Service = (await import('./hotels.service.js')).HotelsService;
    HotelEntity = (await import('./entities/hotel.entity.js')).Hotel;
    RoomTypeEntity = (
      await import('../room-types/entities/room-type.entity.js')
    ).RoomType;
    RoomTypesServiceClass = (
      await import('../room-types/room-types.service.js')
    ).RoomTypesService;
    RoomsServiceClass = (await import('../rooms/rooms.service.js'))
      .RoomsService;
    RoomEntity = (await import('../rooms/entities/room.entity.js')).Room;
  });

  beforeEach((): void => {
    find.mockReset();
    find.mockResolvedValue([]);
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    repository = manager.getRepository(HotelEntity);
    jest.spyOn(repository, 'find').mockImplementation(find);
    roomTypesRepository = manager.getRepository(RoomTypeEntity);
    service = new Service(
      repository,
      context,
      new RoomTypesServiceClass(
        roomTypesRepository,
        repository,
        new RoomsServiceClass(manager.getRepository(RoomEntity), context),
        context,
      ),
    );
  });

  describe('createHotel', (): void => {
    const admin: AuthenticatedUser = {
      id: 'admin-id',
      username: 'admin',
      role: Role.ADMIN,
      hotelId: null,
    };
    const dto: CreateHotelDto = {
      name: 'New Hotel',
      address: '101 phố mẫu',
      city: 'Hà Nội',
      phone: '0901234567',
      freeCancellationHours: 6,
      cancellationFeePercent: 30,
    };
    let savedHotel: Hotel;
    let save: jest.SpiedFunction<Repository<Hotel>['save']>;

    beforeEach((): void => {
      savedHotel = new HotelEntity();
      savedHotel.id = 'new-hotel-id';
      savedHotel.name = dto.name;
      savedHotel.description = null;
      savedHotel.address = dto.address;
      savedHotel.city = dto.city;
      savedHotel.phone = dto.phone;
      savedHotel.status = HotelStatus.ACTIVE;
      savedHotel.freeCancellationHours = dto.freeCancellationHours;
      savedHotel.cancellationFeePercent = dto.cancellationFeePercent;
      Reflect.set(savedHotel, 'staffs', [{ passwordHash: 'private' }]);
      Reflect.set(savedHotel, 'roomTypes', [{ id: 'private-room-type' }]);
      save = jest.spyOn(repository, 'save').mockResolvedValue(savedHotel);
    });

    function create(input: CreateHotelDto = dto): Promise<HotelResponeDto> {
      return context.run({ user: admin }, (): Promise<HotelResponeDto> =>
        service.createHotel(input),
      );
    }

    it('saves an active hotel and returns its generated ID without relations', async (): Promise<void> => {
      const response: HotelResponeDto = await create();
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith({
        name: dto.name,
        description: null,
        address: dto.address,
        city: dto.city,
        phone: dto.phone,
        status: HotelStatus.ACTIVE,
        freeCancellationHours: dto.freeCancellationHours,
        cancellationFeePercent: dto.cancellationFeePercent,
      });
      expect(response).toBeInstanceOf(HotelResponeDto);
      expect(response).toEqual({
        id: savedHotel.id,
        name: dto.name,
        description: null,
        address: dto.address,
        city: dto.city,
        phone: dto.phone,
        status: HotelStatus.ACTIVE,
        freeCancellationHours: dto.freeCancellationHours,
        cancellationFeePercent: dto.cancellationFeePercent,
      });
    });

    it.each([null, 'Khách sạn mới'])(
      'accepts the optional description %s',
      async (description: string | null): Promise<void> => {
        savedHotel.description = description;
        const response: HotelResponeDto = await create({ ...dto, description });
        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({ description: description }),
        );
        expect(response.description).toBe(description);
      },
    );

    it('requires authentication before saving', async (): Promise<void> => {
      await expect(service.createHotel(dto)).rejects.toThrow();
      expect(save).not.toHaveBeenCalled();
    });

    it.each([Role.CUSTOMER, Role.STAFF, Role.MANAGER])(
      'denies hotel creation by %s',
      async (role: Role): Promise<void> => {
        const currentUser: AuthenticatedUser = {
          id: 'user-id',
          username: 'user',
          role: role,
          hotelId: 'hotel-id',
        };
        await expect(
          context.run({ user: currentUser }, (): Promise<HotelResponeDto> =>
            service.createHotel(dto),
          ),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(save).not.toHaveBeenCalled();
      },
    );

    it('propagates persistence failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      save.mockRejectedValue(error);
      await expect(create()).rejects.toBe(error);
    });
  });

  describe('searchHotels', (): void => {
    let hotel: Hotel;

    beforeEach((): void => {
      hotel = new HotelEntity();
      hotel.id = 'hotel-id';
      hotel.name = 'The Aurora Hotel';
      hotel.description = null;
      hotel.address = '101 phố mẫu';
      hotel.city = 'Hà Nội';
      hotel.phone = '0901234567';
      hotel.status = HotelStatus.ACTIVE;
      hotel.freeCancellationHours = 24;
      hotel.cancellationFeePercent = 30;
      Reflect.set(hotel, 'roomTypes', [{ id: 'private-room-type' }]);
      Reflect.set(hotel, 'staffs', [{ passwordHash: 'private' }]);
      find.mockResolvedValue([hotel]);
    });

    it('combines nonblank filters with OR and returns basic response DTOs', async (): Promise<void> => {
      const responses: HotelResponeDto[] = await service.searchHotels({
        name: '  Aurora ',
        city: ' Đà Nẵng ',
        address: ' biển ',
        page: '2',
      });
      expect(find).toHaveBeenCalledWith({
        where: [
          { name: ILike('%Aurora%') },
          { city: ILike('%Đà Nẵng%') },
          { address: ILike('%biển%') },
        ],
        order: { name: 'ASC', id: 'ASC' },
        skip: 10,
        take: 10,
      });
      expect(responses[0]).toBeInstanceOf(HotelResponeDto);
      expect(responses).toEqual([
        {
          id: hotel.id,
          name: hotel.name,
          description: null,
          address: hotel.address,
          city: hotel.city,
          phone: hotel.phone,
          status: hotel.status,
          freeCancellationHours: 24,
          cancellationFeePercent: 30,
        },
      ]);
    });

    it.each([
      {
        dto: { name: 'Aurora', city: null, address: null },
        where: [{ name: ILike('%Aurora%') }],
      },
      {
        dto: { name: 'Aurora', city: ' ', address: '' },
        where: [{ name: ILike('%Aurora%') }],
      },
      { dto: { city: 'Hà Nội' }, where: [{ city: ILike('%Hà Nội%') }] },
      { dto: { address: '101' }, where: [{ address: ILike('%101%') }] },
    ])(
      'includes only nonblank conditions: $dto',
      async (testCase): Promise<void> => {
        await service.searchHotels(testCase.dto);
        expect(find).toHaveBeenCalledWith({
          where: testCase.where,
          order: { name: 'ASC', id: 'ASC' },
          skip: 0,
          take: 10,
        });
      },
    );

    it('calls getAllHotel for omitted filters', async (): Promise<void> => {
      const getAll = jest.spyOn(service, 'getAllHotel');
      await service.searchHotels({});
      expect(getAll).toHaveBeenCalledWith(1);
      expect(find).toHaveBeenCalledWith({
        order: { name: 'ASC', id: 'ASC' },
        skip: 0,
        take: 10,
      });
    });

    it('calls getAllHotel with the requested page when all filters are blank', async (): Promise<void> => {
      const getAll = jest.spyOn(service, 'getAllHotel');
      await service.searchHotels({
        name: '',
        city: '  ',
        address: '\t',
        page: '2',
      });
      expect(getAll).toHaveBeenCalledWith(2);
      expect(find).toHaveBeenCalledWith({
        order: { name: 'ASC', id: 'ASC' },
        skip: 10,
        take: 10,
      });
    });

    it('lists the requested page when every filter is null', async (): Promise<void> => {
      await service.searchHotels({
        name: null,
        city: null,
        address: null,
        page: '2',
      });
      expect(find).toHaveBeenCalledWith({
        order: { name: 'ASC', id: 'ASC' },
        skip: 10,
        take: 10,
      });
    });

    it('returns 404 for no matching data', async (): Promise<void> => {
      find.mockResolvedValue([]);
      await expect(
        service.searchHotels({ city: 'Missing' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns 404 if getAllHotel has no data for empty filters', async (): Promise<void> => {
      find.mockResolvedValue([]);
      await expect(service.searchHotels({})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('escapes wildcard characters for every filter', async (): Promise<void> => {
      await service.searchHotels({
        name: '100%',
        city: 'A_B',
        address: 'C\\D',
      });
      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: [
            { name: ILike('%100\\%%') },
            { city: ILike('%A\\_B%') },
            { address: ILike('%C\\\\D%') },
          ],
        }),
      );
    });

    it.each(['0', '-1', '1.5', 'abc', '9007199254740991'])(
      'rejects invalid page %s',
      async (page: string): Promise<void> => {
        const dto: HotelFilterDto = { name: 'Aurora', page: page };
        await expect(service.searchHotels(dto)).rejects.toBeInstanceOf(
          BadRequestException,
        );
        expect(find).not.toHaveBeenCalled();
      },
    );

    it('propagates database failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      find.mockRejectedValue(error);
      await expect(service.searchHotels({ city: 'Hà Nội' })).rejects.toBe(
        error,
      );
    });
  });

  describe('getHotelDetail', (): void => {
    let hotel: Hotel;
    let findOne: jest.SpiedFunction<Repository<Hotel>['findOne']>;
    let findRoomTypes: jest.SpiedFunction<Repository<RoomType>['find']>;

    beforeEach((): void => {
      hotel = new HotelEntity();
      hotel.id = 'hotel-id';
      hotel.name = 'The Aurora Hotel';
      hotel.description = null;
      hotel.address = '101 phố mẫu';
      hotel.city = 'Hà Nội';
      hotel.phone = '0901234567';
      hotel.status = HotelStatus.ACTIVE;
      hotel.freeCancellationHours = 24;
      hotel.cancellationFeePercent = 30;
      hotel.roomTypes = [];
      findOne = jest.spyOn(repository, 'findOne').mockResolvedValue(hotel);
      findRoomTypes = jest
        .spyOn(roomTypesRepository, 'find')
        .mockResolvedValue([]);
    });

    it('returns hotel details with nested room type DTOs and no other relations', async (): Promise<void> => {
      const roomType: RoomType = new RoomTypeEntity();
      roomType.id = 'room-type-id';
      roomType.hotelId = hotel.id;
      roomType.name = 'Aurora Deluxe';
      roomType.description = null;
      roomType.capacity = 2;
      roomType.pricePerHour = 80000;
      roomType.isActive = true;
      Reflect.set(roomType, 'rooms', [{ id: 'room-id' }]);
      hotel.roomTypes = [roomType];
      findRoomTypes.mockResolvedValue([roomType]);
      Reflect.set(hotel, 'staffs', [{ passwordHash: 'private' }]);
      Reflect.set(hotel, 'reviews', [{ userId: 'private-user' }]);

      const response: HotelDetailResponeDto = await service.getHotelDetail(
        hotel.id,
      );
      expect(response).toBeInstanceOf(HotelDetailResponeDto);
      expect(response.roomTypes[0]).toBeInstanceOf(RoomTypeResponeDto);
      expect(response).toEqual({
        id: hotel.id,
        name: hotel.name,
        description: null,
        address: hotel.address,
        city: hotel.city,
        phone: hotel.phone,
        status: hotel.status,
        freeCancellationHours: 24,
        cancellationFeePercent: 30,
        roomTypes: [
          {
            id: roomType.id,
            hotelId: hotel.id,
            name: roomType.name,
            description: null,
            capacity: 2,
            pricePerHour: 80000,
            isActive: true,
          },
        ],
      });
      expect(findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: hotel.id },
        }),
      );
      expect(findOne).toHaveBeenCalledTimes(1);
      expect(findRoomTypes).toHaveBeenCalledTimes(1);
      expect(findRoomTypes).toHaveBeenCalledWith({
        where: { hotelId: hotel.id },
        order: { name: 'ASC', id: 'ASC' },
        skip: 0,
        take: 10,
      });
      expect(findOne.mock.calls[0][0]).not.toHaveProperty('relations');
    });

    it('returns hotel details with an empty list when no room types exist', async (): Promise<void> => {
      const response: HotelDetailResponeDto = await service.getHotelDetail(
        hotel.id,
      );
      expect(response.id).toBe(hotel.id);
      expect(response.roomTypes).toEqual([]);
    });

    it('returns 404 for a missing hotel', async (): Promise<void> => {
      findOne.mockResolvedValue(null);
      await expect(service.getHotelDetail('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(findRoomTypes).not.toHaveBeenCalled();
    });

    it('uses the requested room type page without loading other hotel relations', async (): Promise<void> => {
      const response: HotelDetailResponeDto = await service.getHotelDetail(
        hotel.id,
        2,
      );
      expect(response.roomTypes).toEqual([]);
      expect(findRoomTypes).toHaveBeenCalledWith({
        where: { hotelId: hotel.id },
        order: { name: 'ASC', id: 'ASC' },
        skip: 10,
        take: 10,
      });
    });

    it('propagates failures loading the room types', async (): Promise<void> => {
      const error: Error = new Error('Room type query failed');
      findRoomTypes.mockRejectedValue(error);
      await expect(service.getHotelDetail(hotel.id)).rejects.toBe(error);
    });

    it('propagates database failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      findOne.mockRejectedValue(error);
      await expect(service.getHotelDetail(hotel.id)).rejects.toBe(error);
    });
  });

  describe('updateHotelStatus', (): void => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const manager: AuthenticatedUser = {
      id: 'manager-id',
      username: 'manager',
      role: Role.MANAGER,
      hotelId: hotelId,
    };
    let update: jest.SpiedFunction<Repository<Hotel>['update']>;

    beforeEach((): void => {
      update = jest
        .spyOn(repository, 'update')
        .mockResolvedValue({ affected: 1, raw: [], generatedMaps: [] });
    });

    function changeStatus(
      user: AuthenticatedUser,
      status: HotelStatus = HotelStatus.INACTIVE,
    ): Promise<string> {
      return context.run({ user: user }, (): Promise<string> =>
        service.updateHotelStatus(hotelId, { status: status }),
      );
    }

    it('updates only supplied fields, accepts clearing description and zero cancellation values', async (): Promise<void> => {
      const dto: UpdateHotelDto = {
        name: 'Updated Hotel',
        description: null,
        freeCancellationHours: 0,
        cancellationFeePercent: 0,
      };
      Reflect.set(dto, 'id', 'another-hotel');
      await context.run({ user: manager }, (): Promise<string> =>
        service.updateHotelStatus(hotelId, dto),
      );
      expect(update).toHaveBeenCalledWith(
        { id: hotelId },
        {
          name: 'Updated Hotel',
          description: null,
          freeCancellationHours: 0,
          cancellationFeePercent: 0,
        },
      );
    });

    it('rejects an empty update without touching the database', async (): Promise<void> => {
      await expect(
        context.run({ user: manager }, (): Promise<string> =>
          service.updateHotelStatus(hotelId, {}),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(update).not.toHaveBeenCalled();
    });

    it.each([HotelStatus.ACTIVE, HotelStatus.INACTIVE])(
      'allows the hotel manager to set %s',
      async (status: HotelStatus): Promise<void> => {
        await expect(changeStatus(manager, status)).resolves.toBe(
          'Cập nhật thông tin khách sạn thành công',
        );
        expect(update).toHaveBeenCalledWith(
          { id: hotelId },
          { status: status },
        );
        expect(update).toHaveBeenCalledTimes(1);
      },
    );

    it('allows an admin without a hotel assignment', async (): Promise<void> => {
      const admin: AuthenticatedUser = {
        id: 'admin-id',
        username: 'admin',
        role: Role.ADMIN,
        hotelId: null,
      };
      await expect(changeStatus(admin)).resolves.toBe(
        'Cập nhật thông tin khách sạn thành công',
      );
    });

    it('requires authentication before updating', async (): Promise<void> => {
      await expect(
        service.updateHotelStatus(hotelId, { status: HotelStatus.INACTIVE }),
      ).rejects.toThrow();
      expect(update).not.toHaveBeenCalled();
    });

    it.each([Role.CUSTOMER, Role.STAFF])(
      'denies role %s',
      async (role: Role): Promise<void> => {
        const user: AuthenticatedUser = {
          id: manager.id,
          username: manager.username,
          role: role,
          hotelId: hotelId,
        };
        await expect(changeStatus(user)).rejects.toBeInstanceOf(
          ForbiddenException,
        );
        expect(update).not.toHaveBeenCalled();
      },
    );

    it.each([null, 'another-hotel'])(
      'denies a manager assigned to %s',
      async (assignedHotel: string | null): Promise<void> => {
        const user: AuthenticatedUser = {
          id: manager.id,
          username: manager.username,
          role: Role.MANAGER,
          hotelId: assignedHotel,
        };
        await expect(changeStatus(user)).rejects.toBeInstanceOf(
          ForbiddenException,
        );
        expect(update).not.toHaveBeenCalled();
      },
    );

    it('returns 404 if no hotel was updated', async (): Promise<void> => {
      update.mockResolvedValue({ affected: 0, raw: [], generatedMaps: [] });
      await expect(changeStatus(manager)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('propagates database failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      update.mockRejectedValue(error);
      await expect(changeStatus(manager)).rejects.toBe(error);
    });
  });

  it('defaults to the first 10 hotels and returns only explicit DTO fields', async (): Promise<void> => {
    const hotel: Hotel = new HotelEntity();
    hotel.id = 'hotel-id';
    hotel.name = 'The Aurora Hotel';
    hotel.description = null;
    hotel.address = '101 phố mẫu';
    hotel.city = 'Hà Nội';
    hotel.phone = '0901234567';
    hotel.status = HotelStatus.ACTIVE;
    hotel.freeCancellationHours = 24;
    hotel.cancellationFeePercent = 30;
    Reflect.set(hotel, 'staffs', [{ passwordHash: 'private' }]);
    Reflect.set(hotel, 'roomTypes', [{ id: 'room-type' }]);
    Reflect.set(hotel, 'reviews', [{ comment: 'Review' }]);
    find.mockResolvedValue([hotel]);

    const responses: HotelResponeDto[] = await service.getAllHotel();
    expect(find).toHaveBeenCalledWith({
      order: { name: 'ASC', id: 'ASC' },
      skip: 0,
      take: 10,
    });
    expect(responses[0]).toBeInstanceOf(HotelResponeDto);
    expect(responses).toEqual([
      {
        id: hotel.id,
        name: hotel.name,
        description: null,
        address: hotel.address,
        city: hotel.city,
        phone: hotel.phone,
        status: hotel.status,
        freeCancellationHours: 24,
        cancellationFeePercent: 30,
      },
    ]);
  });

  it('requests the next 10 hotels for page 2', async (): Promise<void> => {
    await expect(service.getAllHotel(2)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(find).toHaveBeenCalledWith({
      order: { name: 'ASC', id: 'ASC' },
      skip: 10,
      take: 10,
    });
  });

  it('returns 404 for an empty hotel list', async (): Promise<void> => {
    await expect(service.getAllHotel()).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])(
    'rejects invalid page %s without querying',
    async (page: number): Promise<void> => {
      await expect(service.getAllHotel(page)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(find).not.toHaveBeenCalled();
    },
  );

  it('propagates database failures', async (): Promise<void> => {
    const error: Error = new Error('Database unavailable');
    find.mockRejectedValue(error);
    await expect(service.getAllHotel()).rejects.toBe(error);
  });
});
