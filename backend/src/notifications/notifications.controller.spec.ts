import { jest } from '@jest/globals';
import { ForbiddenException, type INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { Server } from 'node:http';
import request from 'supertest';
import type { NotificationsService } from './notifications.service';

jest.unstable_mockModule('./notifications.service', () => ({
  NotificationsService: class NotificationsService {},
}));

function isHttpServer(value: unknown): value is Server {
  return value instanceof Server;
}

describe('Notification endpoints', (): void => {
  let app: INestApplication;
  let server: Server;
  const receiverId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
  const createNotification =
    jest.fn<NotificationsService['createNotification']>();
  const getMyNofication = jest.fn<NotificationsService['getMyNofication']>();
  const body = { title: 'Thông báo', message: 'Nội dung thông báo' };

  beforeAll(async (): Promise<void> => {
    const { NotificationsController } =
      await import('./notifications.controller.js');
    const { NotificationsService } = await import('./notifications.service.js');
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        {
          provide: NotificationsService,
          useValue: { createNotification, getMyNofication },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const httpServer: unknown = app.getHttpServer();
    if (!isHttpServer(httpServer)) {
      throw new Error('Expected an HTTP server for controller tests');
    }
    server = httpServer;
  });

  beforeEach((): void => {
    createNotification.mockReset();
    createNotification.mockResolvedValue('tạo thông báo thành công');
    getMyNofication.mockReset();
    getMyNofication.mockResolvedValue([]);
  });

  afterAll(async (): Promise<void> => {
    await app.close();
  });

  it('gets my notifications without passing input to the service', async (): Promise<void> => {
    await request(server).get('/notifications/me').expect(200).expect([]);
    expect(getMyNofication).toHaveBeenCalledWith();
    expect(getMyNofication).toHaveBeenCalledTimes(1);
  });

  it('accepts the receiver in the URL with only title and message in the body', async (): Promise<void> => {
    await request(server)
      .post(`/notifications/${receiverId}`)
      .send(body)
      .expect(201)
      .expect('tạo thông báo thành công');
    expect(createNotification).toHaveBeenCalledWith(receiverId, body);
  });

  it('passes null as the receiver when creating a global notification', async (): Promise<void> => {
    await request(server)
      .post('/notifications')
      .send(body)
      .expect(201)
      .expect('tạo thông báo thành công');
    expect(createNotification).toHaveBeenCalledWith(null, body);
  });

  it('returns HTTP 403 when the service denies a global notification', async (): Promise<void> => {
    createNotification.mockRejectedValue(
      new ForbiddenException('Chỉ admin mới được gửi thông báo toàn cục'),
    );
    await request(server).post('/notifications').send(body).expect(403);
  });

  it('validates the global notification body before calling the service', async (): Promise<void> => {
    await request(server)
      .post('/notifications')
      .send({ title: '  ', message: body.message })
      .expect(400);
    expect(createNotification).not.toHaveBeenCalled();
  });

  it('rejects an invalid receiver UUID before calling the service', async (): Promise<void> => {
    await request(server)
      .post('/notifications/not-a-uuid')
      .send(body)
      .expect(400);
    expect(createNotification).not.toHaveBeenCalled();
  });

  it.each([
    { receiverId: receiverId },
    { receiverId: null },
    { senderId: receiverId },
    { createdAt: '2000-01-01T00:00:00.000Z' },
  ])('rejects extra body fields %p', async (fields: object): Promise<void> => {
    await request(server)
      .post(`/notifications/${receiverId}`)
      .send({ ...body, ...fields })
      .expect(400);
    expect(createNotification).not.toHaveBeenCalled();
  });
});
