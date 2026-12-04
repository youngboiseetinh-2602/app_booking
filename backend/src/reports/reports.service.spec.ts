import { jest } from '@jest/globals';
import { AuthenticationContext } from '@nestjs/authentication';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntitySchema, SelectQueryBuilder } from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import type { Booking } from '../bookings/entities/booking.entity';
import type { Hotel } from '../hotels/entities/hotel.entity';
import type { RoomType } from '../room-types/entities/room-type.entity';
import type { Room } from '../rooms/entities/room.entity';
import { BookingStatus } from '../common/enums/booking-status.enum';
import { Role } from '../common/enums/role.enum';
import { OrderedValidationPipe } from '../common/pipes/ordered-validation.pipe';
import { ReportsPolicy } from '../authorization/policies/reports.policy';
import { BookingReportQueryDto } from './dto/bookingReportQuery.dto';
import type { ReportsService } from './reports.service';

jest.unstable_mockModule('../bookings/entities/booking.entity', () => ({
  Booking: class Booking {},
}));
jest.unstable_mockModule('../hotels/entities/hotel.entity', () => ({
  Hotel: class Hotel {},
}));

class MetadataDataSource extends DataSource {
  async prepare(): Promise<void> {
    await this.buildMetadatas();
  }
}

describe('Booking statistics', () => {
  const hotelId = '00000000-0000-4000-8000-000000000001';
  const otherId = '00000000-0000-4000-8000-000000000002';
  const admin: AuthenticatedUser = {
    id: 'admin',
    username: 'admin',
    role: Role.ADMIN,
    hotelId: null,
  };
  const manager: AuthenticatedUser = {
    ...admin,
    role: Role.MANAGER,
    hotelId: hotelId,
  };
  const context = new AuthenticationContext<AuthenticatedUser>();
  let service: ReportsService;
  let dataSource: MetadataDataSource;
  let bookingEntity: typeof import('../bookings/entities/booking.entity').Booking;
  let hotelEntity: typeof import('../hotels/entities/hotel.entity').Hotel;
  let Service: typeof import('./reports.service').ReportsService;
  let aggregateSql = '';
  let listSql = '';
  let aggregateParameters: object;
  let listParameters: object;
  let offset: number | undefined;
  let foundHotel = true;
  let counts: { status: BookingStatus; count: string }[];
  let bookings: Booking[];

  beforeAll(async () => {
    bookingEntity = (await import('../bookings/entities/booking.entity.js'))
      .Booking;
    hotelEntity = (await import('../hotels/entities/hotel.entity.js')).Hotel;
    Service = (await import('./reports.service.js')).ReportsService;
    dataSource = new MetadataDataSource({
      type: 'postgres',
      entities: [
        new EntitySchema({
          name: 'Hotel',
          target: hotelEntity,
          columns: {
            id: { type: 'uuid', primary: true },
            name: { type: String },
          },
        }),
        new EntitySchema({
          name: 'ReportUser',
          columns: {
            id: { type: 'uuid', primary: true },
            fullName: { type: String },
            passwordHash: { type: String },
          },
        }),
        new EntitySchema<RoomType>({
          name: 'ReportType',
          columns: {
            id: { type: 'uuid', primary: true },
            name: { type: String },
            hotelId: { type: 'uuid' },
          },
          relations: {
            hotel: {
              type: 'many-to-one',
              target: 'Hotel',
              joinColumn: { name: 'hotelId' },
            },
          },
        }),
        new EntitySchema<Room>({
          name: 'ReportRoom',
          columns: {
            id: { type: 'uuid', primary: true },
            name: { type: String },
          },
          relations: {
            roomType: { type: 'many-to-one', target: 'ReportType' },
          },
        }),
        new EntitySchema<Booking>({
          name: 'Booking',
          target: bookingEntity,
          columns: {
            id: { type: 'uuid', primary: true },
            userId: { type: 'uuid' },
            roomId: { type: 'uuid' },
            guestCount: { type: Number },
            startTime: { type: Date },
            endTime: { type: Date },
            totalPrice: { type: Number },
            status: { type: String },
            cancellationFee: { type: Number },
            createdAt: { type: Date },
            cancelledAt: { type: Date, nullable: true },
          },
          relations: {
            user: {
              type: 'many-to-one',
              target: 'ReportUser',
              joinColumn: { name: 'userId' },
            },
            room: {
              type: 'many-to-one',
              target: 'ReportRoom',
              joinColumn: { name: 'roomId' },
            },
          },
        }),
      ],
    });
    await dataSource.prepare();
  });

  beforeEach(() => {
    aggregateSql = '';
    listSql = '';
    foundHotel = true;
    counts = [
      { status: BookingStatus.PENDING, count: '12' },
      { status: BookingStatus.ACCEPT, count: '3' },
      { status: BookingStatus.CANCEL, count: '2' },
      { status: BookingStatus.EXPIRED, count: '1' },
    ];
    bookings = [];
    const hotels = dataSource.getRepository<Hotel>(hotelEntity);
    jest
      .spyOn(hotels, 'existsBy')
      .mockImplementation(() => Promise.resolve(foundHotel));
    service = new Service(
      dataSource.getRepository<Booking>(bookingEntity),
      hotels,
      context,
    );
    jest
      .spyOn(SelectQueryBuilder.prototype, 'getRawMany')
      .mockImplementation(function (this: SelectQueryBuilder<Booking>) {
        aggregateSql = this.getSql();
        aggregateParameters = this.getParameters();
        return Promise.resolve(counts);
      });
    jest
      .spyOn(SelectQueryBuilder.prototype, 'getManyAndCount')
      .mockImplementation(function (this: SelectQueryBuilder<Booking>) {
        listSql = this.getSql();
        listParameters = this.getParameters();
        offset = this.expressionMap.skip;
        return Promise.resolve([bookings, 12]);
      });
  });

  afterEach(() => jest.restoreAllMocks());

  function report(user: AuthenticatedUser, dto: BookingReportQueryDto = {}) {
    return context.run({ user: user }, () => service.getBookingReport(dto));
  }

  it('requires authentication and limits the report policy to ADMIN and assigned MANAGER', async () => {
    await expect(
      service.getBookingReport({ hotelId: hotelId }),
    ).rejects.toThrow();
    const policy = new ReportsPolicy();
    expect(policy.getBookingReport(null)).toBe(false);
    expect(policy.getBookingReport(admin)).toBe(true);
    expect(policy.getBookingReport(manager)).toBe(true);
    expect(policy.getBookingReport({ ...manager, hotelId: null })).toBe(false);
    for (const role of [Role.CUSTOMER, Role.STAFF]) {
      expect(policy.getBookingReport({ ...manager, role: role })).toBe(false);
      await expect(
        report({ ...manager, role: role }, { hotelId: hotelId }),
      ).rejects.toThrow(ForbiddenException);
    }
  });

  it('prevents managers from changing the hotel scope', async () => {
    await expect(report(manager, { hotelId: otherId })).rejects.toThrow(
      ForbiddenException,
    );
    expect(aggregateSql).toBe('');
    await report(manager);
    expect(aggregateParameters).toEqual({ hotelId: hotelId });
    expect(listParameters).toEqual({ hotelId: hotelId });
  });

  it('requires an existing selected hotel for ADMIN', async () => {
    await expect(report(admin)).rejects.toThrow(BadRequestException);
    foundHotel = false;
    await expect(report(admin, { hotelId: otherId })).rejects.toThrow(
      NotFoundException,
    );
    foundHotel = true;
    await report(admin, { hotelId: otherId });
    expect(listParameters).toEqual({ hotelId: otherId });
  });

  it('aggregates all statuses while paginating only the filtered list', async () => {
    const start = '2026-12-01T00:00:00Z';
    const end = '2026-12-03T00:00:00Z';
    const result = await report(manager, {
      start: start,
      end: end,
      status: BookingStatus.PENDING,
      page: '2',
    });
    expect(result.summary).toEqual({
      total: 18,
      pending: 12,
      accepted: 3,
      cancelled: 2,
      expired: 1,
    });
    expect(result.total).toBe(12);
    expect(offset).toBe(10);
    expect(aggregateSql).toContain('COUNT(*)');
    expect(aggregateSql).toContain('GROUP BY');
    expect(aggregateParameters).toEqual({
      hotelId: hotelId,
      start: new Date(start),
      end: new Date(end),
    });
    expect(listParameters).toEqual({
      hotelId: hotelId,
      start: new Date(start),
      end: new Date(end),
      status: BookingStatus.PENDING,
    });
    expect(listSql).toContain('"booking"."createdAt" >=');
    expect(listSql).toContain('"booking"."createdAt" <');
    expect(listSql).not.toContain('passwordHash');
  });

  it('returns zeros when the selected period has no bookings', async () => {
    counts = [];
    const result = await report(manager);
    expect(result.summary).toEqual({
      total: 0,
      pending: 0,
      accepted: 0,
      cancelled: 0,
      expired: 0,
    });
    expect(result.bookings).toEqual([]);
  });

  it.each([
    { start: '2026-12-01T00:00:00Z' },
    { start: 'bad', end: 'bad' },
    { start: '2026-12-03T00:00:00Z', end: '2026-12-01T00:00:00Z' },
  ])('rejects an invalid time interval %j', async (dto) => {
    await expect(report(manager, dto)).rejects.toThrow(BadRequestException);
    expect(aggregateSql).toBe('');
  });

  it.each([
    { hotelId: 'bad' },
    { status: 'INVALID' },
    { start: '2026-12-01T00:00:00' },
    { page: '0' },
    { userId: 'injected' },
  ])('validates report query %j', async (dto) => {
    const pipe = new OrderedValidationPipe();
    await expect(
      pipe.transform(dto, { type: 'query', metatype: BookingReportQueryDto }),
    ).rejects.toThrow(BadRequestException);
  });
});
