import { jest } from '@jest/globals';
import { PasswordHasher } from '@nestjs/authentication';
import { DataSource, EntityManager, type Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import type { Hotel } from '../../hotels/entities/hotel.entity';
import type { User } from '../../users/entities/user.entity';

jest.unstable_mockModule('../../users/entities/user.entity', () => ({
  User: class User {},
}));
jest.unstable_mockModule('../../hotels/entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));

describe('seedUsers', (): void => {
  let seedUsers: typeof import('./user.seed').seedUsers;
  let defaultPassword: string;
  let UserEntity: typeof import('../../users/entities/user.entity').User;
  let HotelEntity: typeof import('../../hotels/entities/hotel.entity').Hotel;
  let repository: Repository<User>;
  let hotel: Hotel;
  let hasher: PasswordHasher;
  let find: jest.SpiedFunction<Repository<User>['findOneBy']>;
  let exists: jest.SpiedFunction<Repository<User>['exists']>;
  let save: jest.SpiedFunction<Repository<User>['save']>;
  let hash: jest.SpiedFunction<PasswordHasher['hash']>;

  beforeAll(async (): Promise<void> => {
    UserEntity = (await import('../../users/entities/user.entity.js')).User;
    HotelEntity = (await import('../../hotels/entities/hotel.entity.js')).Hotel;
    const module = await import('./user.seed.js');
    seedUsers = module.seedUsers;
    defaultPassword = module.DEMO_SEED_PASSWORD;
  });

  beforeEach((): void => {
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    repository = manager.getRepository(UserEntity);
    hotel = new HotelEntity();
    hotel.id = '00000000-0000-4000-8000-000000000001';
    hotel.name = 'The Aurora Hotel';
    hotel.city = 'Hà Nội';
    hasher = new PasswordHasher({ logN: 10 });
    hash = jest.spyOn(hasher, 'hash');
    find = jest.spyOn(repository, 'findOneBy').mockResolvedValue(null);
    exists = jest.spyOn(repository, 'exists').mockResolvedValue(false);
    jest
      .spyOn(repository, 'create')
      .mockImplementation((): User => new UserEntity());
    save = jest.spyOn(repository, 'save').mockResolvedValue(new UserEntity());
  });

  function existingUsers(): User[] {
    const result: User[] = [];
    for (const role of [Role.ADMIN, Role.CUSTOMER, Role.MANAGER, Role.STAFF]) {
      const user: User = new UserEntity();
      user.id = role;
      user.username = role.toLowerCase() + '_demo';
      user.email = 'changed-' + role.toLowerCase() + '@example.com';
      user.fullName = 'Tên đã chỉnh sửa';
      user.status = UserStatus.INACTIVE;
      user.passwordHash = 'existing-private-hash';
      user.role = role;
      user.hotelId = null;
      if (role === Role.STAFF || role === Role.MANAGER) {
        user.hotelId = hotel.id;
      }
      result.push(user);
    }
    return result;
  }

  it.each(['default', 'custom'])(
    'creates all four active roles with correct hotel scope and independently salted %s password hashes',
    async (passwordType: string): Promise<void> => {
      let password: string = defaultPassword;
      if (passwordType === 'custom') {
        password = 'Custom-demo-password-123';
      }
      const result: User[] = await seedUsers(
        repository,
        [hotel],
        password,
        hasher,
      );
      expect(result).toHaveLength(4);
      expect(save).toHaveBeenCalledTimes(4);
      const usernames: string[] = [];
      const hashes: string[] = [];
      for (const call of save.mock.calls) {
        const user = call[0];
        if (!(user instanceof UserEntity)) {
          throw new Error('Expected a User entity');
        }
        usernames.push(user.username);
        hashes.push(user.passwordHash);
        expect(user.status).toBe(UserStatus.ACTIVE);
        expect(user.phone).toBeNull();
        expect(user.passwordHash).not.toBe(password);
        expect(await hasher.verify(password, user.passwordHash)).toBe(true);
        expect(
          await hasher.verify('incorrect-password', user.passwordHash),
        ).toBe(false);
        if (user.role === Role.STAFF || user.role === Role.MANAGER) {
          expect(user.hotelId).toBe(hotel.id);
        } else {
          expect(user.hotelId).toBeNull();
        }
      }
      expect(usernames).toEqual([
        'admin_demo',
        'customer_demo',
        'manager_demo',
        'staff_demo',
      ]);
      expect(new Set(hashes).size).toBe(4);
    },
  );

  it('keeps existing passwords, profile changes and inactive status on rerun without saving or hashing', async (): Promise<void> => {
    const users: User[] = existingUsers();
    for (const user of users) {
      find.mockResolvedValueOnce(user);
    }
    expect(
      await seedUsers(repository, [hotel], 'changed-password', hasher),
    ).toEqual(users);
    for (const user of users) {
      expect(user.passwordHash).toBe('existing-private-hash');
      expect(user.fullName).toBe('Tên đã chỉnh sửa');
      expect(user.email).toContain('changed-');
      expect(user.status).toBe(UserStatus.INACTIVE);
    }
    expect(save).not.toHaveBeenCalled();
    expect(hash).not.toHaveBeenCalled();
    expect(exists).not.toHaveBeenCalled();
  });

  it('adds only missing staff and manager accounts when global accounts already exist', async (): Promise<void> => {
    const users: User[] = existingUsers();
    find.mockResolvedValueOnce(users[0]).mockResolvedValueOnce(users[1]);
    await seedUsers(repository, [hotel], defaultPassword, hasher);
    expect(save).toHaveBeenCalledTimes(2);
    expect(hash).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ role: Role.MANAGER, hotelId: hotel.id }),
    );
    expect(save).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ role: Role.STAFF, hotelId: hotel.id }),
    );
  });

  it('never promotes an existing account that occupies the demo admin username', async (): Promise<void> => {
    const user: User = existingUsers()[0];
    user.role = Role.CUSTOMER;
    find.mockResolvedValueOnce(user);
    await expect(
      seedUsers(repository, [hotel], defaultPassword, hasher),
    ).rejects.toThrow('vai trò hoặc khách sạn khác');
    expect(user.role).toBe(Role.CUSTOMER);
    expect(save).not.toHaveBeenCalled();
    expect(hash).not.toHaveBeenCalled();
  });

  it('does not move an existing demo manager to another hotel', async (): Promise<void> => {
    const users: User[] = existingUsers();
    users[2].hotelId = 'another-hotel';
    for (const user of users) {
      find.mockResolvedValueOnce(user);
    }
    await expect(
      seedUsers(repository, [hotel], defaultPassword, hasher),
    ).rejects.toThrow('manager_demo');
    expect(users[2].hotelId).toBe('another-hotel');
    expect(save).not.toHaveBeenCalled();
  });

  it('rejects an email already owned by a different account before creating the demo account', async (): Promise<void> => {
    exists.mockResolvedValueOnce(true);
    await expect(
      seedUsers(repository, [hotel], defaultPassword, hasher),
    ).rejects.toThrow('Email admin_demo@example.com');
    expect(save).not.toHaveBeenCalled();
    expect(hash).not.toHaveBeenCalled();
  });

  it('requires the exact seeded hotel and city before creating any accounts', async (): Promise<void> => {
    hotel.city = 'Another city';
    await expect(
      seedUsers(repository, [hotel], defaultPassword, hasher),
    ).rejects.toThrow('The Aurora Hotel tại Hà Nội');
    expect(find).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('propagates password hashing failure without storing an unhashed password', async (): Promise<void> => {
    const error: Error = new Error('Hashing unavailable');
    hash.mockRejectedValueOnce(error);
    await expect(
      seedUsers(repository, [hotel], defaultPassword, hasher),
    ).rejects.toBe(error);
    expect(save).not.toHaveBeenCalled();
  });

  it('propagates persistence failure so the enclosing seed transaction can roll back', async (): Promise<void> => {
    const error: Error = new Error('Persistence unavailable');
    save.mockRejectedValueOnce(error);
    await expect(
      seedUsers(repository, [hotel], defaultPassword, hasher),
    ).rejects.toBe(error);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
