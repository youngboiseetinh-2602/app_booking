import { jest } from '@jest/globals';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource, EntityManager } from 'typeorm';
import type { Hotel } from '../../hotels/entities/hotel.entity';
import type { RoomType } from '../../room-types/entities/room-type.entity';
import type { Room } from '../../rooms/entities/room.entity';
import type { User } from '../../users/entities/user.entity';

interface Summary {
  hotels: number;
  roomTypes: number;
  rooms: number;
  users: number;
}

const initialize = jest.fn<() => Promise<void>>();
const destroy = jest.fn<() => Promise<void>>();
const transaction =
  jest.fn<
    (callback: (manager: EntityManager) => Promise<Summary>) => Promise<Summary>
  >();
const seedHotels = jest.fn<typeof import('./hotel.seed').seedHotels>();
const seedRoomTypes =
  jest.fn<typeof import('./room-type.seed').seedRoomTypes>();
const seedRooms = jest.fn<typeof import('./room.seed').seedRooms>();
const seedUsers = jest.fn<typeof import('./user.seed').seedUsers>();
let initialized = false;

jest.unstable_mockModule('../data-source', () => ({
  default: {
    initialize,
    destroy,
    transaction,
    get isInitialized(): boolean {
      return initialized;
    },
  },
}));
jest.unstable_mockModule('./hotel.seed', () => ({ seedHotels }));
jest.unstable_mockModule('./room-type.seed', () => ({ seedRoomTypes }));
jest.unstable_mockModule('./room.seed', () => ({ seedRooms }));
jest.unstable_mockModule('./user.seed', () => ({
  seedUsers,
  DEMO_SEED_PASSWORD: 'Demo@123456',
}));
jest.unstable_mockModule('../../hotels/entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));
jest.unstable_mockModule('../../room-types/entities/room-type.entity', () => ({
  RoomType: class RoomType {},
}));
jest.unstable_mockModule('../../rooms/entities/room.entity', () => ({
  Room: class Room {},
}));
jest.unstable_mockModule('../../users/entities/user.entity', () => ({
  User: class User {},
}));

describe('runSeed', (): void => {
  let runSeed: typeof import('./seed').runSeed;
  let HotelEntity: typeof import('../../hotels/entities/hotel.entity').Hotel;
  let RoomTypeEntity: typeof import('../../room-types/entities/room-type.entity').RoomType;
  let RoomEntity: typeof import('../../rooms/entities/room.entity').Room;
  let UserEntity: typeof import('../../users/entities/user.entity').User;
  let manager: EntityManager;
  let hotels: Hotel[];
  let roomTypes: RoomType[];
  let rooms: Room[];
  let users: User[];
  let log: jest.SpiedFunction<typeof console.log>;
  let lockQuery: jest.SpiedFunction<EntityManager['query']>;
  const previousEnvironment: string | undefined = process.env.NODE_ENV;
  const previousPassword: string | undefined = process.env.SEED_USER_PASSWORD;

  beforeAll(async (): Promise<void> => {
    HotelEntity = (await import('../../hotels/entities/hotel.entity.js')).Hotel;
    RoomTypeEntity = (
      await import('../../room-types/entities/room-type.entity.js')
    ).RoomType;
    RoomEntity = (await import('../../rooms/entities/room.entity.js')).Room;
    UserEntity = (await import('../../users/entities/user.entity.js')).User;
    runSeed = (await import('./seed.js')).runSeed;
  });

  beforeEach((): void => {
    process.env.NODE_ENV = 'test';
    delete process.env.SEED_USER_PASSWORD;
    initialized = false;
    manager = new EntityManager(new DataSource({ type: 'postgres' }));
    lockQuery = jest.spyOn(manager, 'query').mockResolvedValue([]);
    log = jest.spyOn(console, 'log').mockImplementation((): void => {});
    hotels = [new HotelEntity()];
    roomTypes = [new RoomTypeEntity()];
    rooms = [new RoomEntity()];
    users = [
      new UserEntity(),
      new UserEntity(),
      new UserEntity(),
      new UserEntity(),
    ];
    initialize.mockReset().mockImplementation((): Promise<void> => {
      initialized = true;
      return Promise.resolve();
    });
    destroy.mockReset().mockImplementation((): Promise<void> => {
      initialized = false;
      return Promise.resolve();
    });
    transaction.mockReset().mockImplementation((callback) => callback(manager));
    seedHotels.mockReset().mockResolvedValue(hotels);
    seedRoomTypes.mockReset().mockResolvedValue(roomTypes);
    seedRooms.mockReset().mockResolvedValue(rooms);
    seedUsers.mockReset().mockResolvedValue(users);
  });

  afterEach((): void => {
    jest.restoreAllMocks();
    if (previousEnvironment === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousEnvironment;
    }
    if (previousPassword === undefined) {
      delete process.env.SEED_USER_PASSWORD;
    } else {
      process.env.SEED_USER_PASSWORD = previousPassword;
    }
  });

  it('seeds all data under one lock and transaction, uses the configured password and logs only counts', async (): Promise<void> => {
    process.env.SEED_USER_PASSWORD = 'Configured-demo-password-123';
    await runSeed();
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(lockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock($1)',
      [726184903],
    );
    expect(seedHotels).toHaveBeenCalledWith(manager.getRepository(HotelEntity));
    expect(seedRoomTypes).toHaveBeenCalledWith(
      manager.getRepository(RoomTypeEntity),
      hotels,
    );
    expect(seedRooms).toHaveBeenCalledWith(
      manager.getRepository(RoomEntity),
      roomTypes,
    );
    expect(seedUsers).toHaveBeenCalledWith(
      manager.getRepository(UserEntity),
      hotels,
      'Configured-demo-password-123',
      expect.any(PasswordHasher),
    );
    expect(log).toHaveBeenCalledWith(
      'Seed completed: 1 hotels, 1 room types, 1 rooms, 4 users (including existing records).',
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain(
      'Configured-demo-password-123',
    );
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('uses the documented demo password when no override is configured', async (): Promise<void> => {
    await runSeed();
    expect(seedUsers).toHaveBeenCalledWith(
      manager.getRepository(UserEntity),
      hotels,
      'Demo@123456',
      expect.any(PasswordHasher),
    );
  });

  it('rejects production before opening the database or seeding privileged demo users', async (): Promise<void> => {
    process.env.NODE_ENV = 'production';
    await expect(runSeed()).rejects.toThrow('môi trường phát triển');
    expect(initialize).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it.each(['', 'short', ' '.repeat(10), 'x'.repeat(129)])(
    'rejects invalid configured passwords before database writes, case %#',
    async (password: string): Promise<void> => {
      process.env.SEED_USER_PASSWORD = password;
      await expect(runSeed()).rejects.toThrow('SEED_USER_PASSWORD');
      expect(initialize).not.toHaveBeenCalled();
      expect(seedUsers).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
    },
  );

  it('propagates account seed failure through the transaction, closes the connection and reports no success', async (): Promise<void> => {
    const error: Error = new Error('Demo account conflict');
    seedUsers.mockRejectedValueOnce(error);
    await expect(runSeed()).rejects.toBe(error);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  });

  it('does not report success or seed data when the database cannot be opened', async (): Promise<void> => {
    const error: Error = new Error('Connection unavailable');
    initialize.mockRejectedValueOnce(error);
    await expect(runSeed()).rejects.toBe(error);
    expect(transaction).not.toHaveBeenCalled();
    expect(destroy).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
});
