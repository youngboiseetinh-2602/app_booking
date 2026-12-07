import { jest } from '@jest/globals';
import { AuthenticationContext } from '@nestjs/authentication';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { Role } from '../common/enums/role.enum';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import type { User } from '../users/entities/user.entity';
import { CreateNotificationDto } from './dto/createNotification.dto';
import type { Notification } from './entities/notification.entity';
import type { NotificationsService } from './notifications.service';

jest.unstable_mockModule('./entities/notification.entity', () => ({
  Notification: class Notification {},
}));
jest.unstable_mockModule('../users/entities/user.entity', () => ({
  User: class User {},
}));

describe('NotificationsService', (): void => {
  let service: NotificationsService;
  let Service: typeof import('./notifications.service').NotificationsService;
  let NotificationEntity: typeof import('./entities/notification.entity').Notification;
  let UserEntity: typeof import('../users/entities/user.entity').User;
  let notification: Notification;
  let save: jest.SpiedFunction<Repository<Notification>['save']>;
  let findOne: jest.SpiedFunction<Repository<Notification>['findOne']>;
  let find: jest.SpiedFunction<Repository<Notification>['find']>;
  let existsBy: jest.SpiedFunction<Repository<User>['existsBy']>;
  const context: AuthenticationContext<AuthenticatedUser> =
    new AuthenticationContext<AuthenticatedUser>();
  const currentUser: AuthenticatedUser = {
    id: '8c1de0c4-d314-419b-9610-df2ba1677ae0',
    username: 'sender',
    role: Role.CUSTOMER,
    hotelId: null,
  };
  const receiverId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
  const dto: CreateNotificationDto = {
    title: 'Thông báo đặt phòng',
    message: 'Đặt phòng của bạn đã được xác nhận',
  };

  beforeAll(async (): Promise<void> => {
    Service = (await import('./notifications.service.js')).NotificationsService;
    NotificationEntity = (await import('./entities/notification.entity.js'))
      .Notification;
    UserEntity = (await import('../users/entities/user.entity.js')).User;
  });

  beforeEach((): void => {
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    const repository: Repository<Notification> =
      manager.getRepository(NotificationEntity);
    const usersRepository: Repository<User> = manager.getRepository(UserEntity);
    notification = new NotificationEntity();
    notification.id = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    notification.senderId = currentUser.id;
    notification.receiverId = receiverId;
    notification.title = dto.title;
    notification.message = dto.message;
    notification.createdAt = new Date('2026-12-07T03:00:00.000Z');
    notification.sender = new UserEntity();
    notification.sender.id = currentUser.id;
    notification.sender.fullName = 'Nguyễn Văn An';
    notification.sender.passwordHash = 'private-sender-password';
    notification.receiver = new UserEntity();
    notification.receiver.id = receiverId;
    notification.receiver.fullName = 'Trần Thị Bình';
    notification.receiver.passwordHash = 'private-receiver-password';
    save = jest.spyOn(repository, 'save').mockResolvedValue(notification);
    findOne = jest.spyOn(repository, 'findOne').mockResolvedValue(notification);
    find = jest.spyOn(repository, 'find').mockResolvedValue([]);
    existsBy = jest.spyOn(usersRepository, 'existsBy').mockResolvedValue(true);
    service = new Service(repository, usersRepository, context);
  });

  it('requires authentication before accessing repositories on every operation', async (): Promise<void> => {
    await expect(service.createNotification(receiverId, dto)).rejects.toThrow();
    await expect(service.createNotification(null, dto)).rejects.toThrow();
    await expect(service.getMyNofication()).rejects.toThrow();
    await expect(service.getSentNotifications()).rejects.toThrow();
    expect(existsBy).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(findOne).not.toHaveBeenCalled();
    expect(find).not.toHaveBeenCalled();
  });

  it('saves the authenticated sender and returns a success string without reloading the notification', async (): Promise<void> => {
    const input: CreateNotificationDto = new CreateNotificationDto();
    input.title = dto.title;
    input.message = dto.message;
    Reflect.set(input, 'senderId', 'spoofed-sender');
    Reflect.set(input, 'receiverId', 'spoofed-receiver');
    Reflect.set(input, 'createdAt', '2000-01-01T00:00:00.000Z');

    const response = await context.run({ user: currentUser }, () =>
      service.createNotification(receiverId, input),
    );
    expect(existsBy).toHaveBeenCalledWith({ id: receiverId });
    expect(save).toHaveBeenCalledWith({
      senderId: currentUser.id,
      receiverId: receiverId,
      title: dto.title,
      message: dto.message,
    });
    expect(response).toBe('tạo thông báo thành công');
    expect(findOne).not.toHaveBeenCalled();
  });

  it('lets admin save one global notification without querying recipients', async (): Promise<void> => {
    const admin: AuthenticatedUser = { ...currentUser, role: Role.ADMIN };
    await expect(
      context.run({ user: admin }, () => service.createNotification(null, dto)),
    ).resolves.toBe('tạo thông báo thành công');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({
      senderId: admin.id,
      receiverId: null,
      title: dto.title,
      message: dto.message,
    });
    expect(existsBy).not.toHaveBeenCalled();
    expect(findOne).not.toHaveBeenCalled();
    expect(find).not.toHaveBeenCalled();
  });

  it.each([Role.CUSTOMER, Role.STAFF, Role.MANAGER])(
    'rejects a global notification from %s before accessing the database',
    async (role: Role): Promise<void> => {
      const user: AuthenticatedUser = { ...currentUser, role: role };
      await expect(
        context.run({ user: user }, () =>
          service.createNotification(null, dto),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(existsBy).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    },
  );

  it('returns global messages with null receiver ID and name in the inbox', async (): Promise<void> => {
    notification.receiverId = null;
    notification.receiver = null;
    find.mockResolvedValue([notification]);
    const response = await context.run({ user: currentUser }, () =>
      service.getMyNofication(),
    );
    expect(response).toEqual([
      {
        id: notification.id,
        senderId: currentUser.id,
        senderName: 'Nguyễn Văn An',
        receiverId: null,
        receiverName: null,
        title: dto.title,
        message: dto.message,
        createdAt: notification.createdAt,
      },
    ]);
  });

  it('rejects a missing receiver without saving', async (): Promise<void> => {
    existsBy.mockResolvedValue(false);
    await expect(
      context.run({ user: currentUser }, () =>
        service.createNotification(receiverId, dto),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(save).not.toHaveBeenCalled();
  });

  it('lets a manager send a personal notification only to staff in their assigned hotel', async (): Promise<void> => {
    const manager: AuthenticatedUser = {
      ...currentUser,
      role: Role.MANAGER,
      hotelId: 'assigned-hotel',
    };
    await expect(
      context.run({ user: manager }, () =>
        service.createNotification(receiverId, dto),
      ),
    ).resolves.toBe('tạo thông báo thành công');
    expect(existsBy).toHaveBeenCalledWith({
      id: receiverId,
      role: Role.STAFF,
      hotelId: manager.hotelId,
    });
    expect(save).toHaveBeenCalledWith({
      senderId: manager.id,
      receiverId: receiverId,
      title: dto.title,
      message: dto.message,
    });
  });

  it('blocks an unassigned manager before looking up a receiver', async (): Promise<void> => {
    const manager: AuthenticatedUser = { ...currentUser, role: Role.MANAGER };
    await expect(
      context.run({ user: manager }, () =>
        service.createNotification(receiverId, dto),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(existsBy).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('does not save when the recipient is outside the manager staff scope', async (): Promise<void> => {
    const manager: AuthenticatedUser = {
      ...currentUser,
      role: Role.MANAGER,
      hotelId: 'assigned-hotel',
    };
    existsBy.mockResolvedValue(false);
    await expect(
      context.run({ user: manager }, () =>
        service.createNotification(receiverId, dto),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(existsBy).toHaveBeenCalledWith({
      id: receiverId,
      role: Role.STAFF,
      hotelId: manager.hotelId,
    });
    expect(save).not.toHaveBeenCalled();
  });

  it('propagates database failures without reporting a successful send', async (): Promise<void> => {
    const error: Error = new Error('Database unavailable');
    save.mockRejectedValue(error);
    await expect(
      context.run({ user: currentUser }, () =>
        service.createNotification(receiverId, dto),
      ),
    ).rejects.toBe(error);
  });

  it('uses the supplied transaction for recipient lookup and notification storage', async (): Promise<void> => {
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    const transactionExists = jest
      .spyOn(manager.getRepository(UserEntity), 'existsBy')
      .mockResolvedValue(true);
    const transactionSave = jest
      .spyOn(manager.getRepository(NotificationEntity), 'save')
      .mockResolvedValue(notification);
    const staff: AuthenticatedUser = { ...currentUser, role: Role.STAFF };
    await expect(
      context.run({ user: staff }, () =>
        service.createNotification(receiverId, dto, manager),
      ),
    ).resolves.toBe('tạo thông báo thành công');
    expect(transactionExists).toHaveBeenCalledWith({ id: receiverId });
    expect(transactionSave).toHaveBeenCalledWith({
      senderId: staff.id,
      receiverId: receiverId,
      title: dto.title,
      message: dto.message,
    });
    expect(existsBy).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('propagates notification insert failures to the supplied transaction', async (): Promise<void> => {
    const manager: EntityManager = new EntityManager(
      new DataSource({ type: 'postgres' }),
    );
    jest
      .spyOn(manager.getRepository(UserEntity), 'existsBy')
      .mockResolvedValue(true);
    const error: Error = new Error('Notification insert failed');
    jest
      .spyOn(manager.getRepository(NotificationEntity), 'save')
      .mockRejectedValue(error);
    await expect(
      context.run({ user: currentUser }, () =>
        service.createNotification(receiverId, dto, manager),
      ),
    ).rejects.toBe(error);
    expect(save).not.toHaveBeenCalled();
  });

  it('queries all personal and global messages without pagination input or limits', async (): Promise<void> => {
    await expect(
      context.run({ user: currentUser }, () => service.getMyNofication()),
    ).resolves.toEqual([]);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: [{ receiverId: currentUser.id }, { receiverId: IsNull() }],
        relations: { sender: true, receiver: true },
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
    );
    expect(find.mock.calls[0][0]).not.toHaveProperty('skip');
    expect(find.mock.calls[0][0]).not.toHaveProperty('take');
  });

  it('returns more than ten personal notifications with sender and receiver names', async (): Promise<void> => {
    notification.receiverId = currentUser.id;
    const notifications: Notification[] = [];
    for (let index: number = 0; index < 12; index++) {
      notifications.push({ ...notification, id: `notification-${index}` });
    }
    find.mockResolvedValue(notifications);
    const response = await context.run({ user: currentUser }, () =>
      service.getMyNofication(),
    );
    expect(response).toHaveLength(12);
    expect(response[11]).toMatchObject({
      id: 'notification-11',
      receiverId: currentUser.id,
      senderName: 'Nguyễn Văn An',
      receiverName: 'Trần Thị Bình',
    });
  });

  it('returns sent messages as an array with a fixed pagination limit', async (): Promise<void> => {
    find.mockResolvedValue([notification]);
    const response = await context.run({ user: currentUser }, () =>
      service.getSentNotifications({ page: '2' }),
    );
    expect(response).toEqual([
      {
        id: notification.id,
        senderId: currentUser.id,
        senderName: 'Nguyễn Văn An',
        receiverId: receiverId,
        receiverName: 'Trần Thị Bình',
        title: dto.title,
        message: dto.message,
        createdAt: notification.createdAt,
      },
    ]);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { senderId: currentUser.id },
        relations: { sender: true, receiver: true },
        order: { createdAt: 'DESC', id: 'DESC' },
        skip: 10,
        take: 10,
      }),
    );
  });

  it.each(['0', '-1', '1.5', 'NaN', 'Infinity', '9007199254740991'])(
    'rejects unsafe page %s before querying',
    async (page: string): Promise<void> => {
      await expect(
        context.run({ user: currentUser }, () =>
          service.getSentNotifications({ page: page }),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(find).not.toHaveBeenCalled();
    },
  );

  describe('request validation', (): void => {
    const pipe: OrderedValidationPipe = new OrderedValidationPipe();

    it('accepts only title and message in the request body', async (): Promise<void> => {
      await expect(
        pipe.transform(dto, { type: 'body', metatype: CreateNotificationDto }),
      ).resolves.toEqual(dto);
    });

    it.each([
      { receiverId: receiverId },
      { receiverId: null },
      { title: '   ' },
      { title: 'a'.repeat(256) },
      { title: null },
      { message: '' },
      { message: 123 },
      { senderId: currentUser.id },
      { id: 'client-supplied-id' },
      { createdAt: '2000-01-01T00:00:00.000Z' },
    ])('rejects invalid input %p', async (fields: object): Promise<void> => {
      await expect(
        pipe.transform(
          { ...dto, ...fields },
          { type: 'body', metatype: CreateNotificationDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
