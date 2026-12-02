import { jest } from '@jest/globals';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  DataSource,
  EntityManager,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { RoomStatus } from '../common/enums/room-status.enum';
import { RoomTypeDetailResponeDto } from './dto/roomTypeDetailRespone.dto';
import { RoomResponeDto } from '../rooms/dto/roomRespone.dto';
import { RoomTypeResponeDto } from './dto/roomTypeRespone.dto';
import type { RoomType } from './entities/room-type.entity';
import type { RoomTypesService } from './room-types.service';
import type { Hotel } from '../hotels/entities/hotel.entity';
import type { Room } from '../rooms/entities/room.entity';
import { AuthenticationContext } from '@nestjs/authentication';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import { CreateRoomTypeDto } from './dto/createRoomType.dto';
import { UpdateRoomTypeDto } from './dto/updateRoomType.dto';

jest.unstable_mockModule('../rooms/entities/room.entity', () => ({
  Room: class Room {},
}));

jest.unstable_mockModule('../hotels/entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));

jest.unstable_mockModule('./entities/room-type.entity', () => ({
  RoomType: class RoomType {},
}));

describe('RoomTypesService.getRoomTypeDetail', (): void => {
  let service: RoomTypesService;
  let Service: typeof import('./room-types.service').RoomTypesService;
  let RoomTypeEntity: typeof import('./entities/room-type.entity').RoomType;
  let HotelEntity: typeof import('../hotels/entities/hotel.entity').Hotel;
  let RoomEntity: typeof import('../rooms/entities/room.entity').Room;
  let RoomsServiceClass: typeof import('../rooms/rooms.service').RoomsService;
  let repository: Repository<RoomType>;
  let hotelsRepository: Repository<Hotel>;
  let roomType: RoomType;
  const findOne = jest.fn<Repository<RoomType>['findOne']>();
  const find = jest.fn<Repository<RoomType>['find']>();
  const findRooms = jest.fn<Repository<Room>['find']>();

  beforeAll(async (): Promise<void> => {
    Service = (await import('./room-types.service.js')).RoomTypesService;
    RoomTypeEntity = (await import('./entities/room-type.entity.js')).RoomType;
    HotelEntity = (await import('../hotels/entities/hotel.entity.js')).Hotel;
    RoomEntity = (await import('../rooms/entities/room.entity.js')).Room;
    RoomsServiceClass = (await import('../rooms/rooms.service.js'))
      .RoomsService;
  });

  const context: AuthenticationContext<AuthenticatedUser> =
    new AuthenticationContext<AuthenticatedUser>();

  beforeEach((): void => {
    findOne.mockReset();
    findRooms.mockReset();
    findRooms.mockResolvedValue([]);
    find.mockReset();
    find.mockResolvedValue([]);
    roomType = new RoomTypeEntity();
    roomType.id = 'room-type-id';
    roomType.hotelId = 'hotel-id';
    roomType.name = 'Aurora Deluxe';
    roomType.description = null;
    roomType.capacity = 2;
    roomType.pricePerHour = 80000;
    roomType.isActive = true;
    roomType.rooms = [];
    findOne.mockResolvedValue(roomType);
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    repository = manager.getRepository(RoomTypeEntity);
    hotelsRepository = manager.getRepository(HotelEntity);
    jest.spyOn(repository, 'findOne').mockImplementation(findOne);
    jest.spyOn(repository, 'find').mockImplementation(find);
    const roomsRepository: Repository<Room> = manager.getRepository(RoomEntity);
    jest.spyOn(roomsRepository, 'find').mockImplementation(findRooms);
    const roomsService = new RoomsServiceClass(roomsRepository, context);
    service = new Service(repository, hotelsRepository, roomsService, context);
  });

  describe('createRoomType', (): void => {
    const manager: AuthenticatedUser = {
      id: 'manager-id',
      username: 'manager',
      role: Role.MANAGER,
      hotelId: 'hotel-id',
    };
    const dto: CreateRoomTypeDto = {
      name: 'Aurora Deluxe',
      capacity: 2,
      pricePerHour: 80000,
    };
    let hotelExists: jest.SpiedFunction<Repository<Hotel>['existsBy']>;
    let save: jest.SpiedFunction<Repository<RoomType>['save']>;

    beforeEach((): void => {
      hotelExists = jest
        .spyOn(hotelsRepository, 'existsBy')
        .mockResolvedValue(true);
      save = jest.spyOn(repository, 'save').mockResolvedValue(roomType);
    });

    function create(
      input: CreateRoomTypeDto = dto,
    ): Promise<RoomTypeResponeDto> {
      return context.run({ user: manager }, (): Promise<RoomTypeResponeDto> =>
        service.createRoomType(input),
      );
    }

    it('creates an active room type in the manager hotel and returns only DTO fields', async (): Promise<void> => {
      Reflect.set(roomType, 'hotel', { staffs: [{ passwordHash: 'private' }] });
      const response: RoomTypeResponeDto = await create();
      expect(hotelExists).toHaveBeenCalledWith({ id: manager.hotelId });
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith({
        hotelId: manager.hotelId,
        name: dto.name,
        description: null,
        capacity: dto.capacity,
        pricePerHour: dto.pricePerHour,
        isActive: true,
      });
      expect(response).toBeInstanceOf(RoomTypeResponeDto);
      expect(response).toEqual({
        id: roomType.id,
        hotelId: manager.hotelId,
        name: dto.name,
        description: null,
        capacity: dto.capacity,
        pricePerHour: dto.pricePerHour,
        isActive: true,
      });
    });

    it.each([null, 'Phòng đôi rộng rãi'])(
      'accepts the optional description %s',
      async (description: string | null): Promise<void> => {
        roomType.description = description;
        const response: RoomTypeResponeDto = await create({
          ...dto,
          description,
        });
        expect(save).toHaveBeenCalledWith(
          expect.objectContaining({ description: description }),
        );
        expect(response.description).toBe(description);
      },
    );

    it('requires authentication before accessing the database', async (): Promise<void> => {
      await expect(service.createRoomType(dto)).rejects.toThrow();
      expect(hotelExists).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it.each([Role.CUSTOMER, Role.STAFF, Role.ADMIN])(
      'denies room type creation by %s',
      async (role: Role): Promise<void> => {
        const currentUser: AuthenticatedUser = { ...manager, role };
        await expect(
          context.run({ user: currentUser }, (): Promise<RoomTypeResponeDto> =>
            service.createRoomType(dto),
          ),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(hotelExists).not.toHaveBeenCalled();
        expect(save).not.toHaveBeenCalled();
      },
    );

    it('denies managers without a hotel assignment', async (): Promise<void> => {
      const currentUser: AuthenticatedUser = { ...manager, hotelId: null };
      await expect(
        context.run({ user: currentUser }, (): Promise<RoomTypeResponeDto> =>
          service.createRoomType(dto),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(hotelExists).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('returns 404 without saving when the assigned hotel does not exist', async (): Promise<void> => {
      hotelExists.mockResolvedValue(false);
      await expect(create()).rejects.toBeInstanceOf(NotFoundException);
      expect(save).not.toHaveBeenCalled();
    });

    it('returns 404 if saving fails with a hotel foreign key violation', async (): Promise<void> => {
      const driverError: Error & { code: string } = Object.assign(
        new Error('Foreign key violation'),
        { code: '23503' },
      );
      save.mockRejectedValue(new QueryFailedError('INSERT', [], driverError));
      await expect(create()).rejects.toBeInstanceOf(NotFoundException);
    });

    it('propagates hotel lookup failures without saving', async (): Promise<void> => {
      const error: Error = new Error('Hotel lookup failed');
      hotelExists.mockRejectedValue(error);
      await expect(create()).rejects.toBe(error);
      expect(save).not.toHaveBeenCalled();
    });

    it('propagates unexpected persistence failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      save.mockRejectedValue(error);
      await expect(create()).rejects.toBe(error);
    });
  });

  describe('updateRoomType', (): void => {
    const managerUser: AuthenticatedUser = {
      id: 'manager-id',
      username: 'manager',
      role: Role.MANAGER,
      hotelId: 'hotel-id',
    };
    let update: jest.SpiedFunction<Repository<RoomType>['update']>;

    beforeEach((): void => {
      update = jest.spyOn(repository, 'update').mockResolvedValue({
        affected: 1,
        raw: [],
        generatedMaps: [],
      });
    });

    function change(
      dto: UpdateRoomTypeDto,
      user: AuthenticatedUser = managerUser,
    ): Promise<string> {
      return context.run({ user: user }, (): Promise<string> =>
        service.updateRoomType(roomType.id, dto),
      );
    }

    it('updates explicit fields including zero price, null description and false activity', async (): Promise<void> => {
      const dto: UpdateRoomTypeDto = {
        name: 'Updated Deluxe',
        description: null,
        capacity: 3,
        pricePerHour: 0,
        isActive: false,
      };
      Reflect.set(dto, 'hotelId', 'another-hotel');
      await change(dto);
      expect(update).toHaveBeenCalledWith(
        { id: roomType.id, hotelId: managerUser.hotelId },
        {
          name: 'Updated Deluxe',
          description: null,
          capacity: 3,
          pricePerHour: 0,
          isActive: false,
        },
      );
    });

    it('preserves fields omitted from a partial update', async (): Promise<void> => {
      await change({ pricePerHour: 120000 });
      expect(update).toHaveBeenCalledWith(
        { id: roomType.id, hotelId: managerUser.hotelId },
        { pricePerHour: 120000 },
      );
    });

    it('requires authentication before querying', async (): Promise<void> => {
      await expect(
        service.updateRoomType(roomType.id, { isActive: false }),
      ).rejects.toThrow();
      expect(update).not.toHaveBeenCalled();
    });

    it.each([Role.ADMIN, Role.STAFF, Role.CUSTOMER])(
      'denies role %s',
      async (role: Role): Promise<void> => {
        await expect(
          change({ isActive: false }, { ...managerUser, role: role }),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(update).not.toHaveBeenCalled();
      },
    );

    it('denies a manager without an assignment or assigned to another hotel', async (): Promise<void> => {
      for (const hotelId of [null, 'another-hotel']) {
        await expect(
          change({ isActive: false }, { ...managerUser, hotelId: hotelId }),
        ).rejects.toBeInstanceOf(ForbiddenException);
      }
      expect(update).not.toHaveBeenCalled();
    });

    it('rejects an empty update without querying', async (): Promise<void> => {
      await expect(change({})).rejects.toBeInstanceOf(BadRequestException);
      expect(findOne).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });

    it('returns 404 for a missing room type', async (): Promise<void> => {
      findOne.mockResolvedValue(null);
      await expect(change({ isActive: false })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(update).not.toHaveBeenCalled();
    });

    it('returns 404 when the room type disappears or changes hotel before updating', async (): Promise<void> => {
      update.mockResolvedValue({ affected: 0, raw: [], generatedMaps: [] });
      await expect(change({ isActive: false })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('propagates database failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      update.mockRejectedValue(error);
      await expect(change({ isActive: false })).rejects.toBe(error);
    });
  });

  describe('getRoomType', (): void => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    let hotelExists: jest.SpiedFunction<Repository<Hotel>['existsBy']>;
    let findRoomTypes: jest.SpiedFunction<Repository<RoomType>['find']>;

    beforeEach((): void => {
      hotelExists = jest
        .spyOn(hotelsRepository, 'existsBy')
        .mockResolvedValue(true);
      findRoomTypes = jest.spyOn(repository, 'find').mockResolvedValue([]);
    });

    it('returns only explicit room type fields without authentication or relations', async (): Promise<void> => {
      const roomType: RoomType = new RoomTypeEntity();
      roomType.id = 'room-type-id';
      roomType.hotelId = hotelId;
      roomType.name = 'Aurora Deluxe';
      roomType.description = null;
      roomType.capacity = 2;
      roomType.pricePerHour = 80000;
      roomType.isActive = true;
      Reflect.set(roomType, 'hotel', { name: 'The Aurora Hotel' });
      Reflect.set(roomType, 'rooms', [{ id: 'private-room-id' }]);
      findRoomTypes.mockResolvedValue([roomType]);

      const responses: RoomTypeResponeDto[] =
        await service.getRoomType(hotelId);
      expect(hotelExists).toHaveBeenCalledWith({ id: hotelId });
      expect(findRoomTypes).toHaveBeenCalledWith({
        where: { hotelId: hotelId },
        order: { name: 'ASC', id: 'ASC' },
      });
      expect(responses[0]).toBeInstanceOf(RoomTypeResponeDto);
      expect(responses).toEqual([
        {
          id: roomType.id,
          hotelId: hotelId,
          name: 'Aurora Deluxe',
          description: null,
          capacity: 2,
          pricePerHour: 80000,
          isActive: true,
        },
      ]);
    });

    it('returns 404 for a missing hotel before querying room types', async (): Promise<void> => {
      hotelExists.mockResolvedValue(false);
      await expect(service.getRoomType(hotelId)).rejects.toThrow(
        'Không tìm thấy khách sạn',
      );
      expect(findRoomTypes).not.toHaveBeenCalled();
    });

    it('returns 404 if the hotel has no room types', async (): Promise<void> => {
      await expect(service.getRoomType(hotelId)).rejects.toThrow(
        'Khách sạn chưa có loại phòng nào',
      );
    });

    it('propagates room type query failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      findRoomTypes.mockRejectedValue(error);
      await expect(service.getRoomType(hotelId)).rejects.toBe(error);
    });
  });

  describe('getAllRoomType', (): void => {
    it('filters by hotel ID when reused by hotel detail', async (): Promise<void> => {
      find.mockResolvedValue([roomType]);
      const responses: RoomTypeResponeDto[] = await service.getAllRoomType(
        2,
        roomType.hotelId,
      );
      expect(responses[0].hotelId).toBe(roomType.hotelId);
      expect(find).toHaveBeenCalledWith({
        where: { hotelId: roomType.hotelId },
        order: { name: 'ASC', id: 'ASC' },
        skip: 10,
        take: 10,
      });
    });

    it('returns an empty nested list for hotel detail when the page has no room types', async (): Promise<void> => {
      await expect(
        service.getAllRoomType(1, roomType.hotelId),
      ).resolves.toEqual([]);
    });
    it('returns basic response DTOs without rooms and defaults to 10 records', async (): Promise<void> => {
      Reflect.set(roomType, 'rooms', [{ id: 'room-id' }]);
      Reflect.set(roomType, 'hotel', { name: 'Hotel' });
      find.mockResolvedValue([roomType]);
      const responses: RoomTypeResponeDto[] = await service.getAllRoomType();
      expect(responses[0]).toBeInstanceOf(RoomTypeResponeDto);
      expect(responses).toEqual([
        {
          id: roomType.id,
          hotelId: roomType.hotelId,
          name: roomType.name,
          description: null,
          capacity: 2,
          pricePerHour: 80000,
          isActive: true,
        },
      ]);
      expect(find).toHaveBeenCalledWith({
        order: { name: 'ASC', id: 'ASC' },
        skip: 0,
        take: 10,
      });
    });

    it('requests the next 10 records for page 2 and returns 404 for an empty page', async (): Promise<void> => {
      await expect(service.getAllRoomType(2)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(find).toHaveBeenCalledWith({
        order: { name: 'ASC', id: 'ASC' },
        skip: 10,
        take: 10,
      });
    });

    it.each([0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])(
      'rejects invalid page %s before querying',
      async (page: number): Promise<void> => {
        await expect(service.getAllRoomType(page)).rejects.toBeInstanceOf(
          BadRequestException,
        );
        expect(find).not.toHaveBeenCalled();
      },
    );

    it('propagates database failures', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      find.mockRejectedValue(error);
      await expect(service.getAllRoomType()).rejects.toBe(error);
    });
  });

  it('returns room type details and explicit room fields without bookings or other relations', async (): Promise<void> => {
    Reflect.set(roomType, 'hotel', { name: 'The Aurora Hotel' });
    Reflect.set(roomType, 'rooms', [
      {
        id: 'room-a',
        roomTypeId: roomType.id,
        name: '101',
        status: RoomStatus.ACTIVE,
        bookings: [{ userId: 'private' }],
      },
      {
        id: 'room-b',
        roomTypeId: roomType.id,
        name: '102',
        status: RoomStatus.INACTIVE,
      },
    ]);
    findRooms.mockResolvedValue(roomType.rooms);
    const response: RoomTypeDetailResponeDto = await service.getRoomTypeDetail(
      roomType.id,
    );
    expect(response).toBeInstanceOf(RoomTypeDetailResponeDto);
    expect(response.rooms[0]).toBeInstanceOf(RoomResponeDto);
    expect(response).toEqual({
      id: roomType.id,
      hotelId: roomType.hotelId,
      name: roomType.name,
      description: null,
      capacity: 2,
      pricePerHour: 80000,
      isActive: true,
      rooms: [
        {
          id: 'room-a',
          roomTypeId: roomType.id,
          name: '101',
          status: RoomStatus.ACTIVE,
        },
        {
          id: 'room-b',
          roomTypeId: roomType.id,
          name: '102',
          status: RoomStatus.INACTIVE,
        },
      ],
    });
    expect(findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: roomType.id },
      }),
    );
    expect(findOne).toHaveBeenCalledTimes(1);
    expect(findOne.mock.calls[0][0]).not.toHaveProperty('relations');
    expect(findRooms).toHaveBeenCalledTimes(1);
    expect(findRooms).toHaveBeenCalledWith({
      where: { roomTypeId: roomType.id },
      order: { name: 'ASC', id: 'ASC' },
      skip: 0,
      take: 10,
    });
  });

  it('returns the room type with an empty list if no rooms have been created', async (): Promise<void> => {
    const response: RoomTypeDetailResponeDto = await service.getRoomTypeDetail(
      roomType.id,
    );
    expect(response.id).toBe(roomType.id);
    expect(response.rooms).toEqual([]);
  });

  it('returns 404 for a missing room type', async (): Promise<void> => {
    findOne.mockResolvedValue(null);
    await expect(service.getRoomTypeDetail('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findRooms).not.toHaveBeenCalled();
  });

  it('loads the requested room page through RoomsService', async (): Promise<void> => {
    const response: RoomTypeDetailResponeDto = await service.getRoomTypeDetail(
      roomType.id,
      2,
    );
    expect(response.rooms).toEqual([]);
    expect(findRooms).toHaveBeenCalledWith({
      where: { roomTypeId: roomType.id },
      order: { name: 'ASC', id: 'ASC' },
      skip: 10,
      take: 10,
    });
  });

  it('propagates room query failures instead of returning incomplete details', async (): Promise<void> => {
    const error: Error = new Error('Room query unavailable');
    findRooms.mockRejectedValue(error);
    await expect(service.getRoomTypeDetail(roomType.id)).rejects.toBe(error);
  });

  it('propagates database failures', async (): Promise<void> => {
    const error: Error = new Error('Database unavailable');
    findOne.mockRejectedValue(error);
    await expect(service.getRoomTypeDetail(roomType.id)).rejects.toBe(error);
  });
});
