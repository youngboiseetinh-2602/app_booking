import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import {
  DataSource,
  EntityManager,
  EntitySchema,
  Repository,
  type UpdateResult,
} from 'typeorm';
import { BookingStatus } from '../common/enums/booking-status.enum';
import type { Booking } from './entities/booking.entity';
import type { BookingExpirationService } from './booking-expiration.service';

jest.unstable_mockModule('./entities/booking.entity', () => ({
  Booking: class Booking {},
}));

class MetadataDataSource extends DataSource {
  async prepareEntities(): Promise<void> {
    await this.buildMetadatas();
  }
}

describe('BookingExpirationService', (): void => {
  let service: BookingExpirationService;
  let dataSource: DataSource;
  let update: jest.SpiedFunction<Repository<Booking>['update']>;
  let log: jest.SpiedFunction<Logger['log']>;
  let error: jest.SpiedFunction<Logger['error']>;
  const emptyResult: UpdateResult = { affected: 0, raw: [], generatedMaps: [] };

  beforeEach(async (): Promise<void> => {
    jest.useFakeTimers();
    const BookingEntity = (await import('./entities/booking.entity.js'))
      .Booking;
    const Service = (await import('./booking-expiration.service.js'))
      .BookingExpirationService;
    const connection: MetadataDataSource = new MetadataDataSource({
      type: 'postgres',
      entities: [
        new EntitySchema<Booking>({
          name: 'Booking',
          target: BookingEntity,
          tableName: 'bookings',
          columns: {
            id: { type: 'uuid', primary: true },
            status: { type: 'enum', enum: BookingStatus },
            endTime: { type: 'timestamptz' },
          },
        }),
      ],
    });
    // Dựng metadata thật để kiểm tra SQL; không mở kết nối database.
    await connection.prepareEntities();
    dataSource = connection;
    const manager: EntityManager = new EntityManager(dataSource);
    const repository: Repository<Booking> =
      manager.getRepository(BookingEntity);
    update = jest.spyOn(repository, 'update').mockResolvedValue(emptyResult);
    log = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((): void => {});
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation((): void => {});
    service = new Service(repository);
  });

  afterEach(async (): Promise<void> => {
    await service.onModuleDestroy();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('uses one conditional PostgreSQL UPDATE after endTime and preserves every other field', async (): Promise<void> => {
    await service.onApplicationBootstrap();
    const [criteria, values] = update.mock.calls[0];
    if (
      typeof criteria !== 'object' ||
      criteria === null ||
      !('status' in criteria) ||
      !('endTime' in criteria)
    ) {
      throw new Error('Expiration must restrict status and endTime');
    }
    const [sql, parameters] = dataSource
      .createQueryBuilder()
      .update('bookings')
      .set(values)
      .where(criteria)
      .getQueryAndParameters();
    expect(sql).toBe(
      'UPDATE "bookings" SET "status" = $1 WHERE ("status" IN ($2, $3) AND "endTime" < CURRENT_TIMESTAMP)',
    );
    expect(parameters).toEqual([
      BookingStatus.EXPIRED,
      BookingStatus.PENDING,
      BookingStatus.ACCEPT,
    ]);
    expect(values).toEqual({ status: BookingStatus.EXPIRED });
    // CANCEL/EXPIRED, mốc bằng endTime và booking tương lai không khớp WHERE.
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('catches up at startup and repeats every minute without any HTTP request', async (): Promise<void> => {
    await service.onApplicationBootstrap();
    expect(update).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(1);
    await jest.advanceTimersByTimeAsync(59999);
    expect(update).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(update).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(60000);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it('retries on the next minute after a database failure, including startup failure', async (): Promise<void> => {
    update.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(service.onApplicationBootstrap()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(60000);
    expect(update).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('does not overlap a slow update with later ticks and resumes after it finishes', async (): Promise<void> => {
    await service.onApplicationBootstrap();
    let finish: (result: UpdateResult) => void = (): void => {};
    const pending: Promise<UpdateResult> = new Promise((resolve): void => {
      finish = resolve;
    });
    update.mockReturnValueOnce(pending);
    await jest.advanceTimersByTimeAsync(180000);
    expect(update).toHaveBeenCalledTimes(2);
    finish(emptyResult);
    await jest.advanceTimersByTimeAsync(60000);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it('stops scheduling on shutdown and waits for the active update to finish', async (): Promise<void> => {
    await service.onApplicationBootstrap();
    let finish: (result: UpdateResult) => void = (): void => {};
    update.mockReturnValueOnce(
      new Promise((resolve): void => {
        finish = resolve;
      }),
    );
    await jest.advanceTimersByTimeAsync(60000);
    const shutdown: Promise<void> = service.onModuleDestroy();
    let stopped: boolean = false;
    void shutdown.then((): void => {
      stopped = true;
    });
    expect(jest.getTimerCount()).toBe(0);
    expect(stopped).toBe(false);
    finish(emptyResult);
    await shutdown;
    expect(stopped).toBe(true);
    await jest.advanceTimersByTimeAsync(120000);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('does not create a timer if shutdown starts during the startup update', async (): Promise<void> => {
    let finish: (result: UpdateResult) => void = (): void => {};
    update.mockReturnValueOnce(
      new Promise((resolve): void => {
        finish = resolve;
      }),
    );
    const startup: Promise<void> = service.onApplicationBootstrap();
    const shutdown: Promise<void> = service.onModuleDestroy();
    finish(emptyResult);
    await Promise.all([startup, shutdown]);
    expect(jest.getTimerCount()).toBe(0);
    await jest.advanceTimersByTimeAsync(60000);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('logs only the count when bookings expire and stays quiet for empty sweeps', async (): Promise<void> => {
    await service.onApplicationBootstrap();
    expect(log).not.toHaveBeenCalled();
    update.mockResolvedValueOnce({ affected: 2, raw: [], generatedMaps: [] });
    await jest.advanceTimersByTimeAsync(60000);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      'Đã chuyển 2 booking quá hạn sang EXPIRED',
    );
  });
});
