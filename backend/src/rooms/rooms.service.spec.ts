import { jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import {
  DataSource,
  EntityManager,
  EntityMetadata,
  In,
  Not,
  Repository,
} from 'typeorm';
import { RoomStatus } from '../common/enums/room-status.enum';
import { RoomResponeDto } from './dto/roomRespone.dto';
import type { Room } from './entities/room.entity';
import type { RoomsService } from './rooms.service';
import type { RoomType } from '../room-types/entities/room-type.entity';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import type { Hotel } from '../hotels/entities/hotel.entity';
import { CreateRoomDto } from './dto/createRoom.dto';
import { UpdateRoomDto } from './dto/updateRoom.dto';

jest.unstable_mockModule('../hotels/entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));

jest.unstable_mockModule('../room-types/entities/room-type.entity', () => ({
  RoomType: class RoomType {},
}));

jest.unstable_mockModule('./entities/room.entity', () => ({
  Room: class Room {},
}));

describe('RoomsService.getAllRoom', (): void => {
  let service: RoomsService;
  let Service: typeof import('./rooms.service').RoomsService;
  let RoomEntity: typeof import('./entities/room.entity').Room;
  let RoomTypeEntity: typeof import('../room-types/entities/room-type.entity').RoomType;
  let HotelEntity: typeof import('../hotels/entities/hotel.entity').Hotel;
  let manager: EntityManager;
  let repository: Repository<Room>;
  const context: AuthenticationContext<AuthenticatedUser> =
    new AuthenticationContext<AuthenticatedUser>();
  const find = jest.fn<Repository<Room>['find']>();

  beforeAll(async (): Promise<void> => {
    Service = (await import('./rooms.service.js')).RoomsService;
    RoomEntity = (await import('./entities/room.entity.js')).Room;
    RoomTypeEntity = (
      await import('../room-types/entities/room-type.entity.js')
    ).RoomType;
    HotelEntity = (await import('../hotels/entities/hotel.entity.js')).Hotel;
  });

  beforeEach((): void => {
    find.mockReset();
    find.mockResolvedValue([]);
    manager = new EntityManager(new DataSource({ type: 'postgres' }));
    repository = manager.getRepository(RoomEntity);
    jest.spyOn(repository, 'find').mockImplementation(find);
    service = new Service(repository, context);
  });

  describe('createRooms', (): void => {
    const currentUser: AuthenticatedUser = {
      id: 'manager-id',
      username: 'manager',
      role: Role.MANAGER,
      hotelId: 'hotel-id',
    };
    const dtos: CreateRoomDto[] = [{ name: '101' }, { name: '102' }];
    let roomType: RoomType;
    let hotel: Hotel;
    let savedRooms: Room[];
    let findRoomType: jest.SpiedFunction<Repository<RoomType>['findOne']>;
    let findHotel: jest.SpiedFunction<Repository<Hotel>['findOne']>;
    let exists: jest.SpiedFunction<Repository<Room>['exists']>;
    let save: jest.SpiedFunction<EntityManager['save']>;
    let transaction: jest.SpiedFunction<EntityManager['transaction']>;

    beforeEach((): void => {
      roomType = new RoomTypeEntity();
      roomType.id = 'room-type-id';
      roomType.hotelId = 'hotel-id';
      hotel = new HotelEntity();
      hotel.id = 'hotel-id';
      findRoomType = jest
        .spyOn(manager.getRepository(RoomTypeEntity), 'findOne')
        .mockResolvedValue(roomType);
      findHotel = jest
        .spyOn(manager.getRepository(HotelEntity), 'findOne')
        .mockResolvedValue(hotel);
      exists = jest.spyOn(repository, 'exists').mockResolvedValue(false);
      savedRooms = [];
      for (const dto of dtos) {
        const room: Room = new RoomEntity();
        room.id = 'room-' + dto.name;
        room.roomTypeId = roomType.id;
        room.name = dto.name;
        room.status = RoomStatus.ACTIVE;
        Reflect.set(room, 'bookings', [{ userId: 'private' }]);
        savedRooms.push(room);
      }
      save = jest.spyOn(manager, 'save').mockResolvedValue(savedRooms);
      const metadata: EntityMetadata = new EntityMetadata({
        dataSource: manager.connection,
        args: { target: RoomEntity, type: 'regular' },
      });
      jest.spyOn(repository, 'metadata', 'get').mockReturnValue(metadata);
      transaction = jest
        .spyOn(manager, 'transaction')
        .mockImplementation(async (isolation, callback): Promise<unknown> => {
          if (typeof isolation === 'function' || callback === undefined) {
            throw new Error('Expected transaction isolation');
          }
          return callback(manager);
        });
    });

    function create(input: CreateRoomDto[] = dtos): Promise<RoomResponeDto[]> {
      return context.run({ user: currentUser }, (): Promise<RoomResponeDto[]> =>
        service.createRooms(roomType.id, input),
      );
    }

    it('saves the entire list as active rooms with trusted room type IDs', async (): Promise<void> => {
      const responses: RoomResponeDto[] = await create();
      expect(transaction).toHaveBeenCalledWith(
        'READ COMMITTED',
        expect.any(Function),
      );
      expect(findRoomType).toHaveBeenCalledWith({
        where: { id: roomType.id },
        lock: { mode: 'pessimistic_read' },
      });
      expect(findHotel).toHaveBeenCalledWith({
        where: { id: hotel.id },
        lock: { mode: 'pessimistic_write' },
      });
      expect(exists).toHaveBeenCalledWith({
        where: {
          name: In(['101', '102']),
          roomType: { hotelId: hotel.id },
        },
      });
      expect(save).toHaveBeenCalledTimes(1);
      expect(save.mock.calls[0][1]).toEqual([
        { roomTypeId: roomType.id, name: '101', status: RoomStatus.ACTIVE },
        { roomTypeId: roomType.id, name: '102', status: RoomStatus.ACTIVE },
      ]);
      expect(responses).toEqual([
        {
          id: 'room-101',
          roomTypeId: roomType.id,
          name: '101',
          status: RoomStatus.ACTIVE,
        },
        {
          id: 'room-102',
          roomTypeId: roomType.id,
          name: '102',
          status: RoomStatus.ACTIVE,
        },
      ]);
      expect(responses[0]).toBeInstanceOf(RoomResponeDto);
    });

    it('accepts a single room and trims its name', async (): Promise<void> => {
      save.mockResolvedValue([savedRooms[0]]);
      const responses: RoomResponeDto[] = await create([{ name: ' 101 ' }]);
      expect(responses).toHaveLength(1);
      expect(save.mock.calls[0][1]).toEqual([
        { roomTypeId: roomType.id, name: '101', status: RoomStatus.ACTIVE },
      ]);
    });

    it('requires authentication before starting the transaction', async (): Promise<void> => {
      await expect(service.createRooms(roomType.id, dtos)).rejects.toThrow();
      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([Role.ADMIN, Role.CUSTOMER, Role.STAFF])(
      'denies room creation by %s',
      async (role: Role): Promise<void> => {
        const user: AuthenticatedUser = { ...currentUser, role };
        await expect(
          context.run({ user }, (): Promise<RoomResponeDto[]> =>
            service.createRooms(roomType.id, dtos),
          ),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(transaction).not.toHaveBeenCalled();
      },
    );

    it('denies managers without a hotel assignment', async (): Promise<void> => {
      const user: AuthenticatedUser = { ...currentUser, hotelId: null };
      await expect(
        context.run({ user }, (): Promise<RoomResponeDto[]> =>
          service.createRooms(roomType.id, dtos),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(transaction).not.toHaveBeenCalled();
    });

    it('rejects an empty list, blank names and duplicate names before saving', async (): Promise<void> => {
      const invalidLists: CreateRoomDto[][] = [
        [],
        [{ name: ' ' }],
        [{ name: '101' }, { name: ' 101 ' }],
      ];
      for (const input of invalidLists) {
        await expect(create(input)).rejects.toBeInstanceOf(BadRequestException);
      }
      expect(transaction).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('returns 404 for a missing room type', async (): Promise<void> => {
      findRoomType.mockResolvedValue(null);
      await expect(create()).rejects.toBeInstanceOf(NotFoundException);
      expect(findHotel).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('denies creating rooms for another hotel', async (): Promise<void> => {
      roomType.hotelId = 'another-hotel';
      await expect(create()).rejects.toBeInstanceOf(ForbiddenException);
      expect(findHotel).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it('returns 404 if the hotel no longer exists', async (): Promise<void> => {
      findHotel.mockResolvedValue(null);
      await expect(create()).rejects.toBeInstanceOf(NotFoundException);
      expect(save).not.toHaveBeenCalled();
    });

    it('rejects a name already used anywhere in the hotel without saving the list', async (): Promise<void> => {
      exists.mockResolvedValue(true);
      await expect(create()).rejects.toBeInstanceOf(ConflictException);
      expect(save).not.toHaveBeenCalled();
    });

    it('propagates persistence failures through the transaction', async (): Promise<void> => {
      const error: Error = new Error('Insert failed');
      save.mockRejectedValue(error);
      await expect(create()).rejects.toBe(error);
      expect(transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('updateRoomStatus', (): void => {
    const currentUser: AuthenticatedUser = {
      id: 'manager-id',
      username: 'manager',
      role: Role.MANAGER,
      hotelId: 'hotel-id',
    };
    let room: Room;
    let roomType: RoomType;
    let findRoom: jest.SpiedFunction<Repository<Room>['findOne']>;
    let update: jest.SpiedFunction<Repository<Room>['update']>;
    let exists: jest.SpiedFunction<Repository<Room>['exists']>;
    let findHotel: jest.SpiedFunction<Repository<Hotel>['findOne']>;
    let transaction: jest.SpiedFunction<EntityManager['transaction']>;

    beforeEach((): void => {
      room = new RoomEntity();
      room.id = 'room-id';
      room.roomTypeId = 'type-id';
      room.name = '101';
      room.status = RoomStatus.ACTIVE;
      roomType = new RoomTypeEntity();
      roomType.hotelId = 'hotel-id';
      findRoom = jest.spyOn(repository, 'findOne').mockResolvedValue(room);
      const hotel: Hotel = new HotelEntity();
      hotel.id = roomType.hotelId;
      findHotel = jest
        .spyOn(manager.getRepository(HotelEntity), 'findOne')
        .mockResolvedValue(hotel);
      exists = jest.spyOn(repository, 'exists').mockResolvedValue(false);
      jest
        .spyOn(manager.getRepository(RoomTypeEntity), 'findOne')
        .mockResolvedValue(roomType);
      update = jest
        .spyOn(repository, 'update')
        .mockResolvedValue({ affected: 1, raw: [], generatedMaps: [] });
      transaction = jest
        .spyOn(manager, 'transaction')
        .mockImplementation(async (isolation, callback): Promise<unknown> => {
          if (typeof isolation === 'function' || callback === undefined) {
            throw new Error('Expected transaction isolation');
          }
          return callback(manager);
        });
    });

    function changeStatus(
      user: AuthenticatedUser = currentUser,
      status: RoomStatus = RoomStatus.INACTIVE,
    ): Promise<string> {
      return context.run({ user: user }, (): Promise<string> =>
        service.updateRoomStatus(room.id, { status: status }),
      );
    }

    it('renames the room with a hotel lock and checks duplicate names outside this room', async (): Promise<void> => {
      const dto: UpdateRoomDto = { name: ' 202 ', status: RoomStatus.INACTIVE };
      Reflect.set(dto, 'roomTypeId', 'another-room-type');
      await context.run({ user: currentUser }, (): Promise<string> =>
        service.updateRoomStatus(room.id, dto),
      );
      expect(findHotel).toHaveBeenCalledWith({
        where: { id: roomType.hotelId },
        lock: { mode: 'pessimistic_write' },
      });
      expect(exists).toHaveBeenCalledWith({
        where: {
          id: Not(room.id),
          name: '202',
          roomType: { hotelId: roomType.hotelId },
        },
      });
      expect(update).toHaveBeenCalledWith(
        { id: room.id },
        { name: '202', status: RoomStatus.INACTIVE },
      );
    });

    it('rejects an existing room name before updating any fields', async (): Promise<void> => {
      exists.mockResolvedValue(true);
      await expect(
        context.run({ user: currentUser }, (): Promise<string> =>
          service.updateRoomStatus(room.id, {
            name: '202',
            status: RoomStatus.INACTIVE,
          }),
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(update).not.toHaveBeenCalled();
    });

    it('allows the same name without checking it as a duplicate', async (): Promise<void> => {
      await context.run({ user: currentUser }, (): Promise<string> =>
        service.updateRoomStatus(room.id, { name: room.name }),
      );
      expect(exists).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalledWith({ id: room.id }, { name: room.name });
    });

    it('rejects empty updates before opening a transaction', async (): Promise<void> => {
      await expect(
        context.run({ user: currentUser }, (): Promise<string> =>
          service.updateRoomStatus(room.id, {}),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([RoomStatus.ACTIVE, RoomStatus.INACTIVE])(
      'allows the assigned manager to set %s while locking the room',
      async (status: RoomStatus): Promise<void> => {
        await expect(changeStatus(currentUser, status)).resolves.toBe(
          'Cập nhật thông tin phòng thành công',
        );
        expect(transaction).toHaveBeenCalledWith(
          'READ COMMITTED',
          expect.any(Function),
        );
        expect(findRoom).toHaveBeenCalledWith({
          where: { id: room.id },
          lock: { mode: 'pessimistic_write' },
        });
        expect(update).toHaveBeenCalledWith(
          { id: room.id },
          { status: status },
        );
      },
    );

    it('allows staff assigned to the room hotel', async (): Promise<void> => {
      const staff: AuthenticatedUser = {
        id: 'staff-id',
        username: 'staff',
        role: Role.STAFF,
        hotelId: currentUser.hotelId,
      };
      await expect(changeStatus(staff)).resolves.toBe(
        'Cập nhật thông tin phòng thành công',
      );
      expect(update).toHaveBeenCalledTimes(1);
    });

    it('requires authentication before accessing the database', async (): Promise<void> => {
      await expect(
        service.updateRoomStatus(room.id, { status: RoomStatus.INACTIVE }),
      ).rejects.toThrow();
      expect(transaction).not.toHaveBeenCalled();
    });

    it.each([Role.ADMIN, Role.CUSTOMER])(
      'denies role %s',
      async (role: Role): Promise<void> => {
        const user: AuthenticatedUser = {
          id: currentUser.id,
          username: currentUser.username,
          role: role,
          hotelId: currentUser.hotelId,
        };
        await expect(changeStatus(user)).rejects.toBeInstanceOf(
          ForbiddenException,
        );
        expect(transaction).not.toHaveBeenCalled();
      },
    );

    it.each([Role.STAFF, Role.MANAGER])(
      'denies %s without a hotel assignment',
      async (role: Role): Promise<void> => {
        const user: AuthenticatedUser = {
          id: currentUser.id,
          username: currentUser.username,
          role: role,
          hotelId: null,
        };
        await expect(changeStatus(user)).rejects.toBeInstanceOf(
          ForbiddenException,
        );
        expect(transaction).not.toHaveBeenCalled();
      },
    );

    it.each([Role.STAFF, Role.MANAGER])(
      'denies %s of another hotel',
      async (role: Role): Promise<void> => {
        roomType.hotelId = 'another-hotel';
        const user: AuthenticatedUser = {
          id: currentUser.id,
          username: currentUser.username,
          role: role,
          hotelId: currentUser.hotelId,
        };
        await expect(changeStatus(user)).rejects.toBeInstanceOf(
          ForbiddenException,
        );
        expect(update).not.toHaveBeenCalled();
      },
    );

    it('returns 404 for a missing room', async (): Promise<void> => {
      findRoom.mockResolvedValue(null);
      await expect(changeStatus()).rejects.toBeInstanceOf(NotFoundException);
      expect(update).not.toHaveBeenCalled();
    });

    it('propagates database failures through the transaction', async (): Promise<void> => {
      const error: Error = new Error('Database unavailable');
      update.mockRejectedValue(error);
      await expect(changeStatus()).rejects.toBe(error);
    });
  });

  it('defaults to 10 records and returns basic DTOs without booking or room type relations', async (): Promise<void> => {
    const room: Room = new RoomEntity();
    room.id = 'room-id';
    room.roomTypeId = 'room-type-id';
    room.name = '101';
    room.status = RoomStatus.ACTIVE;
    Reflect.set(room, 'bookings', [{ userId: 'private' }]);
    Reflect.set(room, 'roomType', { name: 'Deluxe' });
    find.mockResolvedValue([room]);
    const responses: RoomResponeDto[] = await service.getAllRoom();
    expect(responses[0]).toBeInstanceOf(RoomResponeDto);
    expect(responses).toEqual([
      {
        id: room.id,
        roomTypeId: room.roomTypeId,
        name: '101',
        status: RoomStatus.ACTIVE,
      },
    ]);
    expect(find).toHaveBeenCalledWith({
      order: { name: 'ASC', id: 'ASC' },
      skip: 0,
      take: 10,
    });
  });

  it('filters rooms by roomTypeId and returns an empty nested list for an empty page', async (): Promise<void> => {
    await expect(service.getAllRoom(2, 'type-id')).resolves.toEqual([]);
    expect(find).toHaveBeenCalledWith({
      where: { roomTypeId: 'type-id' },
      order: { name: 'ASC', id: 'ASC' },
      skip: 10,
      take: 10,
    });
  });

  it('requests the next 10 records for page 2 and returns 404 for an empty page', async (): Promise<void> => {
    await expect(service.getAllRoom(2)).rejects.toBeInstanceOf(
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
      await expect(service.getAllRoom(page)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(find).not.toHaveBeenCalled();
    },
  );

  it('propagates database failures', async (): Promise<void> => {
    const error: Error = new Error('Database unavailable');
    find.mockRejectedValue(error);
    await expect(service.getAllRoom()).rejects.toBe(error);
  });
});
