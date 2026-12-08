import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import type { Server } from 'node:http';
import { after, before, beforeEach, describe, it, mock } from 'node:test';
import {
  Controller,
  Get,
  UseGuards,
  type INestApplication,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import {
  JwtSigner,
  JwtVerifier,
  PasswordHasher,
  Public,
  Authenticate,
  type JwtClaims,
  type JwtSignerOptions,
} from '@nestjs/authentication';
import { Test, type TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import {
  DataSource,
  EntityManager,
  FindOperator,
  QueryFailedError,
  type Repository,
  type FindManyOptions,
  type UpdateResult,
} from 'typeorm';
import { AuthorizationGuard, Can, Policy } from '@nestjs/authorization';
import { AuthModule } from '../src/auth/auth.module';
import { AuthorizationModule } from '../src/authorization/authorization.module';
import type { AuthenticatedUser } from '../src/auth/interfaces/authenticated-user.interface';
import { Role } from '../src/common/enums/role.enum';
import { UserStatus } from '../src/common/enums/user-status.enum';
import { User } from '../src/users/entities/user.entity';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { BookingsModule } from '../src/bookings/bookings.module';
import { Booking } from '../src/bookings/entities/booking.entity';
import { BookingStatus } from '../src/common/enums/booking-status.enum';
import { Notification } from '../src/notifications/entities/notification.entity';
import { ReviewsModule } from '../src/reviews/reviews.module';
import { Review } from '../src/reviews/entities/review.entity';
import { Hotel } from '../src/hotels/entities/hotel.entity';
import { HotelsModule } from '../src/hotels/hotels.module';
import { RoomTypesModule } from '../src/room-types/room-types.module';
import { RoomsModule } from '../src/rooms/rooms.module';
import { ReportsModule } from '../src/reports/reports.module';
import { Room } from '../src/rooms/entities/room.entity';
import { RoomType } from '../src/room-types/entities/room-type.entity';
import { RoomStatus } from '../src/common/enums/room-status.enum';
import { HotelStatus } from '../src/common/enums/hotel-status.enum';
import { UpdateHotelDto } from '../src/hotels/dto/updateHotel.dto';
import { UpdateRoomDto } from '../src/rooms/dto/updateRoom.dto';
import { UpdateRoomTypeDto } from '../src/room-types/dto/updateRoomType.dto';

interface HotelSearchCondition {
  name?: FindOperator<string>;
  city?: FindOperator<string>;
  address?: FindOperator<string>;
}

@Policy()
class AuthorizationTestPolicy {
  admin(user: AuthenticatedUser | null): boolean {
    return user?.role === Role.ADMIN;
  }

  staff(user: AuthenticatedUser | null): boolean {
    return user?.role === Role.STAFF || user?.role === Role.ADMIN;
  }
}

@Public()
@UseGuards(AuthorizationGuard)
@Controller('_auth-test')
class AuthorizationTestController {
  @Get('business')
  business(): string {
    return 'public business endpoint';
  }

  @Authenticate()
  @Can(AuthorizationTestPolicy, 'admin')
  @Get('admin')
  admin(): string {
    return 'admin only';
  }

  @Authenticate()
  @Can(AuthorizationTestPolicy, 'staff')
  @Get('staff')
  staff(): string {
    return 'staff or admin';
  }

  @Public()
  @Get('public')
  publicEndpoint(): string {
    return 'explicitly public';
  }
}

void describe('Library authentication with optional role authorization (no database)', (): void => {
  let app: INestApplication;
  let server: Server;
  let fixture: User;
  let currentUser: User | null;
  let lookups: number;
  let bookings: Booking[] = [];
  let reviews: Review[];
  let hotels: Hotel[];
  let roomTypes: RoomType[];
  let roomRecords: Room[];
  let savedUsers: User[];
  let listedUsers: User[];
  let userListReads: number;
  let userStatusWrites: number;
  const bookingManager: EntityManager = new EntityManager(
    new DataSource({ type: 'postgres' }),
  );
  let bookingWrites: Booking[];
  let notificationWrites: Notification[];
  const testSecret: string =
    'test-only-secret-never-use-in-production-123456789';
  const password: string = 'Test-password-123!';
  const userId: string = '8c1de0c4-d314-419b-9610-df2ba1677ae0';
  const notificationInput = {
    title: 'Tiêu đề staff tự nhập',
    message: 'Nội dung staff tự nhập cho khách hàng',
  };

  function sign(
    claims: JwtClaims,
    options: Partial<JwtSignerOptions> = {},
  ): string {
    return new JwtSigner({
      key: testSecret,
      issuer: 'hotel-booking-api',
      audience: 'hotel-booking-client',
      ttl: '30m',
      ...options,
    }).sign(claims);
  }

  function createBooking(
    id: string,
    ownerId: string,
    createdAt: string,
  ): Booking {
    const booking: Booking = new Booking();
    booking.id = id;
    booking.userId = ownerId;
    booking.roomId = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    booking.guestCount = 2;
    booking.startTime = new Date('2099-12-01T03:00:00.000Z');
    booking.endTime = new Date('2099-12-01T05:00:00.000Z');
    booking.totalPrice = 200000;
    booking.status = BookingStatus.PENDING;
    booking.cancellationFee = 0;
    booking.createdAt = new Date(createdAt);
    booking.cancelledAt = null;
    Reflect.set(booking, 'user', {
      id: ownerId,
      fullName: 'Test Customer',
      passwordHash: 'private-password-hash',
    });
    Reflect.set(booking, 'room', {
      id: booking.roomId,
      name: '101',
      roomType: {
        id: '19b2d2b7-fb63-4b05-a290-25af17a76529',
        hotelId: '19b2d2b7-fb63-4b05-a290-25af17a76529',
        name: 'Aurora Deluxe',
        hotel: {
          id: '19b2d2b7-fb63-4b05-a290-25af17a76529',
          name: 'Aurora Hotel',
        },
      },
    });
    return booking;
  }

  function createReview(id: string, ownerId: string, comment: string): Review {
    const review: Review = new Review();
    review.id = id;
    review.userId = ownerId;
    review.hotelId = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    review.comment = comment;
    review.starRate = 5;
    Reflect.set(review, 'hotel', { name: 'The Aurora Hotel' });
    Reflect.set(review, 'user', {
      fullName: 'Test Customer',
      passwordHash: 'private-hash',
    });
    return review;
  }

  before(async (): Promise<void> => {
    fixture = Object.assign(new User(), {
      id: userId,
      username: 'testcustomer',
      passwordHash: await new PasswordHasher().hash(password),
      fullName: 'Test Customer',
      email: 'customer@example.com',
      phone: null,
      role: Role.CUSTOMER,
      status: UserStatus.ACTIVE,
      hotelId: null,
    });
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        AuthModule,
        AuthorizationModule,
        BookingsModule,
        ReviewsModule,
        HotelsModule,
        RoomTypesModule,
        RoomsModule,
        ReportsModule,
      ],
      providers: [
        AuthorizationTestPolicy,
        { provide: APP_FILTER, useClass: GlobalExceptionFilter },
      ],
      controllers: [AuthorizationTestController],
    })
      .overrideProvider(ConfigService)
      .useValue({
        getOrThrow: (key: string): string => {
          assert.equal(key, 'JWT_SECRET');
          return testSecret;
        },
      })
      .overrideProvider(getRepositoryToken(Review))
      .useValue({
        findOneBy: (where: { id: string }): Promise<Review | null> => {
          for (const review of reviews) {
            if (review.id === where.id) {
              return Promise.resolve(review);
            }
          }
          return Promise.resolve(null);
        },
        update: (
          where: { id: string; userId: string },
          changes: { comment: string; starRate: number },
        ): Promise<UpdateResult> => {
          for (const review of reviews) {
            if (review.id === where.id && review.userId === where.userId) {
              review.comment = changes.comment;
              review.starRate = changes.starRate;
              return Promise.resolve({
                affected: 1,
                raw: [],
                generatedMaps: [],
              });
            }
          }
          return Promise.resolve({ affected: 0, raw: [], generatedMaps: [] });
        },
        save: (review: Review): Promise<Review> => {
          review.id = 'ec0da97c-81b9-489b-a021-a836e2d450f3';
          reviews.push(review);
          return Promise.resolve(review);
        },
        find: (options: {
          where: { userId?: string; hotelId?: string };
          skip?: number;
          take?: number;
        }): Promise<Review[]> => {
          const result: Review[] = [];
          for (const review of reviews) {
            if (
              review.userId === options.where.userId ||
              review.hotelId === options.where.hotelId
            ) {
              result.push(review);
            }
          }
          if (options.skip !== undefined && options.take !== undefined) {
            result.sort((first: Review, second: Review): number =>
              second.id.localeCompare(first.id),
            );
            return Promise.resolve(
              result.slice(options.skip, options.skip + options.take),
            );
          }
          return Promise.resolve(result);
        },
      })
      .overrideProvider(getRepositoryToken(Booking))
      .useValue({
        update: (
          where: {
            status: FindOperator<BookingStatus>;
            endTime: FindOperator<Date>;
          },
          data: { status: BookingStatus },
        ): Promise<UpdateResult> => {
          assert.deepEqual(where.status.value, [
            BookingStatus.PENDING,
            BookingStatus.ACCEPT,
          ]);
          assert.equal(where.endTime.type, 'raw');
          assert.equal(data.status, BookingStatus.EXPIRED);
          const now: number = Date.now();
          let affected: number = 0;
          for (const booking of bookings) {
            if (
              (booking.status === BookingStatus.PENDING ||
                booking.status === BookingStatus.ACCEPT) &&
              booking.endTime.getTime() < now
            ) {
              booking.status = data.status;
              affected++;
            }
          }
          return Promise.resolve({ affected, raw: [], generatedMaps: [] });
        },
        manager: {
          transaction: async (
            isolation: string,
            callback: (manager: EntityManager) => Promise<unknown>,
          ): Promise<unknown> => {
            assert.equal(isolation, 'READ COMMITTED');
            return callback(bookingManager);
          },
        },
        exists: (options?: FindManyOptions<Booking>): Promise<boolean> =>
          bookingManager.getRepository(Booking).exists(options),
        findAndCount: (options: {
          where: {
            room: { roomType: { hotelId: string } };
            createdAt?: FindOperator<Date>;
            status?: BookingStatus;
          };
          skip: number;
          take: number;
        }): Promise<[Booking[], number]> => {
          let start: Date | undefined;
          let end: Date | undefined;
          if (options.where.createdAt !== undefined) {
            assert.equal(options.where.createdAt.type, 'and');
            const bounds: unknown = options.where.createdAt.value;
            assert.ok(Array.isArray(bounds));
            const lowerBound: unknown = bounds[0];
            const upperBound: unknown = bounds[1];
            assert.ok(lowerBound instanceof FindOperator);
            assert.ok(upperBound instanceof FindOperator);
            assert.equal(lowerBound.type, 'moreThanOrEqual');
            assert.equal(upperBound.type, 'lessThan');
            const lowerValue: unknown = lowerBound.value;
            const upperValue: unknown = upperBound.value;
            assert.ok(lowerValue instanceof Date);
            assert.ok(upperValue instanceof Date);
            start = lowerValue;
            end = upperValue;
          }
          const matches: Booking[] = [];
          for (const booking of bookings) {
            if (
              booking.room.roomType.hotelId !==
              options.where.room.roomType.hotelId
            ) {
              continue;
            }
            if (
              options.where.status !== undefined &&
              booking.status !== options.where.status
            ) {
              continue;
            }
            if (
              start !== undefined &&
              booking.createdAt.getTime() < start.getTime()
            ) {
              continue;
            }
            if (
              end !== undefined &&
              booking.createdAt.getTime() >= end.getTime()
            ) {
              continue;
            }
            matches.push(booking);
          }
          matches.sort((first: Booking, second: Booking): number => {
            const timeOrder: number =
              second.createdAt.getTime() - first.createdAt.getTime();
            if (timeOrder !== 0) {
              return timeOrder;
            }
            return second.id.localeCompare(first.id);
          });
          const total: number = matches.length;
          const page: Booking[] = matches.slice(
            options.skip,
            options.skip + options.take,
          );
          const result: [Booking[], number] = [page, total];
          return Promise.resolve(result);
        },
        find: (options: {
          where: { userId?: string; room?: { roomType: { hotelId: string } } };
          skip?: number;
          take?: number;
        }): Promise<Booking[]> => {
          const result: Booking[] = [];
          for (const booking of bookings) {
            if (
              options.where.userId !== undefined &&
              booking.userId === options.where.userId
            ) {
              result.push(booking);
            } else if (
              options.where.room !== undefined &&
              booking.room.roomType.hotelId ===
                options.where.room.roomType.hotelId
            ) {
              result.push(booking);
            }
          }
          if (options.skip !== undefined && options.take !== undefined) {
            result.sort((first: Booking, second: Booking): number => {
              const timeOrder: number =
                second.createdAt.getTime() - first.createdAt.getTime();
              if (timeOrder !== 0) {
                return timeOrder;
              }
              return second.id.localeCompare(first.id);
            });
            return Promise.resolve(
              result.slice(options.skip, options.skip + options.take),
            );
          }
          return Promise.resolve(result);
        },
      })
      .overrideProvider(getRepositoryToken(Notification))
      .useValue(bookingManager.getRepository(Notification))
      .overrideProvider(getRepositoryToken(Room))
      .useValue({
        manager: {
          transaction: async (
            isolation: string,
            callback: (manager: EntityManager) => Promise<unknown>,
          ): Promise<unknown> => {
            assert.equal(isolation, 'READ COMMITTED');
            return callback(bookingManager);
          },
        },
        find: (options: {
          skip?: number;
          take?: number;
          where?: {
            roomTypeId: string;
            status?: RoomStatus;
            id?: FindOperator<string>;
          };
        }): Promise<Room[]> => {
          let overlapStart: Date | null = null;
          let overlapEnd: Date | null = null;
          if (options.where !== undefined && options.where.id !== undefined) {
            const filter: FindOperator<string> = options.where.id;
            assert.equal(filter.type, 'raw');
            const parameters: unknown = filter.objectLiteralParameters;
            assert.ok(typeof parameters === 'object' && parameters !== null);
            assert.ok(
              'overlapStart' in parameters &&
                parameters.overlapStart instanceof Date,
            );
            assert.ok(
              'overlapEnd' in parameters &&
                parameters.overlapEnd instanceof Date,
            );
            assert.ok('overlapStatuses' in parameters);
            assert.deepEqual(parameters.overlapStatuses, [
              BookingStatus.PENDING,
              BookingStatus.ACCEPT,
            ]);
            overlapStart = parameters.overlapStart;
            overlapEnd = parameters.overlapEnd;
          }
          const sortedRooms: Room[] = [];
          for (const room of roomRecords) {
            if (
              options.where === undefined ||
              (room.roomTypeId === options.where.roomTypeId &&
                (options.where.status === undefined ||
                  room.status === options.where.status))
            ) {
              let occupied: boolean = false;
              if (overlapStart !== null && overlapEnd !== null) {
                for (const booking of bookings) {
                  if (
                    booking.roomId === room.id &&
                    (booking.status === BookingStatus.PENDING ||
                      booking.status === BookingStatus.ACCEPT) &&
                    booking.startTime.getTime() < overlapEnd.getTime() &&
                    booking.endTime.getTime() > overlapStart.getTime()
                  ) {
                    occupied = true;
                    break;
                  }
                }
              }
              if (occupied) {
                continue;
              }
              sortedRooms.push(room);
            }
          }
          sortedRooms.sort((first: Room, second: Room): number => {
            const nameOrder: number = first.name.localeCompare(second.name);
            if (nameOrder !== 0) {
              return nameOrder;
            }
            return first.id.localeCompare(second.id);
          });
          if (options.skip !== undefined && options.take !== undefined) {
            return Promise.resolve(
              sortedRooms.slice(options.skip, options.skip + options.take),
            );
          }
          return Promise.resolve(sortedRooms);
        },
      })
      .overrideProvider(getRepositoryToken(RoomType))
      .useValue({
        update: (
          where: { id: string; hotelId: string },
          changes: UpdateRoomTypeDto,
        ): Promise<UpdateResult> => {
          for (const roomType of roomTypes) {
            if (
              roomType.id === where.id &&
              roomType.hotelId === where.hotelId
            ) {
              if (changes.name !== undefined) {
                roomType.name = changes.name;
              }
              if (changes.description !== undefined) {
                roomType.description = changes.description;
              }
              if (changes.capacity !== undefined) {
                roomType.capacity = changes.capacity;
              }
              if (changes.pricePerHour !== undefined) {
                roomType.pricePerHour = changes.pricePerHour;
              }
              if (changes.isActive !== undefined) {
                roomType.isActive = changes.isActive;
              }
              return Promise.resolve({
                affected: 1,
                raw: [],
                generatedMaps: [],
              });
            }
          }
          return Promise.resolve({ affected: 0, raw: [], generatedMaps: [] });
        },
        save: (roomType: RoomType): Promise<RoomType> => {
          roomType.id = '507af7ad-591e-4e31-9cc4-35a78796eb43';
          roomTypes.push(roomType);
          return Promise.resolve(roomType);
        },
        findOne: (options: {
          where: { id: string };
        }): Promise<RoomType | null> => {
          for (const roomType of roomTypes) {
            if (roomType.id === options.where.id) {
              return Promise.resolve(roomType);
            }
          }
          return Promise.resolve(null);
        },
        find: (options: {
          where?: { hotelId: string };
          skip?: number;
          take?: number;
        }): Promise<RoomType[]> => {
          const result: RoomType[] = [];
          for (const roomType of roomTypes) {
            if (
              options.where === undefined ||
              roomType.hotelId === options.where.hotelId
            ) {
              result.push(roomType);
            }
          }
          result.sort((first: RoomType, second: RoomType): number => {
            const nameOrder: number = first.name.localeCompare(second.name);
            if (nameOrder !== 0) {
              return nameOrder;
            }
            return first.id.localeCompare(second.id);
          });
          if (options.skip !== undefined && options.take !== undefined) {
            return Promise.resolve(
              result.slice(options.skip, options.skip + options.take),
            );
          }
          return Promise.resolve(result);
        },
      })
      .overrideProvider(getRepositoryToken(Hotel))
      .useValue({
        save: (hotel: Hotel): Promise<Hotel> => {
          hotel.id = 'fcdefdd2-ae2b-4acf-b392-3789959b72ef';
          hotels.push(hotel);
          return Promise.resolve(hotel);
        },
        findOne: (options: {
          where: { id: string };
        }): Promise<Hotel | null> => {
          for (const hotel of hotels) {
            if (hotel.id === options.where.id) {
              return Promise.resolve(hotel);
            }
          }
          return Promise.resolve(null);
        },
        update: (
          where: { id: string },
          changes: UpdateHotelDto,
        ): Promise<UpdateResult> => {
          for (const hotel of hotels) {
            if (hotel.id === where.id) {
              if (changes.name !== undefined) {
                hotel.name = changes.name;
              }
              if (changes.description !== undefined) {
                hotel.description = changes.description;
              }
              if (changes.address !== undefined) {
                hotel.address = changes.address;
              }
              if (changes.city !== undefined) {
                hotel.city = changes.city;
              }
              if (changes.phone !== undefined) {
                hotel.phone = changes.phone;
              }
              if (changes.status !== undefined) {
                hotel.status = changes.status;
              }
              if (changes.freeCancellationHours !== undefined) {
                hotel.freeCancellationHours = changes.freeCancellationHours;
              }
              if (changes.cancellationFeePercent !== undefined) {
                hotel.cancellationFeePercent = changes.cancellationFeePercent;
              }
              return Promise.resolve({
                affected: 1,
                raw: [],
                generatedMaps: [],
              });
            }
          }
          return Promise.resolve({ affected: 0, raw: [], generatedMaps: [] });
        },
        find: (options: {
          skip: number;
          take: number;
          where?: HotelSearchCondition | HotelSearchCondition[];
        }): Promise<Hotel[]> => {
          const sortedHotels: Hotel[] = [];
          let conditions: HotelSearchCondition[] = [];
          if (options.where !== undefined) {
            if (Array.isArray(options.where)) {
              conditions = options.where;
            } else {
              conditions.push(options.where);
            }
          }
          for (const hotel of hotels) {
            if (conditions.length === 0) {
              sortedHotels.push(hotel);
              continue;
            }
            for (const condition of conditions) {
              let matches: boolean = false;
              if (condition.name !== undefined) {
                const keyword: string = condition.name.value
                  .slice(1, -1)
                  .toLowerCase();
                if (hotel.name.toLowerCase().includes(keyword)) {
                  matches = true;
                }
              }
              if (condition.city !== undefined) {
                const keyword: string = condition.city.value
                  .slice(1, -1)
                  .toLowerCase();
                if (hotel.city.toLowerCase().includes(keyword)) {
                  matches = true;
                }
              }
              if (condition.address !== undefined) {
                const keyword: string = condition.address.value
                  .slice(1, -1)
                  .toLowerCase();
                if (hotel.address.toLowerCase().includes(keyword)) {
                  matches = true;
                }
              }
              if (matches) {
                sortedHotels.push(hotel);
                break;
              }
            }
          }
          sortedHotels.sort((first: Hotel, second: Hotel): number => {
            const nameOrder: number = first.name.localeCompare(second.name);
            if (nameOrder !== 0) {
              return nameOrder;
            }
            return first.id.localeCompare(second.id);
          });
          return Promise.resolve(
            sortedHotels.slice(options.skip, options.skip + options.take),
          );
        },
        existsBy: (where: { id: string }): Promise<boolean> =>
          Promise.resolve(where.id === '19b2d2b7-fb63-4b05-a290-25af17a76529'),
      })
      .overrideProvider(getRepositoryToken(User))
      .useValue({
        existsBy: (where: {
          id: string;
          role?: Role;
          hotelId?: string;
        }): Promise<boolean> => {
          for (const user of listedUsers) {
            if (
              user.id === where.id &&
              (where.role === undefined || user.role === where.role) &&
              (where.hotelId === undefined || user.hotelId === where.hotelId)
            ) {
              return Promise.resolve(true);
            }
          }
          return Promise.resolve(false);
        },
        findAndCount: (
          options: FindManyOptions<User>,
        ): Promise<[User[], number]> => {
          userListReads += 1;
          const where = options.where;
          assert.ok(where !== undefined && !Array.isArray(where));
          const matches: User[] = [];
          for (const user of listedUsers) {
            if (where.role !== undefined && user.role !== where.role) {
              continue;
            }
            if (where.status !== undefined && user.status !== where.status) {
              continue;
            }
            if (where.hotelId !== undefined && user.hotelId !== where.hotelId) {
              continue;
            }
            matches.push(user);
          }
          matches.sort((first: User, second: User): number => {
            const order: number = first.username.localeCompare(second.username);
            if (order !== 0) {
              return order;
            }
            return first.id.localeCompare(second.id);
          });
          const offset: number = options.skip ?? 0;
          const size: number = options.take ?? 10;
          return Promise.resolve([
            matches.slice(offset, offset + size),
            matches.length,
          ]);
        },
        findOne: (options: {
          where: { username?: string; id?: string };
        }): Promise<User | null> =>
          Promise.resolve(
            currentUser &&
              (options.where.username === currentUser.username ||
                options.where.id === currentUser.id)
              ? currentUser
              : null,
          ),
        findOneBy: (where: { id: string }): Promise<User | null> => {
          lookups += 1;
          return Promise.resolve(
            currentUser?.id === where.id ? currentUser : null,
          );
        },
        exists: (): Promise<boolean> => Promise.resolve(false),
        create: (data: Partial<User>): User => Object.assign(new User(), data),
        save: (user: User): Promise<User> => {
          user.id = '302ea142-a4a8-4edb-945a-52130802e27b';
          savedUsers.push(user);
          return Promise.resolve(user);
        },
        update: (
          where: {
            id: string;
            status?: UserStatus;
            role?: Role;
            hotelId?: string;
          },
          changes: {
            fullName?: string;
            email?: string;
            phone?: string | null;
            status?: UserStatus;
          },
        ): Promise<UpdateResult> => {
          if (changes.email === 'taken@example.com') {
            const error: Error & { code: string } = Object.assign(
              new Error('duplicate email'),
              { code: '23505' },
            );
            return Promise.reject(new QueryFailedError('UPDATE', [], error));
          }
          const candidates: User[] = [...listedUsers];
          if (currentUser !== null) {
            candidates.push(currentUser);
          }
          for (const user of candidates) {
            if (user.id !== where.id) {
              continue;
            }
            if (where.status !== undefined && user.status !== where.status) {
              continue;
            }
            if (where.role !== undefined && user.role !== where.role) {
              continue;
            }
            if (where.hotelId !== undefined && user.hotelId !== where.hotelId) {
              continue;
            }
            if (changes.fullName !== undefined) {
              user.fullName = changes.fullName;
            }
            if (changes.email !== undefined) {
              user.email = changes.email;
            }
            if (changes.phone !== undefined) {
              user.phone = changes.phone;
            }
            if (changes.status !== undefined) {
              user.status = changes.status;
              userStatusWrites += 1;
            }
            return Promise.resolve({ affected: 1, raw: [], generatedMaps: [] });
          }
          return Promise.resolve({ affected: 0, raw: [], generatedMaps: [] });
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
    server = app.getHttpServer() as Server;
  });

  beforeEach((): void => {
    mock.restoreAll();
    roomTypes = [];
    roomRecords = [];
    hotels = [];
    currentUser = Object.assign(new User(), fixture);
    lookups = 0;
    savedUsers = [];
    listedUsers = [];
    userListReads = 0;
    userStatusWrites = 0;
    bookingWrites = [];
    notificationWrites = [];
    mock.method(
      bookingManager.getRepository(User),
      'existsBy',
      (where: { id: string }): Promise<boolean> => {
        for (const booking of bookings) {
          if (booking.userId === where.id) {
            return Promise.resolve(true);
          }
        }
        return Promise.resolve(false);
      },
    );
    mock.method(
      bookingManager.getRepository(Notification),
      'save',
      (notification: Notification): Promise<Notification> => {
        notificationWrites.push(notification);
        return Promise.resolve(notification);
      },
    );
    const room: Room = new Room();
    room.id = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    room.roomTypeId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    room.name = '101';
    room.status = RoomStatus.ACTIVE;
    const roomType: RoomType = new RoomType();
    roomType.id = room.roomTypeId;
    roomType.isActive = true;
    roomType.hotelId = room.roomTypeId;
    roomType.capacity = 2;
    roomType.pricePerHour = 100000;
    const hotel: Hotel = new Hotel();
    hotel.id = roomType.hotelId;
    hotel.status = HotelStatus.ACTIVE;
    hotel.freeCancellationHours = 24;
    hotel.cancellationFeePercent = 30;
    hotels = [hotel];
    bookingManager.getRepository(Room).findOne = (
      options,
    ): Promise<Room | null> => {
      const where = options.where;
      if (where === undefined || Array.isArray(where) || where.id !== room.id) {
        return Promise.resolve(null);
      }
      return Promise.resolve(room);
    };
    mock.method(
      bookingManager.getRepository(Room),
      'update',
      (
        where: { id: string },
        changes: UpdateRoomDto,
      ): Promise<UpdateResult> => {
        if (where.id !== room.id) {
          return Promise.resolve({ affected: 0, raw: [], generatedMaps: [] });
        }
        if (changes.name !== undefined) {
          room.name = changes.name;
        }
        if (changes.status !== undefined) {
          room.status = changes.status;
        }
        return Promise.resolve({ affected: 1, raw: [], generatedMaps: [] });
      },
    );
    bookingManager.getRepository(RoomType).findOne = (
      options,
    ): Promise<RoomType | null> => {
      const where = options.where;
      if (
        where === undefined ||
        Array.isArray(where) ||
        where.id !== roomType.id
      ) {
        return Promise.resolve(null);
      }
      return Promise.resolve(roomType);
    };
    bookingManager.getRepository(Hotel).findOne = (): Promise<Hotel> =>
      Promise.resolve(hotel);
    const roomsRepository: Repository<Room> =
      bookingManager.getRepository(Room);
    mock.method(
      roomsRepository,
      'exists',
      (options: {
        where: {
          id?: FindOperator<string>;
          name: string | FindOperator<string[]>;
          roomType: { hotelId: string };
        };
      }): Promise<boolean> => {
        for (const existingRoom of roomRecords) {
          if (
            options.where.id !== undefined &&
            existingRoom.id === options.where.id.value
          ) {
            continue;
          }
          let belongsToHotel: boolean =
            existingRoom.roomTypeId === roomType.id &&
            roomType.hotelId === options.where.roomType.hotelId;
          for (const existingType of roomTypes) {
            if (
              existingType.id === existingRoom.roomTypeId &&
              existingType.hotelId === options.where.roomType.hotelId
            ) {
              belongsToHotel = true;
            }
          }
          let matchesName: boolean;
          if (typeof options.where.name === 'string') {
            matchesName = existingRoom.name === options.where.name;
          } else {
            matchesName = options.where.name.value.includes(existingRoom.name);
          }
          if (belongsToHotel && matchesName) {
            return Promise.resolve(true);
          }
        }
        return Promise.resolve(false);
      },
    );
    mock.method(roomsRepository, 'save', (rooms: Room[]): Promise<Room[]> => {
      for (const newRoom of rooms) {
        const sequence: number = roomRecords.length + 1;
        newRoom.id = `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
        roomRecords.push(newRoom);
      }
      return Promise.resolve(rooms);
    });
    const bookingRepository = bookingManager.getRepository(Booking);
    bookingRepository.findOne = (options): Promise<Booking | null> => {
      const where = options.where;
      if (
        where === undefined ||
        Array.isArray(where) ||
        typeof where.id !== 'string'
      ) {
        throw new Error('Expected booking ID');
      }
      for (const booking of bookings) {
        if (booking.id === where.id) {
          return Promise.resolve(booking);
        }
      }
      return Promise.resolve(null);
    };
    mock.method(bookingRepository, 'create', (): Booking => new Booking());
    bookingRepository.exists = (): Promise<boolean> => Promise.resolve(false);
    bookingRepository.save = function save<T extends Booking>(
      booking: T,
    ): Promise<T> {
      bookingWrites.push(booking);
      return Promise.resolve(booking);
    };
    reviews = [
      createReview(
        '302ea142-a4a8-4edb-945a-52130802e27b',
        userId,
        'Phòng sạch, nhân viên thân thiện',
      ),
      createReview(
        '6646bca9-15c2-4279-b68f-a44016b80de8',
        '19b2d2b7-fb63-4b05-a290-25af17a76529',
        'Đánh giá của người khác',
      ),
    ];
    bookings = [
      createBooking(
        '302ea142-a4a8-4edb-945a-52130802e27b',
        userId,
        '2026-11-25T03:00:00.000Z',
      ),
      createBooking(
        '6646bca9-15c2-4279-b68f-a44016b80de8',
        '19b2d2b7-fb63-4b05-a290-25af17a76529',
        '2026-11-25T02:00:00.000Z',
      ),
      createBooking(
        'db8e22a2-65fa-47da-aab7-fc7c70f46be7',
        userId,
        '2026-11-25T01:00:00.000Z',
      ),
    ];
  });
  after(async (): Promise<void> => {
    if (app) await app.close();
  });

  const roomCreationUrl: string =
    '/room-types/19b2d2b7-fb63-4b05-a290-25af17a76529/rooms';

  const roomTypeInput = {
    name: 'Deluxe',
    capacity: 2,
    pricePerHour: 150000,
  };

  const hotelInput = {
    name: 'New Hotel',
    address: '101 phố mẫu',
    city: 'Hà Nội',
    phone: '0901234567',
    freeCancellationHours: 6,
    cancellationFeePercent: 30,
  };

  const staffInput = {
    username: 'newstaff',
    password: 'Staff-password-123!',
    fullName: 'Nhân viên mới',
    email: 'staff@example.com',
    phone: '0901234567',
  };

  const bookingInput = {
    roomId: '27ab2c50-c5c6-42cf-928a-140143c0d8f2',
    guestCount: 2,
    startTime: '2099-12-01T03:00:00Z',
    endTime: '2099-12-01T04:30:00Z',
  };

  void describe('Booking availability', (): void => {
    const roomTypeId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const url: string = `/bookings/room-types/${roomTypeId}/availability`;
    const times = {
      startTime: '2099-12-01T03:00:00Z',
      endTime: '2099-12-01T05:00:00Z',
    };

    beforeEach((): void => {
      bookings = [];
      const room: Room = new Room();
      room.id = bookingInput.roomId;
      room.roomTypeId = roomTypeId;
      room.name = '101';
      room.status = RoomStatus.ACTIVE;
      roomRecords.push(room);
      const roomType: RoomType = new RoomType();
      roomType.id = roomTypeId;
      roomType.hotelId = roomTypeId;
      roomType.isActive = true;
      roomTypes.push(roomType);
    });

    void it('allows anonymous searches and returns only room fields', async (): Promise<void> => {
      await request(server)
        .get(url)
        .query(times)
        .expect(200)
        .expect([
          {
            id: bookingInput.roomId,
            roomTypeId: roomTypeId,
            name: '101',
            status: RoomStatus.ACTIVE,
          },
        ]);
      assert.equal(bookingWrites.length, 0);
    });

    void it('returns an empty list for occupied rooms', async (): Promise<void> => {
      const occupied: Booking = createBooking(
        userId,
        userId,
        new Date().toISOString(),
      );
      bookings = [occupied];
      await request(server).get(url).query(times).expect(200).expect([]);
      assert.equal(bookingWrites.length, 0);
    });

    void it('blocks only pending and accepted bookings and includes rooms with no bookings', async (): Promise<void> => {
      for (const status of Object.values(BookingStatus)) {
        const booking: Booking = createBooking(
          userId,
          userId,
          new Date().toISOString(),
        );
        booking.status = status;
        bookings = [booking];
        const response: request.Response = await request(server)
          .get(url)
          .query(times)
          .expect(200);
        const body: unknown = response.body;
        assert.ok(Array.isArray(body));
        const blocked: boolean =
          status === BookingStatus.PENDING || status === BookingStatus.ACCEPT;
        assert.equal(body.length, blocked ? 0 : 1);
      }
      bookings = [];
      const response: request.Response = await request(server)
        .get(url)
        .query(times)
        .expect(200);
      const body: unknown = response.body;
      assert.ok(Array.isArray(body));
      assert.equal(body.length, 1);
    });

    void it('detects every overlap shape but permits adjacent and disjoint time ranges', async (): Promise<void> => {
      const cases = [
        { start: '03:00', end: '05:00', blocked: true },
        { start: '03:30', end: '04:00', blocked: true },
        { start: '02:00', end: '06:00', blocked: true },
        { start: '02:00', end: '04:00', blocked: true },
        { start: '04:00', end: '06:00', blocked: true },
        { start: '01:00', end: '03:00', blocked: false },
        { start: '05:00', end: '06:00', blocked: false },
        { start: '01:00', end: '02:00', blocked: false },
        { start: '06:00', end: '07:00', blocked: false },
      ];
      for (const entry of cases) {
        const booking: Booking = createBooking(
          userId,
          userId,
          new Date().toISOString(),
        );
        booking.startTime = new Date(`2099-12-01T${entry.start}:00Z`);
        booking.endTime = new Date(`2099-12-01T${entry.end}:00Z`);
        bookings = [booking];
        const response: request.Response = await request(server)
          .get(url)
          .query(times)
          .expect(200);
        const body: unknown = response.body;
        assert.ok(Array.isArray(body));
        assert.equal(
          body.length,
          entry.blocked ? 0 : 1,
          `${entry.start}-${entry.end}`,
        );
      }
    });

    void it('ignores other rooms bookings and excludes inactive rooms or rooms of another type', async (): Promise<void> => {
      const foreignBooking: Booking = createBooking(
        userId,
        userId,
        new Date().toISOString(),
      );
      foreignBooking.roomId = '00000000-0000-4000-8000-000000000099';
      bookings = [foreignBooking];
      const inactive: Room = new Room();
      inactive.id = '00000000-0000-4000-8000-000000000098';
      inactive.roomTypeId = roomTypeId;
      inactive.name = 'Inactive';
      inactive.status = RoomStatus.INACTIVE;
      roomRecords.push(inactive);
      const response: request.Response = await request(server)
        .get(url)
        .query(times)
        .expect(200);
      assert.deepEqual(response.body, [
        {
          id: bookingInput.roomId,
          roomTypeId,
          name: '101',
          status: RoomStatus.ACTIVE,
        },
      ]);
      assert.equal(bookingWrites.length, 0);
    });

    void it('validates required dates before formats and returns one message', async (): Promise<void> => {
      const response: request.Response = await request(server)
        .get(url)
        .query({ startTime: 'invalid' })
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body);
      assert.equal(body.message, 'Thời gian kết thúc không được để trống');
    });

    void it('rejects invalid dates, missing timezones, past or reversed ranges and extra fields', async (): Promise<void> => {
      const invalidQueries = [
        {},
        { ...times, startTime: ' ' },
        { ...times, startTime: 'invalid' },
        { ...times, startTime: '2099-02-30T03:00:00Z' },
        { ...times, startTime: '2099-12-01T03:00:00' },
        { ...times, endTime: '2099-12-01T05:00:00' },
        { ...times, startTime: '2000-01-01T00:00:00Z' },
        { ...times, endTime: times.startTime },
        { ...times, startTime: times.endTime, endTime: times.startTime },
        { ...times, roomId: bookingInput.roomId },
      ];
      for (const query of invalidQueries) {
        const response: request.Response = await request(server)
          .get(url)
          .query(query)
          .expect(400);
        const body: unknown = response.body;
        assert.ok(typeof body === 'object' && body !== null);
        assert.ok('message' in body && typeof body.message === 'string');
      }
      await request(server)
        .get('/bookings/room-types/invalid/availability')
        .query(times)
        .expect(400);
      await request(server)
        .get(
          '/bookings/room-types/00000000-0000-4000-8000-000000000001/availability',
        )
        .query(times)
        .expect(404);
      assert.equal(bookingWrites.length, 0);
    });
  });

  void it('allows staff to accept and reject pending bookings of their hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    await request(server)
      .patch(`/bookings/${bookings[0].id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(200)
      .expect('Cập nhật trạng thái booking thành công');
    assert.equal(bookings[0].status, BookingStatus.ACCEPT);
    assert.equal(bookings[0].cancelledAt, null);
    await request(server)
      .patch(`/bookings/${bookings[1].id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.CANCEL, ...notificationInput })
      .expect(200);
    assert.equal(bookings[1].status, BookingStatus.CANCEL);
    assert.equal(bookings[1].cancellationFee, 0);
    assert.ok(bookings[1].cancelledAt instanceof Date);
    assert.equal(notificationWrites.length, 2);
    assert.equal(notificationWrites[0].receiverId, bookings[0].userId);
    assert.equal(notificationWrites[1].receiverId, bookings[1].userId);
    assert.equal(notificationWrites[0].senderId, currentUser.id);
    assert.equal(notificationWrites[1].senderId, currentUser.id);
    for (const notification of notificationWrites) {
      assert.equal(notification.title, notificationInput.title);
      assert.equal(notification.message, notificationInput.message);
    }
    await request(server)
      .patch(`/bookings/${bookings[0].id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.CANCEL, ...notificationInput })
      .expect(409);
    assert.equal(bookingWrites.length, 2);
    assert.equal(notificationWrites.length, 2);
  });

  void it('blocks overdue staff decisions while waiting for the background expiration sweep', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    const booking: Booking = bookings[0];
    booking.startTime = new Date(Date.now() - 3600000);
    booking.endTime = new Date(Date.now() - 1000);
    for (const status of [BookingStatus.ACCEPT, BookingStatus.CANCEL]) {
      await request(server)
        .patch(`/bookings/${booking.id}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status, ...notificationInput })
        .expect(409);
    }
    assert.equal(booking.status, BookingStatus.PENDING);
    assert.equal(booking.cancelledAt, null);
    assert.equal(bookingWrites.length, 0);
  });

  void it('blocks overdue personal cancellation and quotes without charging a fee', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    const booking: Booking = bookings[0];
    booking.startTime = new Date(Date.now() - 3600000);
    booking.endTime = new Date(Date.now() - 1000);
    for (const status of [BookingStatus.PENDING, BookingStatus.ACCEPT]) {
      booking.status = status;
      await request(server)
        .get(`/bookings/${booking.id}/cancellation-quote`)
        .set('Authorization', `Bearer ${token}`)
        .expect(409);
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ expectedCancellationFee: 0 })
        .expect(409);
      assert.equal(booking.status, status);
      assert.equal(booking.cancellationFee, 0);
      assert.equal(booking.cancelledAt, null);
    }
    assert.equal(bookingWrites.length, 0);
  });

  void it('restricts status changes to active staff in the booking hotel', async (): Promise<void> => {
    const url: string = `/bookings/${bookings[0].id}/status`;
    await request(server)
      .patch(url)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.STAFF });
    for (const role of [Role.CUSTOMER, Role.MANAGER, Role.ADMIN]) {
      currentUser.role = role;
      await request(server)
        .patch(url)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: BookingStatus.ACCEPT, ...notificationInput })
        .expect(403);
    }
    currentUser.role = Role.STAFF;
    currentUser.hotelId = null;
    await request(server)
      .patch(url)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(403);
    currentUser.hotelId = userId;
    await request(server)
      .patch(url)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(403);
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .patch(url)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(401);
    assert.equal(bookingWrites.length, 0);
  });

  void it('validates status enum and booking ID', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    const invalidInputs = [
      {},
      { status: null },
      { status: '' },
      { status: 1 },
      { status: BookingStatus.PENDING },
      { status: BookingStatus.EXPIRED },
      { status: 'accept' },
    ];
    for (const input of invalidInputs) {
      const response: request.Response = await request(server)
        .patch(`/bookings/${bookings[0].id}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ ...notificationInput, ...input })
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    await request(server)
      .patch('/bookings/invalid/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(400);
    await request(server)
      .patch(`/bookings/${userId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(404);
    assert.equal(bookingWrites.length, 0);
  });

  void it('rejects protected fields and sends the supplied notification to the booking owner', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const booking: Booking = bookings[0];
    const ownerId: string = booking.userId;
    const totalPrice: number = booking.totalPrice;
    await request(server)
      .patch(`/bookings/${booking.id}/status`)
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send({
        status: BookingStatus.ACCEPT,
        ...notificationInput,
        userId: currentUser.hotelId,
        totalPrice: 0,
        cancellationFee: 100,
      })
      .expect(400);
    assert.equal(booking.status, BookingStatus.PENDING);
    assert.equal(notificationWrites.length, 0);
    await request(server)
      .patch(`/bookings/${booking.id}/status`)
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(200);
    assert.equal(booking.status, BookingStatus.ACCEPT);
    assert.equal(booking.userId, ownerId);
    assert.equal(booking.totalPrice, totalPrice);
    assert.equal(booking.cancellationFee, 0);
    assert.equal(notificationWrites.length, 1);
    assert.equal(notificationWrites[0].receiverId, ownerId);
    assert.equal(notificationWrites[0].senderId, currentUser.id);
    assert.equal(notificationWrites[0].title, notificationInput.title);
    assert.equal(notificationWrites[0].message, notificationInput.message);
    await request(server)
      .patch(`/bookings/${booking.id}/status`)
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send({ status: BookingStatus.ACCEPT, ...notificationInput })
      .expect(409);
    assert.equal(notificationWrites.length, 1);
  });

  void it('validates staff notification content before changing booking status', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    const invalidInputs = [
      { title: undefined },
      { title: '   ' },
      { title: 123 },
      { title: 'a'.repeat(256) },
      { message: undefined },
      { message: null },
      { message: '  ' },
      { message: 123 },
      { receiverId: userId },
      { senderId: userId },
    ];
    for (const status of [BookingStatus.ACCEPT, BookingStatus.CANCEL]) {
      for (const fields of invalidInputs) {
        await request(server)
          .patch(`/bookings/${bookings[0].id}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status, ...notificationInput, ...fields })
          .expect(400);
      }
    }
    assert.equal(bookings[0].status, BookingStatus.PENDING);
    assert.equal(bookingWrites.length, 0);
    assert.equal(notificationWrites.length, 0);
  });

  void it('lets managers send personal notifications only to staff of their current hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId, role: Role.ADMIN });
    const recipient: User = new User();
    recipient.id = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    recipient.role = Role.STAFF;
    recipient.hotelId = currentUser.hotelId;
    listedUsers.push(recipient);
    const url: string = `/notifications/${recipient.id}`;
    for (const status of [UserStatus.ACTIVE, UserStatus.INACTIVE]) {
      recipient.status = status;
      await request(server)
        .post(url)
        .set('Authorization', `Bearer ${token}`)
        .send(notificationInput)
        .expect(201)
        .expect('tạo thông báo thành công');
    }
    assert.equal(notificationWrites.length, 2);
    assert.equal(notificationWrites[0].senderId, currentUser.id);
    assert.equal(notificationWrites[0].receiverId, recipient.id);
    assert.equal(notificationWrites[0].title, notificationInput.title);
    assert.equal(notificationWrites[0].message, notificationInput.message);
    for (const role of [Role.CUSTOMER, Role.MANAGER, Role.ADMIN]) {
      recipient.role = role;
      await request(server)
        .post(url)
        .set('Authorization', `Bearer ${token}`)
        .send(notificationInput)
        .expect(404);
    }
    recipient.role = Role.STAFF;
    for (const hotelId of [null, '00000000-0000-4000-8000-000000000001']) {
      recipient.hotelId = hotelId;
      await request(server)
        .post(url)
        .set('Authorization', `Bearer ${token}`)
        .send(notificationInput)
        .expect(404);
    }
    recipient.hotelId = currentUser.hotelId;
    await request(server)
      .post(url)
      .set('Authorization', `Bearer ${token}`)
      .send({
        ...notificationInput,
        receiverId: recipient.id,
        hotelId: recipient.hotelId,
      })
      .expect(400);
    await request(server)
      .post('/notifications')
      .set('Authorization', `Bearer ${token}`)
      .send(notificationInput)
      .expect(403);
    currentUser.hotelId = null;
    await request(server)
      .post(url)
      .set('Authorization', `Bearer ${token}`)
      .send(notificationInput)
      .expect(403);
    assert.equal(notificationWrites.length, 2);
  });

  void it('creates a pending booking with context ownership and server calculated price', async (): Promise<void> => {
    await request(server)
      .post('/bookings')
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send(bookingInput)
      .expect(201)
      .expect('Tạo yêu cầu thành công, chờ thông báo từ khách sạn');
    assert.equal(bookingWrites.length, 1);
    assert.equal(bookingWrites[0].userId, userId);
    assert.equal(bookingWrites[0].totalPrice, 200000);
    assert.equal(bookingWrites[0].status, BookingStatus.PENDING);
  });

  for (const role of [Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN]) {
    void it(`allows active ${role} to create a personal pending booking at any hotel`, async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = role;
      currentUser.hotelId = null;
      if (role === Role.STAFF || role === Role.MANAGER) {
        currentUser.hotelId = '00000000-0000-4000-8000-000000000099';
      }
      await request(server)
        .post('/bookings')
        .set(
          'Authorization',
          `Bearer ${sign({ sub: userId, role: Role.CUSTOMER })}`,
        )
        .send(bookingInput)
        .expect(201);
      assert.equal(bookingWrites.length, 1);
      assert.equal(bookingWrites[0].userId, userId);
      assert.equal(bookingWrites[0].roomId, bookingInput.roomId);
      assert.equal(bookingWrites[0].totalPrice, 200000);
      assert.equal(bookingWrites[0].status, BookingStatus.PENDING);
    });
  }

  void it('requires authentication and an active account of every role for booking creation', async (): Promise<void> => {
    await request(server).post('/bookings').send(bookingInput).expect(401);
    assert.ok(currentUser);
    for (const role of [Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN]) {
      currentUser.role = role;
      currentUser.status = UserStatus.INACTIVE;
      await request(server)
        .post('/bookings')
        .set(
          'Authorization',
          `Bearer ${sign({ sub: userId, role: Role.CUSTOMER })}`,
        )
        .send(bookingInput)
        .expect(401);
    }
    currentUser = null;
    await request(server)
      .post('/bookings')
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send(bookingInput)
      .expect(401);
    assert.equal(bookingWrites.length, 0);
  });

  void it('validates booking fields and rejects client supplied ownership, price and status', async (): Promise<void> => {
    const invalidInputs = [
      { ...bookingInput, roomId: '' },
      { ...bookingInput, roomId: 'invalid' },
      { ...bookingInput, guestCount: '2' },
      { ...bookingInput, guestCount: 0 },
      { ...bookingInput, guestCount: 3 },
      { ...bookingInput, startTime: 'invalid' },
      { ...bookingInput, startTime: '2099-12-01T03:00:00' },
      { ...bookingInput, endTime: bookingInput.startTime },
      { ...bookingInput, userId },
      { ...bookingInput, totalPrice: 0 },
      { ...bookingInput, status: BookingStatus.ACCEPT },
      { ...bookingInput, cancellationFee: 0 },
    ];
    for (const input of invalidInputs) {
      const response: request.Response = await request(server)
        .post('/bookings')
        .set('Authorization', `Bearer ${sign({ sub: userId })}`)
        .send(input)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    assert.equal(bookingWrites.length, 0);
  });

  void it('returns conflict when the selected room is already reserved', async (): Promise<void> => {
    bookingManager.getRepository(Booking).exists = (): Promise<boolean> =>
      Promise.resolve(true);
    await request(server)
      .post('/bookings')
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send(bookingInput)
      .expect(409);
    assert.equal(bookingWrites.length, 0);
  });

  void it('filters hotels using OR, handles empty filters and returns 404 for no matches', async (): Promise<void> => {
    hotels = [];
    const names: string[] = [
      'The Aurora Hotel',
      'Ocean Pearl Hotel',
      'Pine Valley Retreat',
      'Other Hotel',
    ];
    const cities: string[] = ['Hà Nội', 'Đà Nẵng', 'Đà Lạt', 'Huế'];
    const addresses: string[] = [
      '101 Phố mẫu',
      '202 Phố mẫu',
      'Beach Road',
      '404 Phố mẫu',
    ];
    for (let index: number = 0; index < names.length; index += 1) {
      const hotel: Hotel = new Hotel();
      hotel.id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
      hotel.name = names[index];
      hotel.city = cities[index];
      hotel.address = addresses[index];
      hotel.description = null;
      hotel.phone = '0901234567';
      hotel.status = HotelStatus.ACTIVE;
      hotel.freeCancellationHours = 24;
      hotel.cancellationFeePercent = 30;
      hotels.push(hotel);
    }
    const response: request.Response = await request(server)
      .get('/hotels/filter')
      .query({ name: ' AURORA ', city: ' Đà Nẵng ', address: ' beach ' })
      .expect(200);
    const body: unknown = response.body;
    assert.ok(Array.isArray(body));
    assert.equal(body.length, 3);
    const resultIds: string[] = [];
    for (const item of body) {
      const hotel: unknown = item;
      assert.ok(
        typeof hotel === 'object' &&
          hotel !== null &&
          'id' in hotel &&
          typeof hotel.id === 'string',
      );
      resultIds.push(hotel.id);
    }
    resultIds.sort();
    assert.deepEqual(resultIds, [
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
    ]);
    const allHotels: request.Response = await request(server)
      .get('/hotels')
      .expect(200);
    const noFilters: request.Response = await request(server)
      .get('/hotels/filter')
      .expect(200);
    assert.deepEqual(noFilters.body, allHotels.body);
    const blankFilters: request.Response = await request(server)
      .get('/hotels/filter')
      .query({ name: '', city: ' ', address: ' ' })
      .expect(200);
    assert.deepEqual(blankFilters.body, allHotels.body);
    await request(server)
      .get('/hotels/filter')
      .query({ name: 'missing', city: 'missing', address: 'missing' })
      .expect(404);
    await request(server)
      .get('/hotels/filter')
      .query({ name: 'Aurora', page: '2' })
      .expect(404);
    hotels = [];
    await request(server).get('/hotels/filter').expect(404);
  });

  void it('validates dynamic hotel filters and rejects status or other unsupported fields', async (): Promise<void> => {
    const invalidQueries = [
      { name: 'a'.repeat(151) },
      { city: 'a'.repeat(101) },
      { address: 'a'.repeat(256) },
      { page: '0' },
      { page: '-1' },
      { page: '1.5' },
      { page: 'abc' },
      { page: '9007199254740991' },
      { status: 'ACTIVE' },
      { userId: 'untrusted' },
    ];
    for (const query of invalidQueries) {
      const response: request.Response = await request(server)
        .get('/hotels/filter')
        .query(query)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(
        typeof body === 'object' &&
          body !== null &&
          'message' in body &&
          typeof body.message === 'string',
      );
    }
  });

  void it('publicly searches hotel names with case-insensitive matching and pages of 10', async (): Promise<void> => {
    hotels = [];
    for (let index: number = 1; index <= 11; index += 1) {
      const hotel: Hotel = new Hotel();
      hotel.id = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      hotel.name = `The Aurora ${String(index).padStart(2, '0')} Hotel`;
      hotel.description = null;
      hotel.address = '101 phố mẫu';
      hotel.city = 'Hà Nội';
      hotel.phone = '0901234567';
      hotel.status = HotelStatus.ACTIVE;
      hotel.freeCancellationHours = 24;
      hotel.cancellationFeePercent = 30;
      Reflect.set(hotel, 'roomTypes', [{ id: 'room-type-id' }]);
      hotels.push(hotel);
    }
    const otherHotel: Hotel = new Hotel();
    otherHotel.name = 'AA Other Hotel';
    hotels.push(otherHotel);
    const response: request.Response = await request(server)
      .get('/hotels/filter')
      .query({ name: ' aUrOrA ' })
      .expect(200);
    const body: unknown = response.body;
    assert.ok(Array.isArray(body));
    assert.equal(body.length, 10);
    assert.deepEqual(body[0], {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'The Aurora 01 Hotel',
      description: null,
      address: '101 phố mẫu',
      city: 'Hà Nội',
      phone: '0901234567',
      status: 'ACTIVE',
      freeCancellationHours: 24,
      cancellationFeePercent: 30,
    });
    const nextResponse: request.Response = await request(server)
      .get('/hotels/filter')
      .query({ name: 'aurora', page: '2' })
      .expect(200);
    const nextBody: unknown = nextResponse.body;
    assert.ok(Array.isArray(nextBody));
    assert.equal(nextBody.length, 1);
    const nextHotel: unknown = nextBody[0];
    assert.ok(
      typeof nextHotel === 'object' &&
        nextHotel !== null &&
        'name' in nextHotel,
    );
    assert.equal(nextHotel.name, 'The Aurora 11 Hotel');
    await request(server)
      .get('/hotels/filter')
      .query({ name: 'aurora', page: '3' })
      .expect(404);
    await request(server)
      .get('/hotels/filter')
      .query({ name: 'missing' })
      .expect(404);
    const allHotels: request.Response = await request(server)
      .get('/hotels?page=2')
      .expect(200);
    for (const name of ['', '   ']) {
      const blankSearch: request.Response = await request(server)
        .get('/hotels/filter')
        .query({ name: name, page: '2' })
        .expect(200);
      assert.deepEqual(blankSearch.body, allHotels.body);
    }
  });

  void it('validates the name and page before searching hotels', async (): Promise<void> => {
    const invalidQueries = [
      { name: '', page: '0' },
      { name: 'a'.repeat(151) },
      { name: 'aurora', page: '0' },
      { name: 'aurora', page: '-1' },
      { name: 'aurora', page: '1.5' },
      { name: 'aurora', page: 'abc' },
      { name: 'aurora', page: '9007199254740991' },
      { name: 'aurora', userId: 'untrusted' },
    ];
    for (const query of invalidQueries) {
      const response: request.Response = await request(server)
        .get('/hotels/filter')
        .query(query)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(
        typeof body === 'object' &&
          body !== null &&
          'message' in body &&
          typeof body.message === 'string',
      );
    }
  });

  void it('lets the assigned manager disable a room, block new bookings and reopen it', async (): Promise<void> => {
    const roomId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    const existingBookings: string = JSON.stringify(bookings);
    await request(server)
      .patch(`/rooms/${roomId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE' })
      .expect(200)
      .expect('Cập nhật thông tin phòng thành công');
    assert.equal(JSON.stringify(bookings), existingBookings);

    currentUser.role = Role.CUSTOMER;
    currentUser.hotelId = null;
    await request(server)
      .post('/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send(bookingInput)
      .expect(400);
    assert.equal(bookingWrites.length, 0);

    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    await request(server)
      .patch(`/rooms/${roomId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'ACTIVE' })
      .expect(200);
    currentUser.role = Role.CUSTOMER;
    currentUser.hotelId = null;
    await request(server)
      .post('/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send(bookingInput)
      .expect(201);
    assert.equal(bookingWrites.length, 1);
  });

  void it('allows assigned staff room status changes and rejects missing rooms or invalid inputs', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    const url: string = '/rooms/27ab2c50-c5c6-42cf-928a-140143c0d8f2/status';
    await request(server)
      .patch(url)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE' })
      .expect(200);
    await request(server)
      .patch('/rooms/00000000-0000-4000-8000-000000000001/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE' })
      .expect(404);
    await request(server)
      .patch('/rooms/invalid/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE' })
      .expect(400);
    for (const input of [
      {},
      { status: null },
      { status: 'CANCEL' },
      { status: 1 },
      { status: 'inactive' },
    ]) {
      await request(server)
        .patch(url)
        .set('Authorization', `Bearer ${token}`)
        .send(input)
        .expect(400);
    }
  });

  void it('requires authentication and denies room status changes by admins, customers and staff or managers outside their hotel', async (): Promise<void> => {
    const url: string = '/rooms/27ab2c50-c5c6-42cf-928a-140143c0d8f2/status';
    await request(server).patch(url).send({ status: 'INACTIVE' }).expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.STAFF });
    for (const role of [Role.CUSTOMER, Role.ADMIN]) {
      currentUser.role = role;
      currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
      await request(server)
        .patch(url)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'INACTIVE' })
        .expect(403);
    }
    for (const role of [Role.STAFF, Role.MANAGER]) {
      currentUser.role = role;
      for (const hotelId of [null, '00000000-0000-4000-8000-000000000001']) {
        currentUser.hotelId = hotelId;
        await request(server)
          .patch(url)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: 'INACTIVE' })
          .expect(403);
      }
    }
  });

  void it('lets managers create one or multiple active rooms within their own hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    await request(server)
      .post(roomCreationUrl)
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: '101' }, { name: '102' }])
      .expect(201)
      .expect([
        {
          id: '00000000-0000-4000-8000-000000000001',
          roomTypeId: currentUser.hotelId,
          name: '101',
          status: RoomStatus.ACTIVE,
        },
        {
          id: '00000000-0000-4000-8000-000000000002',
          roomTypeId: currentUser.hotelId,
          name: '102',
          status: RoomStatus.ACTIVE,
        },
      ]);
    await request(server)
      .post(roomCreationUrl)
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: ' 103 ' }])
      .expect(201)
      .expect([
        {
          id: '00000000-0000-4000-8000-000000000003',
          roomTypeId: currentUser.hotelId,
          name: '103',
          status: RoomStatus.ACTIVE,
        },
      ]);
    assert.equal(roomRecords.length, 3);
  });

  void it('requires a manager with a hotel assignment and denies access to another hotel room type', async (): Promise<void> => {
    await request(server)
      .post(roomCreationUrl)
      .send([{ name: '101' }])
      .expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.MANAGER });
    for (const role of [Role.ADMIN, Role.STAFF, Role.CUSTOMER]) {
      currentUser.role = role;
      currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
      await request(server)
        .post(roomCreationUrl)
        .set('Authorization', `Bearer ${token}`)
        .send([{ name: '101' }])
        .expect(403);
    }
    currentUser.role = Role.MANAGER;
    for (const hotelId of [null, '27ab2c50-c5c6-42cf-928a-140143c0d8f2']) {
      currentUser.hotelId = hotelId;
      await request(server)
        .post(roomCreationUrl)
        .set('Authorization', `Bearer ${token}`)
        .send([{ name: '101' }])
        .expect(403);
    }
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .post(roomCreationUrl)
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: '101' }])
      .expect(401);
    assert.equal(roomRecords.length, 0);
  });

  void it('rejects invalid room type IDs and missing room types before creating rooms', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    await request(server)
      .post('/room-types/invalid/rooms')
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: '101' }])
      .expect(400);
    await request(server)
      .post('/room-types/00000000-0000-4000-8000-000000000099/rooms')
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: '101' }])
      .expect(404);
    assert.equal(roomRecords.length, 0);
  });

  void it('validates the entire room list and rejects fields other than name without partial inserts', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    const invalidInputs = [
      {},
      [],
      ['101'],
      [null],
      [[]],
      [{ name: '101' }, {}],
      [{ name: '101' }, { name: ' ' }],
      [{ name: '101' }, { name: 102 }],
      [{ name: '101' }, { name: 'x'.repeat(51) }],
      [{ name: '101' }, { name: '102', status: RoomStatus.INACTIVE }],
      [{ name: '101' }, { name: '102', roomTypeId: currentUser.hotelId }],
      [{ name: '101', id: '00000000-0000-4000-8000-000000000001' }],
      [{ name: '101', bookings: [] }],
    ];
    for (const input of invalidInputs) {
      const response: request.Response = await request(server)
        .post(roomCreationUrl)
        .set('Authorization', `Bearer ${token}`)
        .send(input)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    const requiredError: request.Response = await request(server)
      .post(roomCreationUrl)
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: 'x'.repeat(51) }, {}])
      .expect(400);
    const requiredBody: unknown = requiredError.body;
    assert.ok(typeof requiredBody === 'object' && requiredBody !== null);
    assert.ok(
      'message' in requiredBody &&
        requiredBody.message === 'Tên phòng không được để trống',
    );
    assert.equal(roomRecords.length, 0);
  });

  void it('rejects duplicate names within the submitted room list', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    await request(server)
      .post(roomCreationUrl)
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: '101' }, { name: ' 101 ' }])
      .expect(400);
    assert.equal(roomRecords.length, 0);
  });

  void it('rejects names already assigned to another room type in the same hotel without inserting the rest', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const otherType: RoomType = new RoomType();
    otherType.id = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    otherType.hotelId = currentUser.hotelId;
    roomTypes.push(otherType);
    const existingRoom: Room = new Room();
    existingRoom.id = 'existing-room-id';
    existingRoom.roomTypeId = otherType.id;
    existingRoom.name = '101';
    existingRoom.status = RoomStatus.ACTIVE;
    roomRecords.push(existingRoom);
    const token: string = sign({ sub: userId });
    await request(server)
      .post(roomCreationUrl)
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: '101' }, { name: '102' }])
      .expect(409);
    assert.equal(roomRecords.length, 1);
    assert.equal(roomRecords[0].id, existingRoom.id);
  });

  void it('allows a room name already used by a different hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const otherType: RoomType = new RoomType();
    otherType.id = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    otherType.hotelId = '00000000-0000-4000-8000-000000000099';
    roomTypes.push(otherType);
    const existingRoom: Room = new Room();
    existingRoom.id = 'existing-room-id';
    existingRoom.roomTypeId = otherType.id;
    existingRoom.name = '101';
    existingRoom.status = RoomStatus.ACTIVE;
    roomRecords.push(existingRoom);
    const token: string = sign({ sub: userId });
    await request(server)
      .post(roomCreationUrl)
      .set('Authorization', `Bearer ${token}`)
      .send([{ name: '101' }])
      .expect(201);
    assert.equal(roomRecords.length, 2);
  });

  void it('lets managers create active room types only in their context hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    await request(server)
      .post('/room-types?hotelId=27ab2c50-c5c6-42cf-928a-140143c0d8f2')
      .set('Authorization', `Bearer ${token}`)
      .send(roomTypeInput)
      .expect(201)
      .expect({
        id: '507af7ad-591e-4e31-9cc4-35a78796eb43',
        hotelId: currentUser.hotelId,
        name: roomTypeInput.name,
        description: null,
        capacity: roomTypeInput.capacity,
        pricePerHour: roomTypeInput.pricePerHour,
        isActive: true,
      });
    assert.equal(roomTypes.length, 1);
    assert.equal(roomTypes[0].hotelId, currentUser.hotelId);
    assert.equal(roomTypes[0].isActive, true);
    assert.equal(roomTypes[0].rooms, undefined);
  });

  void it('accepts optional room type descriptions and a zero hourly price', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    for (const description of [null, 'Phòng đôi rộng rãi']) {
      const response: request.Response = await request(server)
        .post('/room-types')
        .set('Authorization', `Bearer ${token}`)
        .send({ ...roomTypeInput, description, capacity: 1, pricePerHour: 0 })
        .expect(201);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('description' in body && body.description === description);
      assert.ok('capacity' in body && body.capacity === 1);
      assert.ok('pricePerHour' in body && body.pricePerHour === 0);
    }
  });

  void it('requires an active manager and denies admins, staff and customers when creating room types', async (): Promise<void> => {
    await request(server).post('/room-types').send(roomTypeInput).expect(401);
    assert.ok(currentUser);
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId, role: Role.MANAGER });
    for (const role of [Role.ADMIN, Role.STAFF, Role.CUSTOMER]) {
      currentUser.role = role;
      await request(server)
        .post('/room-types')
        .set('Authorization', `Bearer ${token}`)
        .send(roomTypeInput)
        .expect(403);
    }
    currentUser.role = Role.MANAGER;
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .post('/room-types')
      .set('Authorization', `Bearer ${token}`)
      .send(roomTypeInput)
      .expect(401);
    assert.equal(roomTypes.length, 0);
  });

  void it('rejects managers without an assigned hotel or whose hotel is missing', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = null;
    const token: string = sign({ sub: userId });
    await request(server)
      .post('/room-types')
      .set('Authorization', `Bearer ${token}`)
      .send(roomTypeInput)
      .expect(403);
    currentUser.hotelId = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    await request(server)
      .post('/room-types')
      .set('Authorization', `Bearer ${token}`)
      .send(roomTypeInput)
      .expect(404);
    assert.equal(roomTypes.length, 0);
  });

  void it('validates room type input in order and rejects client hotel IDs, activity flags and relations', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    const requiredError: request.Response = await request(server)
      .post('/room-types')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...roomTypeInput, name: 123, capacity: null })
      .expect(400);
    const requiredBody: unknown = requiredError.body;
    assert.ok(typeof requiredBody === 'object' && requiredBody !== null);
    assert.ok(
      'message' in requiredBody &&
        requiredBody.message === 'Sức chứa không được để trống',
    );

    const invalidInputs = [
      {},
      { ...roomTypeInput, name: ' ' },
      { ...roomTypeInput, name: 123 },
      { ...roomTypeInput, name: 'x'.repeat(101) },
      { ...roomTypeInput, description: 123 },
      { ...roomTypeInput, capacity: '2' },
      { ...roomTypeInput, capacity: 0 },
      { ...roomTypeInput, capacity: -1 },
      { ...roomTypeInput, capacity: 1.5 },
      { ...roomTypeInput, capacity: 2147483648 },
      { ...roomTypeInput, pricePerHour: null },
      { ...roomTypeInput, pricePerHour: '150000' },
      { ...roomTypeInput, pricePerHour: -1 },
      { ...roomTypeInput, pricePerHour: 1.5 },
      { ...roomTypeInput, pricePerHour: 2147483648 },
      { ...roomTypeInput, hotelId: currentUser.hotelId },
      { ...roomTypeInput, hotelId: '27ab2c50-c5c6-42cf-928a-140143c0d8f2' },
      { ...roomTypeInput, id: '507af7ad-591e-4e31-9cc4-35a78796eb43' },
      { ...roomTypeInput, isActive: false },
      { ...roomTypeInput, hotel: {} },
      { ...roomTypeInput, rooms: [] },
    ];
    for (const input of invalidInputs) {
      const response: request.Response = await request(server)
        .post('/room-types')
        .set('Authorization', `Bearer ${token}`)
        .send(input)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    assert.equal(roomTypes.length, 0);
  });

  void it('publicly lists rooms and room types with basic responses in pages of 10', async (): Promise<void> => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    for (let index: number = 11; index >= 1; index -= 1) {
      const roomType: RoomType = new RoomType();
      roomType.id = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      roomType.hotelId = hotelId;
      roomType.name = `Room type ${String(index).padStart(2, '0')}`;
      roomType.description = null;
      roomType.capacity = 2;
      roomType.pricePerHour = 80000;
      roomType.isActive = true;
      const room: Room = new Room();
      room.id = `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      room.roomTypeId = roomType.id;
      room.name = `Room ${String(index).padStart(2, '0')}`;
      room.status = RoomStatus.ACTIVE;
      roomType.rooms = [room];
      Reflect.set(room, 'bookings', [{ userId: 'private-user' }]);
      roomTypes.push(roomType);
      roomRecords.push(room);
    }

    const roomResponse: request.Response = await request(server)
      .get('/rooms')
      .expect(200);
    const roomBody: unknown = roomResponse.body;
    assert.ok(Array.isArray(roomBody));
    assert.equal(roomBody.length, 10);
    assert.deepEqual(roomBody[0], {
      id: '10000000-0000-4000-8000-000000000001',
      roomTypeId: '00000000-0000-4000-8000-000000000001',
      name: 'Room 01',
      status: 'ACTIVE',
    });
    await request(server)
      .get('/rooms?page=2')
      .expect(200)
      .expect([
        {
          id: '10000000-0000-4000-8000-000000000011',
          roomTypeId: '00000000-0000-4000-8000-000000000011',
          name: 'Room 11',
          status: 'ACTIVE',
        },
      ]);

    const typeResponse: request.Response = await request(server)
      .get('/room-types')
      .expect(200);
    const typeBody: unknown = typeResponse.body;
    assert.ok(Array.isArray(typeBody));
    assert.equal(typeBody.length, 10);
    assert.deepEqual(typeBody[0], {
      id: '00000000-0000-4000-8000-000000000001',
      hotelId: hotelId,
      name: 'Room type 01',
      description: null,
      capacity: 2,
      pricePerHour: 80000,
      isActive: true,
    });
    await request(server)
      .get('/room-types?page=2')
      .expect(200)
      .expect([
        {
          id: '00000000-0000-4000-8000-000000000011',
          hotelId: hotelId,
          name: 'Room type 11',
          description: null,
          capacity: 2,
          pricePerHour: 80000,
          isActive: true,
        },
      ]);
    await request(server).get('/rooms?page=3').expect(404);
    await request(server).get('/room-types?page=3').expect(404);
  });

  void it('returns 404 for empty room and room type lists and rejects invalid pages', async (): Promise<void> => {
    for (const url of ['/rooms', '/room-types']) {
      await request(server).get(url).expect(404);
      for (const page of ['0', '-1', '1.5', 'abc', '9007199254740991']) {
        await request(server).get(`${url}?page=${page}`).expect(400);
      }
    }
  });

  void it('publicly returns hotel details with nested room type responses', async (): Promise<void> => {
    const hotel: Hotel = new Hotel();
    hotel.id = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    hotel.name = 'The Aurora Hotel';
    hotel.description = null;
    hotel.address = '101 phố mẫu';
    hotel.city = 'Hà Nội';
    hotel.phone = '0901234567';
    hotel.status = HotelStatus.ACTIVE;
    hotel.freeCancellationHours = 24;
    hotel.cancellationFeePercent = 30;
    Reflect.set(hotel, 'staffs', [{ passwordHash: 'private' }]);
    const roomType: RoomType = new RoomType();
    roomType.id = 'ec0da97c-81b9-489b-a021-a836e2d450f3';
    roomType.hotelId = hotel.id;
    roomType.name = 'Aurora Deluxe';
    roomType.description = null;
    roomType.capacity = 2;
    roomType.pricePerHour = 80000;
    roomType.isActive = true;
    hotel.roomTypes = [roomType];
    roomTypes = [roomType];
    hotels = [hotel];
    await request(server)
      .get(`/hotels/${hotel.id}`)
      .expect(200)
      .expect({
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
    hotel.roomTypes = [];
    roomTypes = [];
    const response: request.Response = await request(server)
      .get(`/hotels/${hotel.id}`)
      .expect(200);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null && 'roomTypes' in body);
    assert.deepEqual(body.roomTypes, []);
  });

  void it('validates hotel detail IDs and returns 404 for missing hotels', async (): Promise<void> => {
    await request(server).get('/hotels/invalid').expect(400);
    await request(server)
      .get('/hotels/00000000-0000-4000-8000-000000000001')
      .expect(404);
  });

  void it('paginates room types inside hotel detail and excludes other hotels', async (): Promise<void> => {
    const hotel: Hotel = hotels[0];
    for (let index: number = 1; index <= 11; index += 1) {
      const roomType: RoomType = new RoomType();
      roomType.id = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      roomType.hotelId = hotel.id;
      roomType.name = `Type ${String(index).padStart(2, '0')}`;
      roomType.description = null;
      roomType.capacity = 2;
      roomType.pricePerHour = 80000;
      roomType.isActive = true;
      roomTypes.push(roomType);
    }
    const otherRoomType: RoomType = new RoomType();
    otherRoomType.hotelId = '00000000-0000-4000-8000-000000000099';
    otherRoomType.name = 'Other hotel';
    roomTypes.push(otherRoomType);
    const firstPage: request.Response = await request(server)
      .get(`/hotels/${hotel.id}`)
      .expect(200);
    const firstBody: unknown = firstPage.body;
    assert.ok(
      typeof firstBody === 'object' &&
        firstBody !== null &&
        'roomTypes' in firstBody &&
        Array.isArray(firstBody.roomTypes),
    );
    assert.equal(firstBody.roomTypes.length, 10);

    const secondPage: request.Response = await request(server)
      .get(`/hotels/${hotel.id}?page=2`)
      .expect(200);
    const secondBody: unknown = secondPage.body;
    assert.ok(
      typeof secondBody === 'object' &&
        secondBody !== null &&
        'roomTypes' in secondBody,
    );
    assert.deepEqual(secondBody.roomTypes, [
      {
        id: '00000000-0000-4000-8000-000000000011',
        hotelId: hotel.id,
        name: 'Type 11',
        description: null,
        capacity: 2,
        pricePerHour: 80000,
        isActive: true,
      },
    ]);
    for (const page of ['0', '-1', '1.5', 'abc']) {
      await request(server).get(`/hotels/${hotel.id}?page=${page}`).expect(400);
    }
  });

  void it('publicly returns room type details with room IDs and statuses for selecting a booking room', async (): Promise<void> => {
    const roomType: RoomType = new RoomType();
    roomType.id = 'ec0da97c-81b9-489b-a021-a836e2d450f3';
    roomType.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    roomType.name = 'Aurora Deluxe';
    roomType.description = null;
    roomType.capacity = 2;
    roomType.pricePerHour = 80000;
    roomType.isActive = true;
    const room: Room = new Room();
    room.id = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    room.roomTypeId = roomType.id;
    room.name = '101';
    room.status = RoomStatus.ACTIVE;
    Reflect.set(room, 'bookings', [{ userId: 'private-user' }]);
    roomType.rooms = [room];
    roomTypes = [roomType];
    roomRecords = [room];

    await request(server)
      .get(`/room-types/${roomType.id}`)
      .expect(200)
      .expect({
        id: roomType.id,
        hotelId: roomType.hotelId,
        name: roomType.name,
        description: null,
        capacity: 2,
        pricePerHour: 80000,
        isActive: true,
        rooms: [
          {
            id: room.id,
            roomTypeId: roomType.id,
            name: '101',
            status: 'ACTIVE',
          },
        ],
      });

    roomType.rooms = [];
    roomRecords = [];
    const response: request.Response = await request(server)
      .get(`/room-types/${roomType.id}`)
      .expect(200);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null && 'rooms' in body);
    assert.deepEqual(body.rooms, []);
  });

  void it('paginates only rooms belonging to the selected room type inside detail', async (): Promise<void> => {
    const roomType: RoomType = new RoomType();
    roomType.id = 'ec0da97c-81b9-489b-a021-a836e2d450f3';
    roomType.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    roomType.name = 'Aurora Deluxe';
    roomType.description = null;
    roomType.capacity = 2;
    roomType.pricePerHour = 80000;
    roomType.isActive = true;
    roomTypes = [roomType];
    for (let index: number = 1; index <= 11; index += 1) {
      const room: Room = new Room();
      room.id = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      room.roomTypeId = roomType.id;
      room.name = `Room ${String(index).padStart(2, '0')}`;
      room.status = RoomStatus.ACTIVE;
      roomRecords.push(room);
    }
    const otherRoom: Room = new Room();
    otherRoom.name = 'Other room type';
    otherRoom.roomTypeId = '00000000-0000-4000-8000-000000000099';
    roomRecords.push(otherRoom);
    const firstPage: request.Response = await request(server)
      .get(`/room-types/${roomType.id}`)
      .expect(200);
    const firstBody: unknown = firstPage.body;
    assert.ok(
      typeof firstBody === 'object' &&
        firstBody !== null &&
        'rooms' in firstBody &&
        Array.isArray(firstBody.rooms),
    );
    assert.equal(firstBody.rooms.length, 10);
    const secondPage: request.Response = await request(server)
      .get(`/room-types/${roomType.id}?page=2`)
      .expect(200);
    const secondBody: unknown = secondPage.body;
    assert.ok(
      typeof secondBody === 'object' &&
        secondBody !== null &&
        'rooms' in secondBody,
    );
    assert.deepEqual(secondBody.rooms, [
      {
        id: '00000000-0000-4000-8000-000000000011',
        roomTypeId: roomType.id,
        name: 'Room 11',
        status: 'ACTIVE',
      },
    ]);
    for (const page of ['0', '-1', '1.5', 'abc']) {
      await request(server)
        .get(`/room-types/${roomType.id}?page=${page}`)
        .expect(400);
    }
  });

  void it('rejects invalid room type IDs and returns 404 for missing room types', async (): Promise<void> => {
    await request(server).get('/room-types/invalid').expect(400);
    await request(server)
      .get('/room-types/00000000-0000-4000-8000-000000000001')
      .expect(404);
  });

  void it('publicly lists only room types belonging to the selected hotel', async (): Promise<void> => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const roomType: RoomType = new RoomType();
    roomType.id = 'ec0da97c-81b9-489b-a021-a836e2d450f3';
    roomType.hotelId = hotelId;
    roomType.name = 'Aurora Deluxe';
    roomType.description = null;
    roomType.capacity = 2;
    roomType.pricePerHour = 80000;
    roomType.isActive = true;
    Reflect.set(roomType, 'rooms', [{ id: 'private-room-id' }]);
    Reflect.set(roomType, 'hotel', { name: 'The Aurora Hotel' });
    const otherRoomType: RoomType = new RoomType();
    otherRoomType.hotelId = '00000000-0000-4000-8000-000000000001';
    otherRoomType.name = 'Other hotel room type';
    roomTypes = [otherRoomType, roomType];

    await request(server)
      .get(`/hotels/${hotelId}/room-types`)
      .expect(200)
      .expect([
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

  void it('validates hotel UUID and returns 404 for missing hotels or empty room types', async (): Promise<void> => {
    await request(server).get('/hotels/invalid/room-types').expect(400);
    await request(server)
      .get('/hotels/00000000-0000-4000-8000-000000000001/room-types')
      .expect(404);
    await request(server)
      .get('/hotels/19b2d2b7-fb63-4b05-a290-25af17a76529/room-types')
      .expect(404);
  });

  void it('publicly lists hotels in pages of 10 without returning relations', async (): Promise<void> => {
    hotels = [];
    for (let index: number = 11; index >= 1; index -= 1) {
      const hotel: Hotel = new Hotel();
      hotel.id = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      hotel.name = `Hotel ${String(index).padStart(2, '0')}`;
      hotel.description = null;
      hotel.address = '101 phố mẫu';
      hotel.city = 'Hà Nội';
      hotel.phone = '0901234567';
      hotel.status = HotelStatus.ACTIVE;
      hotel.freeCancellationHours = 24;
      hotel.cancellationFeePercent = 30;
      Reflect.set(hotel, 'staffs', [{ passwordHash: 'private' }]);
      hotels.push(hotel);
    }
    const response: request.Response = await request(server)
      .get('/hotels')
      .expect(200);
    const body: unknown = response.body;
    assert.ok(Array.isArray(body));
    assert.equal(body.length, 10);
    assert.deepEqual(body[0], {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Hotel 01',
      description: null,
      address: '101 phố mẫu',
      city: 'Hà Nội',
      phone: '0901234567',
      status: HotelStatus.ACTIVE,
      freeCancellationHours: 24,
      cancellationFeePercent: 30,
    });
    const nextPage: request.Response = await request(server)
      .get('/hotels?page=2')
      .expect(200);
    const nextBody: unknown = nextPage.body;
    assert.ok(Array.isArray(nextBody));
    assert.equal(nextBody.length, 1);
    const nextHotel: unknown = nextBody[0];
    assert.ok(
      typeof nextHotel === 'object' &&
        nextHotel !== null &&
        'name' in nextHotel,
    );
    assert.equal(nextHotel.name, 'Hotel 11');
    await request(server).get('/hotels?page=3').expect(404);
  });

  void it('returns 404 for an empty hotel list and 400 for invalid pages', async (): Promise<void> => {
    hotels = [];
    await request(server).get('/hotels').expect(404);
    for (const page of ['0', '-1', '1.5', 'abc', '9007199254740991']) {
      await request(server).get(`/hotels?page=${page}`).expect(400);
    }
  });

  void it('lets the hotel manager disable and re-enable bookings without modifying existing bookings', async (): Promise<void> => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const previousBookings: string = JSON.stringify(bookings);
    const token: string = sign({ sub: userId });
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = hotelId;
    await request(server)
      .patch(`/hotels/${hotelId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE' })
      .expect(200)
      .expect('Cập nhật thông tin khách sạn thành công');
    assert.equal(hotels[0].status, HotelStatus.INACTIVE);
    assert.equal(JSON.stringify(bookings), previousBookings);

    currentUser.role = Role.CUSTOMER;
    currentUser.hotelId = null;
    await request(server)
      .post('/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send(bookingInput)
      .expect(400);
    assert.equal(bookingWrites.length, 0);

    currentUser.role = Role.MANAGER;
    currentUser.hotelId = hotelId;
    await request(server)
      .patch(`/hotels/${hotelId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'ACTIVE' })
      .expect(200);
    currentUser.role = Role.CUSTOMER;
    currentUser.hotelId = null;
    await request(server)
      .post('/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send(bookingInput)
      .expect(201);
    assert.equal(bookingWrites.length, 1);
  });

  void it('allows admin status updates and returns 404 for a missing hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.ADMIN;
    const token: string = sign({ sub: userId });
    await request(server)
      .patch(`/hotels/${hotels[0].id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE', name: 'Updated name' })
      .expect(200);
    assert.equal(hotels[0].status, HotelStatus.INACTIVE);
    assert.equal(hotels[0].name, 'Updated name');
    await request(server)
      .patch('/hotels/00000000-0000-4000-8000-000000000001/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE' })
      .expect(404);
  });

  void it('requires authentication and denies hotel status updates by unauthorized roles or managers', async (): Promise<void> => {
    const url: string = `/hotels/${hotels[0].id}/status`;
    await request(server).patch(url).send({ status: 'INACTIVE' }).expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.ADMIN });
    for (const role of [Role.CUSTOMER, Role.STAFF]) {
      currentUser.role = role;
      currentUser.hotelId = hotels[0].id;
      await request(server)
        .patch(url)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'INACTIVE' })
        .expect(403);
    }
    currentUser.role = Role.MANAGER;
    for (const hotelId of [null, '00000000-0000-4000-8000-000000000001']) {
      currentUser.hotelId = hotelId;
      await request(server)
        .patch(url)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'INACTIVE' })
        .expect(403);
    }
    assert.equal(hotels[0].status, HotelStatus.ACTIVE);
  });

  void it('validates hotel status and UUID before changing data', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.ADMIN;
    const token: string = sign({ sub: userId });
    await request(server)
      .patch('/hotels/invalid/status')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'INACTIVE' })
      .expect(400);
    for (const input of [
      {},
      { status: 'CANCEL' },
      { status: null },
      { status: 1 },
      { status: 'inactive' },
    ]) {
      await request(server)
        .patch(`/hotels/${hotels[0].id}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send(input)
        .expect(400);
    }
    assert.equal(hotels[0].status, HotelStatus.ACTIVE);
  });

  void it('allows admins to create an active hotel and returns its generated ID', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.ADMIN;
    const token: string = sign({ sub: userId });
    const previousCount: number = hotels.length;
    await request(server)
      .post('/hotels')
      .set('Authorization', `Bearer ${token}`)
      .send(hotelInput)
      .expect(201)
      .expect({
        id: 'fcdefdd2-ae2b-4acf-b392-3789959b72ef',
        name: hotelInput.name,
        description: null,
        address: hotelInput.address,
        city: hotelInput.city,
        phone: hotelInput.phone,
        status: HotelStatus.ACTIVE,
        freeCancellationHours: hotelInput.freeCancellationHours,
        cancellationFeePercent: hotelInput.cancellationFeePercent,
      });
    assert.equal(hotels.length, previousCount + 1);
    const savedHotel: Hotel = hotels[hotels.length - 1];
    assert.equal(savedHotel.status, HotelStatus.ACTIVE);
    assert.equal(savedHotel.description, null);
    assert.equal(savedHotel.staffs, undefined);
    assert.equal(savedHotel.roomTypes, undefined);
  });

  void it('accepts null or string descriptions and cancellation policy boundaries when creating hotels', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.ADMIN;
    const token: string = sign({ sub: userId });
    for (const description of [null, 'Khách sạn mới']) {
      for (const cancellationFeePercent of [0, 100]) {
        const response: request.Response = await request(server)
          .post('/hotels')
          .set('Authorization', `Bearer ${token}`)
          .send({
            ...hotelInput,
            description,
            freeCancellationHours: 0,
            cancellationFeePercent,
          })
          .expect(201);
        const body: unknown = response.body;
        assert.ok(typeof body === 'object' && body !== null);
        assert.ok('description' in body && body.description === description);
        assert.ok(
          'freeCancellationHours' in body && body.freeCancellationHours === 0,
        );
        assert.ok(
          'cancellationFeePercent' in body &&
            body.cancellationFeePercent === cancellationFeePercent,
        );
      }
    }
  });

  void it('requires an active admin and current database roles to create hotels', async (): Promise<void> => {
    const previousCount: number = hotels.length;
    await request(server).post('/hotels').send(hotelInput).expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.ADMIN });
    for (const role of [Role.CUSTOMER, Role.STAFF, Role.MANAGER]) {
      currentUser.role = role;
      await request(server)
        .post('/hotels')
        .set('Authorization', `Bearer ${token}`)
        .send(hotelInput)
        .expect(403);
    }
    currentUser.role = Role.ADMIN;
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .post('/hotels')
      .set('Authorization', `Bearer ${token}`)
      .send(hotelInput)
      .expect(401);
    assert.equal(hotels.length, previousCount);
  });

  void it('validates hotel fields in order and rejects IDs, status and relations from clients', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.ADMIN;
    const token: string = sign({ sub: userId });
    const previousCount: number = hotels.length;
    const requiredError: request.Response = await request(server)
      .post('/hotels')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...hotelInput, name: 123, phone: ' ' })
      .expect(400);
    const requiredBody: unknown = requiredError.body;
    assert.ok(typeof requiredBody === 'object' && requiredBody !== null);
    assert.ok(
      'message' in requiredBody &&
        requiredBody.message === 'Số điện thoại không được để trống',
    );

    const invalidInputs = [
      {},
      { ...hotelInput, name: ' ' },
      { ...hotelInput, name: 123, address: 'x'.repeat(256) },
      { ...hotelInput, name: 'x'.repeat(151) },
      { ...hotelInput, address: 'x'.repeat(256) },
      { ...hotelInput, city: 'x'.repeat(101) },
      { ...hotelInput, phone: '1'.repeat(16) },
      { ...hotelInput, description: 123 },
      { ...hotelInput, freeCancellationHours: null },
      { ...hotelInput, freeCancellationHours: '6' },
      { ...hotelInput, freeCancellationHours: -1 },
      { ...hotelInput, freeCancellationHours: 1.5 },
      { ...hotelInput, freeCancellationHours: 2147483648 },
      { ...hotelInput, cancellationFeePercent: null },
      { ...hotelInput, cancellationFeePercent: -1 },
      { ...hotelInput, cancellationFeePercent: 101 },
      { ...hotelInput, cancellationFeePercent: 1.5 },
      { ...hotelInput, id: 'fcdefdd2-ae2b-4acf-b392-3789959b72ef' },
      { ...hotelInput, status: HotelStatus.INACTIVE },
      { ...hotelInput, staffs: [] },
      { ...hotelInput, roomTypes: [] },
      { ...hotelInput, reviews: [] },
    ];
    for (const input of invalidInputs) {
      const response: request.Response = await request(server)
        .post('/hotels')
        .set('Authorization', `Bearer ${token}`)
        .send(input)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    assert.equal(hotels.length, previousCount);
  });

  void it('allows admins to create managers using RegisterDto and the selected hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.ADMIN;
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    await request(server)
      .post(`/hotels/${hotelId}/managers`)
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send(staffInput)
      .expect(201)
      .expect('Thêm manager thành công');
    assert.equal(savedUsers.length, 1);
    assert.equal(savedUsers[0].role, Role.MANAGER);
    assert.equal(savedUsers[0].status, UserStatus.ACTIVE);
    assert.equal(savedUsers[0].hotelId, hotelId);
    assert.equal(savedUsers[0].phone, staffInput.phone);
    assert.equal(
      await new PasswordHasher().verify(
        staffInput.password,
        savedUsers[0].passwordHash,
      ),
      true,
    );
  });

  void it('denies manager creation for other roles and stale admin tokens', async (): Promise<void> => {
    const url: string = '/hotels/19b2d2b7-fb63-4b05-a290-25af17a76529/managers';
    await request(server).post(url).send(staffInput).expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.ADMIN });
    for (const role of [Role.MANAGER, Role.STAFF, Role.CUSTOMER]) {
      currentUser.role = role;
      await request(server)
        .post(url)
        .set('Authorization', `Bearer ${token}`)
        .send(staffInput)
        .expect(403);
    }
    currentUser.role = Role.ADMIN;
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .post(url)
      .set('Authorization', `Bearer ${token}`)
      .send(staffInput)
      .expect(401);
    assert.equal(savedUsers.length, 0);
  });

  void it('rejects missing hotels, invalid hotel IDs and invalid manager bodies', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.ADMIN;
    const token: string = sign({ sub: userId });
    await request(server)
      .post('/hotels/302ea142-a4a8-4edb-945a-52130802e27b/managers')
      .set('Authorization', `Bearer ${token}`)
      .send(staffInput)
      .expect(404);
    await request(server)
      .post('/hotels/invalid/managers')
      .set('Authorization', `Bearer ${token}`)
      .send(staffInput)
      .expect(400);
    const invalidInputs = [
      { ...staffInput, fullName: '' },
      { ...staffInput, username: 123 },
      { ...staffInput, password: 'short' },
      { ...staffInput, email: 'invalid' },
      { ...staffInput, role: Role.ADMIN },
      { ...staffInput, status: UserStatus.INACTIVE },
      { ...staffInput, hotelId: userId },
    ];
    for (const input of invalidInputs) {
      await request(server)
        .post('/hotels/19b2d2b7-fb63-4b05-a290-25af17a76529/managers')
        .set('Authorization', `Bearer ${token}`)
        .send(input)
        .expect(400);
    }
    assert.equal(savedUsers.length, 0);
  });

  void it('allows only managers to create staff in their own hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    await request(server)
      .post('/users/staff')
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send(staffInput)
      .expect(201)
      .expect('Thêm staff thành công');
    assert.equal(savedUsers.length, 1);
    assert.equal(savedUsers[0].role, Role.STAFF);
    assert.equal(savedUsers[0].status, UserStatus.ACTIVE);
    assert.equal(savedUsers[0].hotelId, currentUser.hotelId);
    assert.equal(
      await new PasswordHasher().verify(
        staffInput.password,
        savedUsers[0].passwordHash,
      ),
      true,
    );
  });

  void it('denies staff creation for every other role and stale manager token', async (): Promise<void> => {
    await request(server).post('/users/staff').send(staffInput).expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.MANAGER });
    for (const role of [Role.CUSTOMER, Role.STAFF, Role.ADMIN]) {
      currentUser.role = role;
      await request(server)
        .post('/users/staff')
        .set('Authorization', `Bearer ${token}`)
        .send(staffInput)
        .expect(403);
    }
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = null;
    await request(server)
      .post('/users/staff')
      .set('Authorization', `Bearer ${token}`)
      .send(staffInput)
      .expect(403);
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .post('/users/staff')
      .set('Authorization', `Bearer ${token}`)
      .send(staffInput)
      .expect(401);
    assert.equal(savedUsers.length, 0);
  });

  void it('validates staff DTO and rejects client supplied privileges and hotel', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const invalidInputs = [
      { ...staffInput, username: '' },
      { ...staffInput, fullName: 123 },
      { ...staffInput, password: 'short' },
      { ...staffInput, email: 'invalid' },
      { ...staffInput, role: Role.ADMIN },
      { ...staffInput, status: UserStatus.INACTIVE },
      { ...staffInput, hotelId: userId },
      { ...staffInput, passwordHash: 'client-hash' },
    ];
    for (const input of invalidInputs) {
      const response: request.Response = await request(server)
        .post('/users/staff')
        .set('Authorization', `Bearer ${sign({ sub: userId })}`)
        .send(input)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    assert.equal(savedUsers.length, 0);
  });

  void it('updates an owned review without changing the author or hotel', async (): Promise<void> => {
    const review: Review = createReview(
      'ec0da97c-81b9-489b-a021-a836e2d450f3',
      userId,
      'Nội dung cũ',
    );
    reviews = [review];
    await request(server)
      .patch(`/reviews/${review.id}`)
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send({ comment: 'Nội dung mới', starRate: 4 })
      .expect(200)
      .expect('Cập nhật đánh giá thành công');
    assert.equal(review.comment, 'Nội dung mới');
    assert.equal(review.starRate, 4);
    assert.equal(review.userId, userId);
    assert.equal(review.hotelId, '27ab2c50-c5c6-42cf-928a-140143c0d8f2');
    assert.equal(reviews.length, 1);
  });

  void it('rejects unauthenticated edits, missing reviews and another author reviews', async (): Promise<void> => {
    const review: Review = createReview(
      'ec0da97c-81b9-489b-a021-a836e2d450f3',
      'another-user',
      'Nội dung cũ',
    );
    reviews = [review];
    const input = { comment: 'Nội dung mới', starRate: 4 };
    await request(server)
      .patch(`/reviews/${review.id}`)
      .send(input)
      .expect(401);
    const token: string = sign({ sub: userId });
    await request(server)
      .patch('/reviews/00000000-0000-4000-8000-000000000001')
      .set('Authorization', `Bearer ${token}`)
      .send(input)
      .expect(404);
    await request(server)
      .patch(`/reviews/${review.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send(input)
      .expect(403);
    assert.equal(review.comment, 'Nội dung cũ');
    assert.equal(review.starRate, 5);
  });

  void it('validates review edits using the existing required DTO and rejects protected fields', async (): Promise<void> => {
    const review: Review = createReview(
      'ec0da97c-81b9-489b-a021-a836e2d450f3',
      userId,
      'Nội dung cũ',
    );
    reviews = [review];
    const token: string = sign({ sub: userId });
    const input = { comment: 'Nội dung mới', starRate: 4 };
    await request(server)
      .patch('/reviews/invalid')
      .set('Authorization', `Bearer ${token}`)
      .send(input)
      .expect(400);
    const invalidInputs = [
      {},
      { comment: input.comment },
      { starRate: input.starRate },
      { ...input, comment: '   ' },
      { ...input, comment: 123 },
      { ...input, starRate: '4' },
      { ...input, starRate: 1.5 },
      { ...input, starRate: 0 },
      { ...input, starRate: 6 },
      { ...input, userId: 'another-user' },
      { ...input, hotelId: 'another-hotel' },
    ];
    for (const invalidInput of invalidInputs) {
      const response: request.Response = await request(server)
        .patch(`/reviews/${review.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send(invalidInput)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    assert.equal(review.comment, 'Nội dung cũ');
    assert.equal(review.starRate, 5);
  });

  void it('allows all four active roles to write reviews and edit only their own reviews', async (): Promise<void> => {
    assert.ok(currentUser);
    const token: string = sign({ sub: userId });
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    for (const role of [Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN]) {
      currentUser.role = role;
      reviews = [];
      await request(server)
        .post(`/reviews/hotel/${hotelId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ comment: 'Bài mới', starRate: 4 })
        .expect(201);
      assert.equal(reviews.length, 1);
      assert.equal(reviews[0].userId, userId);
      const owned: Review = createReview(
        'ec0da97c-81b9-489b-a021-a836e2d450f3',
        userId,
        'Bài của tôi',
      );
      const foreign: Review = createReview(
        '6646bca9-15c2-4279-b68f-a44016b80de8',
        'another-user',
        'Bài của người khác',
      );
      reviews = [owned, foreign];
      await request(server)
        .patch(`/reviews/${owned.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ comment: 'Đã sửa', starRate: 3 })
        .expect(200);
      assert.equal(owned.comment, 'Đã sửa');
      await request(server)
        .patch(`/reviews/${foreign.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ comment: 'Không được sửa', starRate: 1 })
        .expect(403);
      assert.equal(foreign.comment, 'Bài của người khác');
      const response: request.Response = await request(server)
        .get('/reviews/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body: unknown = response.body;
      assert.ok(Array.isArray(body));
      assert.equal(body.length, 1);
      assert.ok(!JSON.stringify(body).includes('Bài của người khác'));
    }
  });

  void describe('Admin user status and manager staff status', (): void => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const otherHotelId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    const targetId: string = '00000000-0000-4000-8000-000000000001';

    function createTarget(role: Role, hotel: string | null): User {
      const user: User = new User();
      user.id = targetId;
      user.username = 'targetuser';
      user.fullName = 'Tài khoản được quản lý';
      user.email = 'target@example.com';
      user.phone = null;
      user.passwordHash = fixture.passwordHash;
      user.role = role;
      user.hotelId = hotel;
      user.status = UserStatus.ACTIVE;
      listedUsers = [user];
      return user;
    }

    void it('lets admins deactivate and reactivate users of every role without changing other fields', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.ADMIN;
      const token: string = sign({ sub: userId, role: Role.CUSTOMER });
      for (const role of Object.values(Role)) {
        const target: User = createTarget(role, otherHotelId);
        for (const status of [UserStatus.INACTIVE, UserStatus.ACTIVE]) {
          await request(server)
            .patch(`/users/${targetId}/status`)
            .set('Authorization', `Bearer ${token}`)
            .send({ status })
            .expect(200)
            .expect('Cập nhật trạng thái tài khoản thành công');
          assert.equal(target.status, status);
          assert.equal(target.role, role);
          assert.equal(target.hotelId, otherHotelId);
          assert.equal(target.passwordHash, fixture.passwordHash);
          assert.equal(target.email, 'target@example.com');
        }
      }
      assert.equal(userStatusWrites, 8);
    });

    void it('lets managers change only their staff using current database hotel and role', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.MANAGER;
      currentUser.hotelId = hotelId;
      const target: User = createTarget(Role.STAFF, hotelId);
      const token: string = sign({
        sub: userId,
        role: Role.ADMIN,
        hotelId: otherHotelId,
      });
      for (const status of [UserStatus.INACTIVE, UserStatus.ACTIVE]) {
        await request(server)
          .patch(`/users/staff/${targetId}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status })
          .expect(200);
        assert.equal(target.status, status);
        assert.equal(target.role, Role.STAFF);
        assert.equal(target.hotelId, hotelId);
      }
      assert.equal(userStatusWrites, 2);
      currentUser.hotelId = otherHotelId;
      await request(server)
        .patch(`/users/staff/${targetId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: UserStatus.INACTIVE })
        .expect(404);
      assert.equal(target.status, UserStatus.ACTIVE);
      assert.equal(userStatusWrites, 2);
    });

    void it('does not let managers change foreign staff, unassigned staff, other roles or themselves', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.MANAGER;
      currentUser.hotelId = hotelId;
      const token: string = sign({ sub: userId });
      const targets: User[] = [];
      targets.push(createTarget(Role.STAFF, otherHotelId));
      targets.push(createTarget(Role.STAFF, null));
      for (const role of [Role.CUSTOMER, Role.MANAGER, Role.ADMIN]) {
        targets.push(createTarget(role, hotelId));
      }
      for (const target of targets) {
        listedUsers = [target];
        await request(server)
          .patch(`/users/staff/${targetId}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: UserStatus.INACTIVE })
          .expect(404);
        assert.equal(target.status, UserStatus.ACTIVE);
      }
      await request(server)
        .patch(`/users/staff/${userId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: UserStatus.INACTIVE })
        .expect(404);
      assert.equal(currentUser.status, UserStatus.ACTIVE);
      assert.equal(userStatusWrites, 0);
    });

    void it('requires authentication and the separate role for each endpoint', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.hotelId = hotelId;
      createTarget(Role.STAFF, hotelId);
      const token: string = sign({ sub: userId, role: Role.ADMIN });
      for (const requiredRole of [Role.ADMIN, Role.MANAGER]) {
        let url: string = `/users/${targetId}/status`;
        if (requiredRole === Role.MANAGER) {
          url = `/users/staff/${targetId}/status`;
        }
        await request(server)
          .patch(url)
          .send({ status: UserStatus.INACTIVE })
          .expect(401);
        for (const role of Object.values(Role)) {
          if (role === requiredRole) {
            continue;
          }
          currentUser.role = role;
          await request(server)
            .patch(url)
            .set('Authorization', `Bearer ${token}`)
            .send({ status: UserStatus.INACTIVE })
            .expect(403);
        }
      }
      currentUser.role = Role.MANAGER;
      currentUser.hotelId = null;
      await request(server)
        .patch(`/users/staff/${targetId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: UserStatus.INACTIVE })
        .expect(403);
      assert.equal(userStatusWrites, 0);
    });

    void it('validates UUID and status and rejects client-supplied account fields on both endpoints', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.hotelId = hotelId;
      const target: User = createTarget(Role.STAFF, hotelId);
      const token: string = sign({ sub: userId });
      const invalidBodies: object[] = [
        {},
        { status: null },
        { status: '' },
        { status: ' ' },
        { status: 1 },
        { status: 'inactive' },
        { status: 'DISABLED' },
        { status: ['INACTIVE'] },
        { status: UserStatus.INACTIVE, role: Role.ADMIN },
        { status: UserStatus.INACTIVE, hotelId: otherHotelId },
        { status: UserStatus.INACTIVE, id: userId },
        { status: UserStatus.INACTIVE, passwordHash: 'injected-hash' },
        { status: UserStatus.INACTIVE, fullName: 'Injected name' },
        { status: UserStatus.INACTIVE, email: 'injected@example.com' },
      ];
      for (const role of [Role.ADMIN, Role.MANAGER]) {
        currentUser.role = role;
        let prefix: string = '/users';
        if (role === Role.MANAGER) {
          prefix = '/users/staff';
        }
        await request(server)
          .patch(`${prefix}/invalid/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: UserStatus.INACTIVE })
          .expect(400);
        for (const body of invalidBodies) {
          const response: request.Response = await request(server)
            .patch(`${prefix}/${targetId}/status`)
            .set('Authorization', `Bearer ${token}`)
            .send(body)
            .expect(400);
          const result: unknown = response.body;
          assert.ok(typeof result === 'object' && result !== null);
          assert.ok('message' in result && typeof result.message === 'string');
        }
      }
      assert.equal(target.status, UserStatus.ACTIVE);
      assert.equal(userStatusWrites, 0);
    });

    void it('returns 404 for missing targets on both endpoints', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.hotelId = hotelId;
      const token: string = sign({ sub: userId });
      for (const role of [Role.ADMIN, Role.MANAGER]) {
        currentUser.role = role;
        let prefix: string = '/users';
        if (role === Role.MANAGER) {
          prefix = '/users/staff';
        }
        await request(server)
          .patch(`${prefix}/${targetId}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: UserStatus.INACTIVE })
          .expect(404);
      }
      assert.equal(userStatusWrites, 0);
    });

    void it('rejects inactive or deleted callers before changing account status', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.ADMIN;
      const target: User = createTarget(Role.STAFF, hotelId);
      const token: string = sign({ sub: userId });
      currentUser.status = UserStatus.INACTIVE;
      for (const prefix of ['/users', '/users/staff']) {
        await request(server)
          .patch(`${prefix}/${targetId}/status`)
          .set('Authorization', `Bearer ${token}`)
          .send({ status: UserStatus.INACTIVE })
          .expect(401);
      }
      currentUser = null;
      await request(server)
        .patch(`/users/${targetId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: UserStatus.INACTIVE })
        .expect(401);
      assert.equal(target.status, UserStatus.ACTIVE);
      assert.equal(userStatusWrites, 0);
    });

    void it('blocks login and an existing token immediately after deactivation', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.MANAGER;
      currentUser.hotelId = hotelId;
      const target: User = createTarget(Role.STAFF, hotelId);
      const staffToken: string = sign({ sub: targetId });
      await request(server)
        .patch(`/users/staff/${targetId}/status`)
        .set('Authorization', `Bearer ${sign({ sub: userId })}`)
        .send({ status: UserStatus.INACTIVE })
        .expect(200);
      currentUser = target;
      await request(server)
        .get('/users/me')
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(401);
      await request(server)
        .post('/auth/login')
        .send({ username: target.username, password })
        .expect(403);
      assert.equal(userStatusWrites, 1);
    });
  });

  void describe('Manager staff list and admin user list', (): void => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const otherHotelId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';

    function createListedUser(
      index: number,
      role: Role,
      hotel: string | null,
      status: UserStatus = UserStatus.ACTIVE,
    ): User {
      const user: User = new User();
      user.id = `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
      user.username = `user-${String(index).padStart(3, '0')}`;
      user.fullName = `Người dùng ${index}`;
      user.email = `user-${index}@example.com`;
      user.phone = null;
      user.role = role;
      user.status = status;
      user.hotelId = hotel;
      user.passwordHash = 'private-hash';
      return user;
    }

    function readUserPage(body: unknown): { users: unknown[]; total: number } {
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('users' in body && Array.isArray(body.users));
      assert.ok('total' in body && typeof body.total === 'number');
      return { users: body.users, total: body.total };
    }

    beforeEach((): void => {
      assert.ok(currentUser);
      currentUser.role = Role.MANAGER;
      currentUser.hotelId = hotelId;
      // Đảo thứ tự đầu vào để xác nhận phân trang có thứ tự ổn định.
      listedUsers = [];
      for (let index: number = 12; index >= 1; index -= 1) {
        const status: UserStatus =
          index % 2 === 0 ? UserStatus.INACTIVE : UserStatus.ACTIVE;
        listedUsers.push(createListedUser(index, Role.STAFF, hotelId, status));
      }
      listedUsers.push(createListedUser(13, Role.STAFF, otherHotelId));
      listedUsers.push(createListedUser(14, Role.MANAGER, hotelId));
      listedUsers.push(createListedUser(15, Role.CUSTOMER, null));
      listedUsers.push(createListedUser(16, Role.ADMIN, null));
    });

    void it('returns only staff of the manager hotel, with stable pages and full total and no secrets', async (): Promise<void> => {
      const token: string = sign({ sub: userId });
      const first: request.Response = await request(server)
        .get('/users/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const firstPage = readUserPage(first.body);
      assert.equal(firstPage.total, 12);
      assert.equal(firstPage.users.length, 10);
      for (let index: number = 0; index < firstPage.users.length; index += 1) {
        const user: unknown = firstPage.users[index];
        assert.ok(typeof user === 'object' && user !== null);
        assert.ok('role' in user && user.role === Role.STAFF);
        assert.ok('hotelId' in user && user.hotelId === hotelId);
        assert.ok(
          'username' in user &&
            user.username === `user-${String(index + 1).padStart(3, '0')}`,
        );
        assert.deepEqual(
          Object.keys(user).sort(),
          [
            'id',
            'username',
            'fullName',
            'email',
            'phone',
            'role',
            'status',
            'hotelId',
          ].sort(),
        );
      }
      const second: request.Response = await request(server)
        .get('/users/staff?page=2')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const secondPage = readUserPage(second.body);
      assert.equal(secondPage.total, 12);
      assert.equal(secondPage.users.length, 2);
      assert.ok(!JSON.stringify(secondPage.users).includes('private-hash'));
      const pastEnd: request.Response = await request(server)
        .get('/users/staff?page=3')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      assert.deepEqual(pastEnd.body, { users: [], total: 12 });
    });

    void it('rejects manager attempts to supply hotel, role, status or user scope in the query', async (): Promise<void> => {
      const token: string = sign({ sub: userId });
      for (const query of [
        { hotelId: otherHotelId },
        { role: Role.ADMIN },
        { status: UserStatus.ACTIVE },
        { userId: userId },
      ]) {
        await request(server)
          .get('/users/staff')
          .query(query)
          .set('Authorization', `Bearer ${token}`)
          .expect(400);
      }
      assert.equal(userListReads, 0);
    });

    void it('lists every role and hotel for admins and paginates beyond the first ten users', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.ADMIN;
      currentUser.hotelId = null;
      const token: string = sign({ sub: userId });
      const first: request.Response = await request(server)
        .get('/users')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const firstPage = readUserPage(first.body);
      assert.equal(firstPage.total, 16);
      assert.equal(firstPage.users.length, 10);
      const second: request.Response = await request(server)
        .get('/users?page=2')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const secondPage = readUserPage(second.body);
      assert.equal(secondPage.total, 16);
      assert.equal(secondPage.users.length, 6);
      const all: unknown[] = firstPage.users.concat(secondPage.users);
      for (const role of [
        Role.CUSTOMER,
        Role.STAFF,
        Role.MANAGER,
        Role.ADMIN,
      ]) {
        assert.ok(
          all.some(
            (user: unknown): boolean =>
              typeof user === 'object' &&
              user !== null &&
              'role' in user &&
              user.role === role,
          ),
        );
      }
      assert.ok(!JSON.stringify(all).includes('password'));
      const pastEnd: request.Response = await request(server)
        .get('/users?page=3')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      assert.deepEqual(pastEnd.body, { users: [], total: 16 });
    });

    void it('combines admin filters with AND and returns matching totals across all pages', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.ADMIN;
      currentUser.hotelId = null;
      const token: string = sign({ sub: userId });
      const filtered: request.Response = await request(server)
        .get('/users')
        .query({ role: Role.STAFF, status: UserStatus.INACTIVE, hotelId })
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const page = readUserPage(filtered.body);
      assert.equal(page.total, 6);
      assert.equal(page.users.length, 6);
      for (const user of page.users) {
        assert.ok(typeof user === 'object' && user !== null);
        assert.ok('role' in user && user.role === Role.STAFF);
        assert.ok('status' in user && user.status === UserStatus.INACTIVE);
        assert.ok('hotelId' in user && user.hotelId === hotelId);
      }
      const hotelOnly: request.Response = await request(server)
        .get('/users')
        .query({ hotelId })
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      assert.equal(readUserPage(hotelOnly.body).total, 13);
      for (const role of [Role.CUSTOMER, Role.MANAGER, Role.ADMIN]) {
        const byRole: request.Response = await request(server)
          .get('/users')
          .query({ role })
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        assert.equal(readUserPage(byRole.body).total, 1);
      }
      const empty: request.Response = await request(server)
        .get('/users')
        .query({ role: Role.ADMIN, hotelId })
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      assert.deepEqual(empty.body, { users: [], total: 0 });
    });

    void it('requires authentication and denies roles outside each endpoint policy', async (): Promise<void> => {
      await request(server).get('/users').expect(401);
      await request(server).get('/users/staff').expect(401);
      assert.ok(currentUser);
      const token: string = sign({ sub: userId });
      for (const role of [Role.CUSTOMER, Role.STAFF, Role.ADMIN]) {
        currentUser.role = role;
        await request(server)
          .get('/users/staff')
          .set('Authorization', `Bearer ${token}`)
          .expect(403);
      }
      for (const role of [Role.CUSTOMER, Role.STAFF, Role.MANAGER]) {
        currentUser.role = role;
        await request(server)
          .get('/users')
          .set('Authorization', `Bearer ${token}`)
          .expect(403);
      }
      currentUser.hotelId = null;
      await request(server)
        .get('/users/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      assert.equal(userListReads, 0);
    });

    void it('uses current database role and hotel assignment instead of stale JWT claims', async (): Promise<void> => {
      assert.ok(currentUser);
      const staleAdmin: string = sign({
        sub: userId,
        role: Role.ADMIN,
        hotelId,
      });
      await request(server)
        .get('/users')
        .set('Authorization', `Bearer ${staleAdmin}`)
        .expect(403);
      currentUser.hotelId = otherHotelId;
      const response: request.Response = await request(server)
        .get('/users/staff')
        .set('Authorization', `Bearer ${staleAdmin}`)
        .expect(200);
      const page = readUserPage(response.body);
      assert.equal(page.total, 1);
      const user: unknown = page.users[0];
      assert.ok(
        typeof user === 'object' &&
          user !== null &&
          'hotelId' in user &&
          user.hotelId === otherHotelId,
      );
    });

    void it('rejects inactive or deleted principals before user list queries', async (): Promise<void> => {
      assert.ok(currentUser);
      const token: string = sign({ sub: userId });
      currentUser.status = UserStatus.INACTIVE;
      await request(server)
        .get('/users/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      await request(server)
        .get('/users')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      currentUser = null;
      await request(server)
        .get('/users/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
      assert.equal(userListReads, 0);
    });

    void it('validates page values for both lists and returns one validation message', async (): Promise<void> => {
      assert.ok(currentUser);
      const token: string = sign({ sub: userId });
      for (const url of ['/users/staff', '/users']) {
        currentUser.role = url === '/users' ? Role.ADMIN : Role.MANAGER;
        for (const page of [
          '0',
          '-1',
          '1.5',
          'abc',
          '',
          '01',
          '1e2',
          '9007199254740991',
        ]) {
          const response: request.Response = await request(server)
            .get(url)
            .query({ page })
            .set('Authorization', `Bearer ${token}`)
            .expect(400);
          const body: unknown = response.body;
          assert.ok(
            typeof body === 'object' &&
              body !== null &&
              'message' in body &&
              typeof body.message === 'string',
          );
        }
      }
      assert.equal(userListReads, 0);
    });

    void it('rejects invalid admin filters and unsupported query fields before querying', async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.ADMIN;
      const token: string = sign({ sub: userId });
      for (const query of [
        { role: 'ROOT' },
        { role: '' },
        { status: 'DISABLED' },
        { status: '' },
        { hotelId: 'not-a-uuid' },
        { hotelId: '' },
        { limit: '100' },
        { passwordHash: 'private' },
        { page: ['1', '2'] },
      ]) {
        const response: request.Response = await request(server)
          .get('/users')
          .query(query)
          .set('Authorization', `Bearer ${token}`)
          .expect(400);
        const body: unknown = response.body;
        assert.ok(
          typeof body === 'object' &&
            body !== null &&
            'message' in body &&
            typeof body.message === 'string',
        );
      }
      assert.equal(userListReads, 0);
    });

    void it('returns an empty staff page successfully and leaves the profile route unchanged', async (): Promise<void> => {
      listedUsers = [];
      const token: string = sign({ sub: userId });
      await request(server)
        .get('/users/staff')
        .set('Authorization', `Bearer ${token}`)
        .expect(200)
        .expect({ users: [], total: 0 });
      const profile: request.Response = await request(server)
        .get('/users/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body: unknown = profile.body;
      assert.ok(
        typeof body === 'object' &&
          body !== null &&
          'id' in body &&
          body.id === userId &&
          !('users' in body),
      );
    });
  });

  void it('creates a review with the hotel from the URL and the author from context', async (): Promise<void> => {
    reviews = [];
    await request(server)
      .post('/reviews/hotel/19b2d2b7-fb63-4b05-a290-25af17a76529')
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send({ comment: 'Phòng sạch', starRate: 5 })
      .expect(201)
      .expect('Tạo đánh giá thành công');
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].userId, userId);
    assert.equal(reviews[0].hotelId, '19b2d2b7-fb63-4b05-a290-25af17a76529');
    assert.equal(reviews[0].comment, 'Phòng sạch');
    assert.equal(reviews[0].starRate, 5);
  });

  void it('requires an active signed-in author and an existing hotel for new reviews', async (): Promise<void> => {
    reviews = [];
    const input: { comment: string; starRate: number } = {
      comment: 'Phòng sạch',
      starRate: 5,
    };
    await request(server)
      .post('/reviews/hotel/19b2d2b7-fb63-4b05-a290-25af17a76529')
      .send(input)
      .expect(401);
    const token: string = sign({ sub: userId });
    await request(server)
      .post('/reviews/hotel/00000000-0000-4000-8000-000000000001')
      .set('Authorization', `Bearer ${token}`)
      .send(input)
      .expect(404);
    assert.ok(currentUser);
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .post('/reviews/hotel/19b2d2b7-fb63-4b05-a290-25af17a76529')
      .set('Authorization', `Bearer ${token}`)
      .send(input)
      .expect(401);
    assert.equal(reviews.length, 0);
  });

  void it('validates review input and rejects client supplied identity fields', async (): Promise<void> => {
    reviews = [];
    const token: string = sign({ sub: userId });
    const input = { comment: 'Phòng sạch', starRate: 5 };
    await request(server)
      .post('/reviews/hotel/invalid')
      .set('Authorization', `Bearer ${token}`)
      .send(input)
      .expect(400);
    const invalidInputs = [
      {},
      { ...input, comment: '' },
      { ...input, comment: '   ' },
      { ...input, comment: 123 },
      { comment: input.comment },
      { ...input, starRate: '5' },
      { ...input, starRate: 1.5 },
      { ...input, starRate: 0 },
      { ...input, starRate: 6 },
      { ...input, userId: 'another-user' },
      { ...input, hotelId: 'another-hotel' },
    ];
    for (const invalidInput of invalidInputs) {
      const response: request.Response = await request(server)
        .post('/reviews/hotel/19b2d2b7-fb63-4b05-a290-25af17a76529')
        .set('Authorization', `Bearer ${token}`)
        .send(invalidInput)
        .expect(400);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('message' in body && typeof body.message === 'string');
    }
    assert.equal(reviews.length, 0);
  });

  void it('publicly lists only the selected hotel reviews in pages of 10', async (): Promise<void> => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    reviews = [];
    for (let index: number = 1; index <= 11; index += 1) {
      const review: Review = createReview(
        `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        userId,
        `Review ${index}`,
      );
      review.hotelId = hotelId;
      reviews.push(review);
    }
    reviews.push(
      createReview(
        'ffffffff-ffff-4fff-8fff-ffffffffffff',
        userId,
        'Other hotel',
      ),
    );

    const firstPage: request.Response = await request(server)
      .get(`/reviews/hotel/${hotelId}`)
      .expect(200);
    const firstBody: unknown = firstPage.body;
    assert.ok(Array.isArray(firstBody));
    assert.equal(firstBody.length, 10);
    assert.deepEqual(firstBody[0], {
      id: '00000000-0000-4000-8000-000000000011',
      hotelId: hotelId,
      hotelName: 'The Aurora Hotel',
      reviewerName: 'Test Customer',
      comment: 'Review 11',
      starRate: 5,
    });

    await request(server)
      .get(`/reviews/hotel/${hotelId}?page=2`)
      .expect(200)
      .expect([
        {
          hotelId: hotelId,
          hotelName: 'The Aurora Hotel',
          reviewerName: 'Test Customer',
          comment: 'Review 1',
          starRate: 5,
          id: '00000000-0000-4000-8000-000000000001',
        },
      ]);
    await request(server).get(`/reviews/hotel/${hotelId}?page=3`).expect(404);
  });

  void it('returns 404 for missing hotels and hotels without reviews', async (): Promise<void> => {
    await request(server)
      .get('/reviews/hotel/00000000-0000-4000-8000-000000000001')
      .expect(404);
    reviews = [];
    await request(server)
      .get('/reviews/hotel/19b2d2b7-fb63-4b05-a290-25af17a76529')
      .expect(404);
  });

  void it('rejects invalid hotel IDs and page numbers for public reviews', async (): Promise<void> => {
    await request(server).get('/reviews/hotel/invalid').expect(400);
    for (const page of ['0', '-1', '1.5', 'abc', '9007199254740991']) {
      await request(server)
        .get(`/reviews/hotel/19b2d2b7-fb63-4b05-a290-25af17a76529?page=${page}`)
        .expect(400);
    }
  });

  void it('returns only the current user reviews with review IDs and display names', async (): Promise<void> => {
    await request(server).get('/reviews/me').expect(401);
    const token: string = sign({ sub: userId });
    await request(server)
      .get('/reviews/me?userId=19b2d2b7-fb63-4b05-a290-25af17a76529')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect([
        {
          hotelId: '27ab2c50-c5c6-42cf-928a-140143c0d8f2',
          hotelName: 'The Aurora Hotel',
          reviewerName: 'Test Customer',
          comment: 'Phòng sạch, nhân viên thân thiện',
          starRate: 5,
          id: '302ea142-a4a8-4edb-945a-52130802e27b',
        },
      ]);
  });

  void it('paginates only the current user reviews in pages of 10', async (): Promise<void> => {
    reviews = [
      createReview(
        'ffffffff-ffff-4fff-8fff-ffffffffffff',
        '19b2d2b7-fb63-4b05-a290-25af17a76529',
        'Other author',
      ),
    ];
    for (let index: number = 1; index <= 11; index += 1) {
      const review: Review = createReview(
        `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        userId,
        `Review ${index}`,
      );
      reviews.push(review);
    }

    const token: string = sign({ sub: userId });
    const firstPage: request.Response = await request(server)
      .get('/reviews/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const firstBody: unknown = firstPage.body;
    assert.ok(Array.isArray(firstBody));
    assert.equal(firstBody.length, 10);
    for (let index: number = 0; index < firstBody.length; index += 1) {
      const item: unknown = firstBody[index];
      assert.ok(typeof item === 'object' && item !== null);
      assert.ok('id' in item);
      assert.equal(
        item.id,
        `00000000-0000-4000-8000-${String(11 - index).padStart(12, '0')}`,
      );
    }

    const secondPage: request.Response = await request(server)
      .get('/reviews/me?page=2')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const secondBody: unknown = secondPage.body;
    assert.ok(Array.isArray(secondBody));
    assert.equal(secondBody.length, 1);
    assert.deepEqual(secondBody[0], {
      id: '00000000-0000-4000-8000-000000000001',
      hotelId: '27ab2c50-c5c6-42cf-928a-140143c0d8f2',
      hotelName: 'The Aurora Hotel',
      reviewerName: 'Test Customer',
      comment: 'Review 1',
      starRate: 5,
    });
    await request(server)
      .get('/reviews/me?page=3')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  void it('rejects invalid pages on current user booking and review lists', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    for (const endpoint of ['/bookings/me', '/reviews/me']) {
      for (const page of ['0', '-1', '1.5', 'abc', '9007199254740991']) {
        const response: request.Response = await request(server)
          .get(`${endpoint}?page=${page}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(400);
        const body: unknown = response.body;
        assert.ok(typeof body === 'object' && body !== null);
        assert.ok('message' in body && typeof body.message === 'string');
      }
    }
  });

  void it('returns 404 when only another user has reviews', async (): Promise<void> => {
    reviews = [
      createReview(
        '6646bca9-15c2-4279-b68f-a44016b80de8',
        '19b2d2b7-fb63-4b05-a290-25af17a76529',
        'Đánh giá của người khác',
      ),
    ];
    const token: string = sign({ sub: userId });
    const response: request.Response = await request(server)
      .get('/reviews/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null);
    assert.ok(
      'message' in body &&
        body.message === 'Không có đánh giá nào của bạn ở trang này',
    );
    assert.ok('path' in body && body.path === '/reviews/me');
  });

  void describe('Hotel bookings with filters and totals', (): void => {
    const url: string = '/bookings/hotel';
    const query = {
      start: '2020-11-01T00:00:00Z',
      end: '2020-12-01T00:00:00Z',
      status: BookingStatus.PENDING,
    };

    beforeEach((): void => {
      assert.ok(currentUser);
      currentUser.role = Role.STAFF;
      currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
      bookings = [];
    });

    void it('returns filtered pages and a full total by createdAt with date boundaries and hotel isolation', async (): Promise<void> => {
      for (let index: number = 0; index < 11; index += 1) {
        bookings.push(
          createBooking(
            'booking-' + index,
            userId,
            new Date(Date.UTC(2020, 10, 1, 0, index)).toISOString(),
          ),
        );
      }
      bookings.push(
        createBooking('before-start', userId, '2020-10-31T23:59:59.999Z'),
      );
      bookings.push(createBooking('at-end', userId, query.end));
      const otherHotel: Booking = createBooking(
        'other-hotel',
        userId,
        query.start,
      );
      otherHotel.room.roomType.hotelId = '00000000-0000-4000-8000-000000000088';
      bookings.push(otherHotel);
      const otherStatus: Booking = createBooking(
        'other-status',
        userId,
        query.start,
      );
      otherStatus.status = BookingStatus.CANCEL;
      bookings.push(otherStatus);
      const token: string = sign({ sub: userId });
      const response: request.Response = await request(server)
        .get(url)
        .set('Authorization', 'Bearer ' + token)
        .query(query)
        .expect(200);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('total' in body && body.total === 11);
      assert.ok('bookings' in body && Array.isArray(body.bookings));
      assert.equal(body.bookings.length, 10);
      for (const item of body.bookings) {
        const booking: unknown = item;
        assert.ok(typeof booking === 'object' && booking !== null);
        assert.ok('id' in booking && typeof booking.id === 'string');
        assert.ok(booking.id.startsWith('booking-'));
        assert.ok(
          'status' in booking && booking.status === BookingStatus.PENDING,
        );
        assert.ok(
          'userName' in booking && booking.userName === 'Test Customer',
        );
        assert.ok('roomName' in booking && booking.roomName === '101');
        assert.ok(
          'roomTypeName' in booking && booking.roomTypeName === 'Aurora Deluxe',
        );
        assert.ok(
          !('user' in booking) &&
            !('room' in booking) &&
            !('passwordHash' in booking),
        );
      }
      const first: unknown = body.bookings[0];
      assert.ok(typeof first === 'object' && first !== null && 'id' in first);
      assert.equal(first.id, 'booking-10');
      const secondPage: request.Response = await request(server)
        .get(url)
        .set('Authorization', 'Bearer ' + token)
        .query({ ...query, page: '2' })
        .expect(200);
      const secondBody: unknown = secondPage.body;
      assert.ok(typeof secondBody === 'object' && secondBody !== null);
      assert.ok('total' in secondBody && secondBody.total === 11);
      assert.ok('bookings' in secondBody && Array.isArray(secondBody.bookings));
      assert.equal(secondBody.bookings.length, 1);
      const oldest: unknown = secondBody.bookings[0];
      assert.ok(
        typeof oldest === 'object' && oldest !== null && 'id' in oldest,
      );
      assert.equal(oldest.id, 'booking-0');
      await request(server)
        .get(url)
        .set('Authorization', 'Bearer ' + token)
        .query({ ...query, page: '3' })
        .expect(200)
        .expect({ bookings: [], total: 11 });
    });

    void it('allows all bookings, status-only filters and date-only filters', async (): Promise<void> => {
      const inside: Booking = createBooking('inside', userId, query.start);
      const cancelled: Booking = createBooking(
        'cancelled',
        userId,
        query.start,
      );
      cancelled.status = BookingStatus.CANCEL;
      const outside: Booking = createBooking(
        'outside',
        userId,
        '2019-01-01T00:00:00Z',
      );
      bookings = [inside, cancelled, outside];
      const token: string = sign({ sub: userId });
      const cases = [
        { filters: {}, total: 3 },
        { filters: { status: BookingStatus.PENDING }, total: 2 },
        { filters: { start: query.start, end: query.end }, total: 2 },
        { filters: query, total: 1 },
      ];
      for (const testCase of cases) {
        const response: request.Response = await request(server)
          .get(url)
          .set('Authorization', 'Bearer ' + token)
          .query(testCase.filters)
          .expect(200);
        const body: unknown = response.body;
        assert.ok(typeof body === 'object' && body !== null);
        assert.ok('total' in body && body.total === testCase.total);
        assert.ok('bookings' in body && Array.isArray(body.bookings));
        assert.equal(body.bookings.length, testCase.total);
      }
    });

    void it('filters each current status and returns an empty list when nothing matches', async (): Promise<void> => {
      for (const status of Object.values(BookingStatus)) {
        const booking: Booking = createBooking(status, userId, query.start);
        booking.status = status;
        booking.cancelledAt = new Date('2099-01-01T00:00:00Z');
        bookings.push(booking);
      }
      const token: string = sign({ sub: userId });
      for (const status of Object.values(BookingStatus)) {
        const response: request.Response = await request(server)
          .get(url)
          .set('Authorization', 'Bearer ' + token)
          .query({ ...query, status: status })
          .expect(200);
        const body: unknown = response.body;
        assert.ok(typeof body === 'object' && body !== null);
        assert.ok('total' in body && body.total === 1);
        assert.ok('bookings' in body && Array.isArray(body.bookings));
        assert.equal(body.bookings.length, 1);
        const booking: unknown = body.bookings[0];
        assert.ok(typeof booking === 'object' && booking !== null);
        assert.ok('status' in booking && booking.status === status);
      }
      bookings = [];
      await request(server)
        .get(url)
        .set('Authorization', 'Bearer ' + token)
        .query(query)
        .expect(200)
        .expect({ bookings: [], total: 0 });
    });

    void it('rejects invalid filters and client supplied scope with one validation message', async (): Promise<void> => {
      const invalidQueries = [
        { start: query.start },
        { end: query.end },
        { ...query, start: ' ' },
        { ...query, end: '' },
        { ...query, status: ' ' },
        { ...query, start: 'invalid' },
        { ...query, end: 'invalid' },
        { ...query, start: '2020-02-30T00:00:00Z' },
        { ...query, start: '2020-11-01T00:00:00' },
        { ...query, end: '2020-12-01T00:00:00' },
        { ...query, end: query.start },
        { ...query, start: query.end, end: query.start },
        { ...query, status: 'REJECTED' },
        { ...query, status: ['PENDING', 'CANCEL'] },
        { ...query, hotelId: '00000000-0000-4000-8000-000000000088' },
        { ...query, userId: userId },
        { ...query, page: '0' },
      ];
      const token: string = sign({ sub: userId });
      for (const input of invalidQueries) {
        const response: request.Response = await request(server)
          .get(url)
          .set('Authorization', 'Bearer ' + token)
          .query(input)
          .expect(400);
        const body: unknown = response.body;
        assert.ok(typeof body === 'object' && body !== null);
        assert.ok('message' in body && typeof body.message === 'string');
      }
    });

    void it('treats timezone offsets as the same creation date range', async (): Promise<void> => {
      bookings.push(createBooking('start', userId, query.start));
      const response: request.Response = await request(server)
        .get(url)
        .set('Authorization', 'Bearer ' + sign({ sub: userId }))
        .query({
          start: '2020-11-01T07:00:00+07:00',
          end: '2020-12-01T07:00:00+07:00',
          status: query.status,
        })
        .expect(200);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('total' in body && body.total === 1);
      assert.ok('bookings' in body && Array.isArray(body.bookings));
      assert.equal(body.bookings.length, 1);
    });

    void it('removes the separate statistics endpoint', async (): Promise<void> => {
      await request(server)
        .get('/bookings/statistics')
        .set('Authorization', 'Bearer ' + sign({ sub: userId }))
        .expect(404);
    });
  });

  void it('protects booking reports using current roles and manager hotel scope', async (): Promise<void> => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const otherHotelId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    const url: string = '/reports/bookings';
    await request(server).get(url).expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.ADMIN });
    for (const role of [Role.CUSTOMER, Role.STAFF]) {
      currentUser.role = role;
      currentUser.hotelId = hotelId;
      await request(server)
        .get(url)
        .query({ hotelId })
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    }
    currentUser.role = Role.ADMIN;
    await request(server)
      .get(url)
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    await request(server)
      .get(url)
      .query({ hotelId: 'invalid' })
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    await request(server)
      .get(url)
      .query({ hotelId, status: 'INVALID' })
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = hotelId;
    await request(server)
      .get(url)
      .query({ hotelId: otherHotelId })
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    currentUser.hotelId = null;
    await request(server)
      .get(url)
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .get(url)
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  void it('protects hotel booking lists using current staff roles and hotel assignments', async (): Promise<void> => {
    await request(server).get('/bookings/hotel').expect(401);
    assert.ok(currentUser);
    const token: string = sign({ sub: userId, role: Role.STAFF });
    for (const role of [Role.CUSTOMER, Role.MANAGER, Role.ADMIN]) {
      currentUser.role = role;
      currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
      await request(server)
        .get('/bookings/hotel')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    }
    currentUser.role = Role.STAFF;
    currentUser.hotelId = null;
    await request(server)
      .get('/bookings/hotel')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .get('/bookings/hotel')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  void describe('Partial updates', (): void => {
    const hotelId: string = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const roomId: string = '27ab2c50-c5c6-42cf-928a-140143c0d8f2';
    const hotelUrl: string = `/hotels/${hotelId}/status`;
    const roomUrl: string = `/rooms/${roomId}/status`;
    const roomTypeUrl: string = `/room-types/${hotelId}`;
    let room: Room;
    let roomType: RoomType;

    beforeEach(async (): Promise<void> => {
      assert.ok(currentUser);
      currentUser.role = Role.MANAGER;
      currentUser.hotelId = hotelId;
      const selectedRoom: Room | null = await bookingManager
        .getRepository(Room)
        .findOne({ where: { id: roomId } });
      const selectedType: RoomType | null = await bookingManager
        .getRepository(RoomType)
        .findOne({ where: { id: hotelId } });
      assert.ok(selectedRoom);
      assert.ok(selectedType);
      room = selectedRoom;
      roomType = selectedType;
      roomType.name = 'Original Deluxe';
      roomTypes.push(roomType);
      roomRecords.push(room);
      hotels[0].name = 'Original Hotel';
      hotels[0].city = 'Original City';
    });

    void it('partially updates hotel information with null descriptions and zero policy values', async (): Promise<void> => {
      const token: string = sign({ sub: userId });
      await request(server)
        .patch(hotelUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Updated Hotel',
          description: null,
          freeCancellationHours: 0,
          cancellationFeePercent: 0,
        })
        .expect(200);
      assert.equal(hotels[0].name, 'Updated Hotel');
      assert.equal(hotels[0].description, null);
      assert.equal(hotels[0].freeCancellationHours, 0);
      assert.equal(hotels[0].cancellationFeePercent, 0);
      assert.equal(hotels[0].city, 'Original City');
      assert.equal(hotels[0].status, HotelStatus.ACTIVE);
    });

    void it('updates room names and status through the existing endpoint and rejects duplicate names atomically', async (): Promise<void> => {
      const token: string = sign({ sub: userId });
      await request(server)
        .patch(roomUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: ' 202 ', status: RoomStatus.INACTIVE })
        .expect(200);
      assert.equal(room.name, '202');
      assert.equal(room.status, RoomStatus.INACTIVE);
      assert.equal(room.roomTypeId, roomType.id);
      const otherRoom: Room = new Room();
      otherRoom.id = '00000000-0000-4000-8000-000000000088';
      otherRoom.roomTypeId = roomType.id;
      otherRoom.name = '303';
      roomRecords.push(otherRoom);
      await request(server)
        .patch(roomUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '303', status: RoomStatus.ACTIVE })
        .expect(409);
      assert.equal(room.name, '202');
      assert.equal(room.status, RoomStatus.INACTIVE);
    });

    void it('updates room type activity and prices for new bookings while preserving existing prices', async (): Promise<void> => {
      const token: string = sign({ sub: userId });
      const originalPrice: number = bookings[0].totalPrice;
      await request(server)
        .patch(roomTypeUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Updated Deluxe',
          description: null,
          capacity: 3,
          pricePerHour: 0,
          isActive: false,
        })
        .expect(200);
      assert.equal(roomType.name, 'Updated Deluxe');
      assert.equal(roomType.description, null);
      assert.equal(roomType.capacity, 3);
      assert.equal(roomType.pricePerHour, 0);
      assert.equal(roomType.isActive, false);
      assert.equal(bookings[0].totalPrice, originalPrice);
      assert.ok(currentUser);
      currentUser.role = Role.CUSTOMER;
      currentUser.hotelId = null;
      await request(server)
        .post('/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send(bookingInput)
        .expect(400);
      currentUser.role = Role.MANAGER;
      currentUser.hotelId = hotelId;
      await request(server)
        .patch(roomTypeUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({ pricePerHour: 120000, isActive: true })
        .expect(200);
      assert.equal(roomType.capacity, 3);
      currentUser.role = Role.CUSTOMER;
      currentUser.hotelId = null;
      await request(server)
        .post('/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send(bookingInput)
        .expect(201);
      assert.equal(bookingWrites[0].totalPrice, 240000);
      assert.equal(bookings[0].totalPrice, originalPrice);
    });

    void it('requires an active manager assigned to the room type hotel', async (): Promise<void> => {
      await request(server)
        .patch(roomTypeUrl)
        .send({ isActive: false })
        .expect(401);
      const token: string = sign({ sub: userId, role: Role.MANAGER });
      assert.ok(currentUser);
      for (const role of [Role.ADMIN, Role.STAFF, Role.CUSTOMER]) {
        currentUser.role = role;
        await request(server)
          .patch(roomTypeUrl)
          .set('Authorization', `Bearer ${token}`)
          .send({ isActive: false })
          .expect(403);
      }
      currentUser.role = Role.MANAGER;
      for (const assignedHotel of [
        null,
        '00000000-0000-4000-8000-000000000088',
      ]) {
        currentUser.hotelId = assignedHotel;
        await request(server)
          .patch(roomTypeUrl)
          .set('Authorization', `Bearer ${token}`)
          .send({ isActive: false })
          .expect(403);
      }
      currentUser.hotelId = hotelId;
      await request(server)
        .patch('/room-types/invalid')
        .set('Authorization', `Bearer ${token}`)
        .send({ isActive: false })
        .expect(400);
      await request(server)
        .patch('/room-types/00000000-0000-4000-8000-000000000099')
        .set('Authorization', `Bearer ${token}`)
        .send({ isActive: false })
        .expect(404);
      currentUser.status = UserStatus.INACTIVE;
      await request(server)
        .patch(roomTypeUrl)
        .set('Authorization', `Bearer ${token}`)
        .send({ isActive: false })
        .expect(401);
      assert.equal(roomType.isActive, true);
    });

    void it('validates optional fields and rejects client identity and relation fields without partial writes', async (): Promise<void> => {
      const cases = [
        {
          url: hotelUrl,
          inputs: [
            {},
            { name: null },
            { name: ' ' },
            { name: 123 },
            { name: 'x'.repeat(151) },
            { description: 123 },
            { address: null },
            { city: '' },
            { phone: 123 },
            { freeCancellationHours: -1 },
            { freeCancellationHours: 1.5 },
            { freeCancellationHours: 2147483648 },
            { cancellationFeePercent: 101 },
            { cancellationFeePercent: null },
            { status: 'CANCEL' },
            { id: hotelId, name: 'Forged' },
          ],
        },
        {
          url: roomUrl,
          inputs: [
            {},
            { name: null },
            { name: ' ' },
            { name: 123 },
            { name: 'x'.repeat(51) },
            { status: null },
            { status: 1 },
            { status: 'CANCEL' },
            { name: 'Forged', roomTypeId: hotelId },
            { id: roomId, status: 'ACTIVE' },
          ],
        },
        {
          url: roomTypeUrl,
          inputs: [
            {},
            { name: null },
            { name: ' ' },
            { name: 'x'.repeat(101) },
            { description: 123 },
            { capacity: 0 },
            { capacity: '3' },
            { capacity: 2147483648 },
            { pricePerHour: -1 },
            { pricePerHour: '100' },
            { pricePerHour: 2147483648 },
            { isActive: null },
            { isActive: 'false' },
            { hotelId: hotelId, name: 'Forged' },
            { rooms: [] },
          ],
        },
      ];
      const token: string = sign({ sub: userId });
      for (const testCase of cases) {
        for (const input of testCase.inputs) {
          const response: request.Response = await request(server)
            .patch(testCase.url)
            .set('Authorization', `Bearer ${token}`)
            .send(input)
            .expect(400);
          const body: unknown = response.body;
          assert.ok(typeof body === 'object' && body !== null);
          assert.ok('message' in body && typeof body.message === 'string');
        }
      }
      assert.equal(hotels[0].name, 'Original Hotel');
      assert.equal(room.name, '101');
      assert.equal(roomType.name, 'Original Deluxe');
      assert.equal(roomType.pricePerHour, 100000);
    });
  });

  void it('validates pages for the staff hotel booking list', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';
    const token: string = sign({ sub: userId });
    for (const page of ['0', '-1', '1.5', 'abc', '9007199254740991']) {
      await request(server)
        .get(`/bookings/hotel?page=${page}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
    }
  });

  void it('returns only the current user bookings and ignores a client supplied userId', async (): Promise<void> => {
    await request(server).get('/bookings/me').expect(401);
    const token: string = sign({ sub: userId });
    const response: request.Response = await request(server)
      .get('/bookings/me?userId=19b2d2b7-fb63-4b05-a290-25af17a76529')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body: unknown = response.body;
    assert.ok(Array.isArray(body));
    assert.equal(body.length, 2);
    for (let index: number = 0; index < body.length; index++) {
      const item: unknown = body[index];
      assert.ok(typeof item === 'object' && item !== null);
      assert.ok('userId' in item && item.userId === userId);
      assert.ok('userName' in item && item.userName === 'Test Customer');
      assert.ok('roomName' in item && item.roomName === '101');
      assert.ok(
        'roomTypeName' in item && item.roomTypeName === 'Aurora Deluxe',
      );
      assert.ok(!('user' in item) && !('room' in item));
      assert.ok(!('passwordHash' in item));
    }
    const first: unknown = body[0];
    assert.ok(typeof first === 'object' && first !== null);
    assert.ok(
      'createdAt' in first && first.createdAt === '2026-11-25T03:00:00.000Z',
    );
  });

  void it('paginates only the current user bookings with stable ordering in pages of 10', async (): Promise<void> => {
    bookings = [
      createBooking(
        'ffffffff-ffff-4fff-8fff-ffffffffffff',
        '19b2d2b7-fb63-4b05-a290-25af17a76529',
        '2026-11-26T03:00:00Z',
      ),
    ];
    for (let index: number = 1; index <= 11; index += 1) {
      const booking: Booking = createBooking(
        `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        userId,
        '2026-11-25T03:00:00Z',
      );
      bookings.push(booking);
    }

    const token: string = sign({ sub: userId });
    const firstPage: request.Response = await request(server)
      .get('/bookings/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const firstBody: unknown = firstPage.body;
    assert.ok(Array.isArray(firstBody));
    assert.equal(firstBody.length, 10);
    for (let index: number = 0; index < firstBody.length; index += 1) {
      const item: unknown = firstBody[index];
      assert.ok(typeof item === 'object' && item !== null);
      assert.ok('id' in item);
      assert.equal(
        item.id,
        `00000000-0000-4000-8000-${String(11 - index).padStart(12, '0')}`,
      );
      assert.ok('userId' in item && item.userId === userId);
    }

    const secondPage: request.Response = await request(server)
      .get('/bookings/me?page=2')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const secondBody: unknown = secondPage.body;
    assert.ok(Array.isArray(secondBody));
    assert.equal(secondBody.length, 1);
    const last: unknown = secondBody[0];
    assert.ok(typeof last === 'object' && last !== null);
    assert.ok(
      'id' in last && last.id === '00000000-0000-4000-8000-000000000001',
    );
    assert.ok('userId' in last && last.userId === userId);
    await request(server)
      .get('/bookings/me?page=3')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  void it('allows all four roles to read and cancel only their owned bookings with hotel identity', async (): Promise<void> => {
    assert.ok(currentUser);
    const token: string = sign({ sub: userId });
    for (const role of [Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN]) {
      currentUser.role = role;
      const owned: Booking = createBooking(
        'ec0da97c-81b9-489b-a021-a836e2d450f3',
        userId,
        '2026-11-25T03:00:00Z',
      );
      const foreign: Booking = createBooking(
        '6646bca9-15c2-4279-b68f-a44016b80de8',
        'another-user',
        '2026-11-25T04:00:00Z',
      );
      bookings = [owned, foreign];
      const response: request.Response = await request(server)
        .get('/bookings/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body: unknown = response.body;
      assert.ok(Array.isArray(body));
      assert.equal(body.length, 1);
      const item: unknown = body[0];
      assert.ok(typeof item === 'object' && item !== null);
      assert.ok(
        'hotelId' in item && item.hotelId === owned.room.roomType.hotelId,
      );
      assert.ok('hotelName' in item && item.hotelName === 'Aurora Hotel');
      await request(server)
        .patch(`/bookings/${foreign.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      assert.equal(foreign.status, BookingStatus.PENDING);
      await request(server)
        .patch(`/bookings/${owned.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      assert.equal(owned.status, BookingStatus.CANCEL);
    }
  });

  void describe('Hotel cancellation policies', (): void => {
    function prepareBooking(
      status: BookingStatus,
      hoursUntilStart: number,
    ): Booking {
      const booking: Booking = createBooking(
        'ec0da97c-81b9-489b-a021-a836e2d450f3',
        userId,
        new Date().toISOString(),
      );
      booking.status = status;
      booking.startTime = new Date(Date.now() + hoursUntilStart * 3600000);
      // Ca hủy sau giờ nhận phòng vẫn phải còn trước giờ trả phòng.
      booking.endTime = new Date(booking.startTime.getTime() + 7200000);
      bookings = [booking];
      return booking;
    }

    void it('quotes and applies each hotel hour threshold and percentage instead of fixed fees', async (): Promise<void> => {
      const token: string = sign({ sub: userId });
      const cases = [
        { hours: 6, percent: 20, remaining: 7, fee: 0 },
        { hours: 6, percent: 20, remaining: 5, fee: 40000 },
        { hours: 12, percent: 25, remaining: 1, fee: 50000 },
        { hours: 24, percent: 0, remaining: 1, fee: 0 },
        { hours: 0, percent: 100, remaining: -1, fee: 200000 },
      ];
      for (const entry of cases) {
        const booking: Booking = prepareBooking(
          BookingStatus.ACCEPT,
          entry.remaining,
        );
        hotels[0].freeCancellationHours = entry.hours;
        hotels[0].cancellationFeePercent = entry.percent;
        const writesBefore: number = bookingWrites.length;
        const quoteResponse: request.Response = await request(server)
          .get(`/bookings/${booking.id}/cancellation-quote`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        const quote: unknown = quoteResponse.body;
        assert.ok(typeof quote === 'object' && quote !== null);
        assert.ok('bookingId' in quote && quote.bookingId === booking.id);
        assert.ok('hotelId' in quote && quote.hotelId === hotels[0].id);
        assert.ok(
          'freeCancellationHours' in quote &&
            quote.freeCancellationHours === entry.hours,
        );
        assert.ok(
          'cancellationFeePercent' in quote &&
            quote.cancellationFeePercent === entry.percent,
        );
        assert.ok(
          'estimatedCancellationFee' in quote &&
            quote.estimatedCancellationFee === entry.fee,
        );
        assert.ok(
          'freeCancellationUntil' in quote &&
            quote.freeCancellationUntil ===
              new Date(
                booking.startTime.getTime() - entry.hours * 3600000,
              ).toISOString(),
        );
        assert.ok(
          !('user' in quote) &&
            !('room' in quote) &&
            !('passwordHash' in quote),
        );
        assert.equal(bookingWrites.length, writesBefore);
        assert.equal(booking.status, BookingStatus.ACCEPT);
        await request(server)
          .patch(`/bookings/${booking.id}/cancel`)
          .set('Authorization', `Bearer ${token}`)
          .send({ expectedCancellationFee: entry.fee })
          .expect(200);
        assert.equal(booking.status, BookingStatus.CANCEL);
        assert.equal(booking.cancellationFee, entry.fee);
      }
    });

    void it('rejects an outdated confirmed amount after a hotel policy change and then accepts a fresh quote', async (): Promise<void> => {
      const token: string = sign({ sub: userId });
      const booking: Booking = prepareBooking(BookingStatus.ACCEPT, 1);
      hotels[0].cancellationFeePercent = 20;
      await request(server)
        .get(`/bookings/${booking.id}/cancellation-quote`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      hotels[0].cancellationFeePercent = 50;
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ expectedCancellationFee: 40000 })
        .expect(409);
      assert.equal(booking.status, BookingStatus.ACCEPT);
      assert.equal(booking.cancellationFee, 0);
      assert.equal(bookingWrites.length, 0);
      const response: request.Response = await request(server)
        .get(`/bookings/${booking.id}/cancellation-quote`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok(
        'estimatedCancellationFee' in body &&
          body.estimatedCancellationFee === 100000,
      );
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ expectedCancellationFee: 100000 })
        .expect(200);
      hotels[0].cancellationFeePercent = 80;
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ expectedCancellationFee: 160000 })
        .expect(409);
      assert.equal(booking.cancellationFee, 100000);
      assert.equal(bookingWrites.length, 1);
    });

    void it('does not cancel for a different price when staff approves after a pending quote', async (): Promise<void> => {
      const booking: Booking = prepareBooking(BookingStatus.PENDING, 1);
      const token: string = sign({ sub: userId });
      const response: request.Response = await request(server)
        .get(`/bookings/${booking.id}/cancellation-quote`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok(
        'estimatedCancellationFee' in body &&
          body.estimatedCancellationFee === 0,
      );
      booking.status = BookingStatus.ACCEPT;
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ expectedCancellationFee: 0 })
        .expect(409);
      assert.equal(booking.status, BookingStatus.ACCEPT);
      assert.equal(bookingWrites.length, 0);
    });

    void it('allows free pending cancellation and cancellation at an inactive hotel', async (): Promise<void> => {
      const booking: Booking = prepareBooking(BookingStatus.PENDING, -1);
      hotels[0].status = HotelStatus.INACTIVE;
      hotels[0].freeCancellationHours = 48;
      hotels[0].cancellationFeePercent = 100;
      const token: string = sign({ sub: userId });
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ expectedCancellationFee: 0 })
        .expect(200);
      assert.equal(booking.cancellationFee, 0);
    });

    void it('protects quotes and cancellations with authentication, ownership and booking status', async (): Promise<void> => {
      const booking: Booking = prepareBooking(BookingStatus.ACCEPT, 1);
      const token: string = sign({ sub: userId });
      await request(server)
        .get(`/bookings/${booking.id}/cancellation-quote`)
        .expect(401);
      await request(server).patch(`/bookings/${booking.id}/cancel`).expect(401);
      await request(server)
        .get('/bookings/invalid/cancellation-quote')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
      await request(server)
        .get(
          '/bookings/00000000-0000-4000-8000-000000000001/cancellation-quote',
        )
        .set('Authorization', `Bearer ${token}`)
        .expect(404);
      booking.userId = 'another-user';
      await request(server)
        .get(`/bookings/${booking.id}/cancellation-quote`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
      booking.userId = userId;
      for (const status of [BookingStatus.CANCEL, BookingStatus.EXPIRED]) {
        booking.status = status;
        await request(server)
          .get(`/bookings/${booking.id}/cancellation-quote`)
          .set('Authorization', `Bearer ${token}`)
          .expect(409);
        await request(server)
          .patch(`/bookings/${booking.id}/cancel`)
          .set('Authorization', `Bearer ${token}`)
          .expect(409);
      }
      assert.equal(bookingWrites.length, 0);
    });

    void it('rejects invalid expected fees and injected policy fields without changing the booking', async (): Promise<void> => {
      const booking: Booking = prepareBooking(BookingStatus.ACCEPT, 1);
      const token: string = sign({ sub: userId });
      const invalidBodies: object[] = [
        { expectedCancellationFee: null },
        { expectedCancellationFee: -1 },
        { expectedCancellationFee: 1.5 },
        { expectedCancellationFee: '0' },
        { expectedCancellationFee: 2147483648 },
        { expectedCancellationFee: 0, cancellationFee: 0 },
        { expectedCancellationFee: 0, cancellationFeePercent: 0 },
        { expectedCancellationFee: 0, freeCancellationHours: 0 },
        { expectedCancellationFee: 0, userId },
      ];
      for (const body of invalidBodies) {
        await request(server)
          .patch(`/bookings/${booking.id}/cancel`)
          .set('Authorization', `Bearer ${token}`)
          .send(body)
          .expect(400);
      }
      await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .send({ expectedCancellationFee: 0 })
        .expect(409);
      assert.equal(booking.status, BookingStatus.ACCEPT);
      assert.equal(booking.cancellationFee, 0);
      assert.equal(bookingWrites.length, 0);
    });
  });

  void it('returns display names when cancelling an owned booking without leaking relations', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    for (const status of [BookingStatus.PENDING, BookingStatus.ACCEPT]) {
      const booking: Booking = createBooking(
        'ec0da97c-81b9-489b-a021-a836e2d450f3',
        userId,
        '2026-11-25T03:00:00Z',
      );
      booking.status = status;
      booking.startTime = new Date(Date.now() + 3600000);
      booking.endTime = new Date(booking.startTime.getTime() + 3600000);
      bookings = [booking];
      const response: request.Response = await request(server)
        .patch(`/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null);
      assert.ok('userName' in body && body.userName === 'Test Customer');
      assert.ok('roomName' in body && body.roomName === '101');
      assert.ok(
        'roomTypeName' in body && body.roomTypeName === 'Aurora Deluxe',
      );
      assert.ok('status' in body && body.status === BookingStatus.CANCEL);
      assert.ok('totalPrice' in body && body.totalPrice === 200000);
      assert.ok('cancellationFee' in body);
      assert.ok(
        'hotelId' in body && body.hotelId === booking.room.roomType.hotelId,
      );
      assert.ok('hotelName' in body && body.hotelName === 'Aurora Hotel');
      if (status === BookingStatus.PENDING) {
        assert.equal(body.cancellationFee, 0);
      } else {
        assert.equal(body.cancellationFee, 60000);
      }
      assert.ok(
        !('user' in body) && !('room' in body) && !('passwordHash' in body),
      );
    }
  });

  void it('returns 404 if only another user has bookings', async (): Promise<void> => {
    bookings = [
      createBooking(
        '6646bca9-15c2-4279-b68f-a44016b80de8',
        '19b2d2b7-fb63-4b05-a290-25af17a76529',
        '2026-11-25T02:00:00.000Z',
      ),
    ];
    const token: string = sign({ sub: userId });
    const response: request.Response = await request(server)
      .get('/bookings/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null);
    assert.ok('statusCode' in body && body.statusCode === 404);
    assert.ok(
      'message' in body &&
        body.message === 'Không có booking nào của bạn ở trang này',
    );
    assert.ok('path' in body && body.path === '/bookings/me');
  });

  void it('returns the current profile from AuthenticationContext without accepting another user ID', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    await request(server)
      .get('/users/me?id=19b2d2b7-fb63-4b05-a290-25af17a76529')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect({
        id: userId,
        username: fixture.username,
        fullName: fixture.fullName,
        email: fixture.email,
        phone: null,
        role: Role.CUSTOMER,
        status: UserStatus.ACTIVE,
        hotelId: null,
      });
    await request(server).get('/users/me').expect(401);
    assert.ok(currentUser);
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .get('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  void it('updates only the authenticated profile and returns the response DTO', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    await request(server)
      .patch('/users/me?id=19b2d2b7-fb63-4b05-a290-25af17a76529')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Tên mới',
        email: 'updated@example.com',
        phone: '0901234567',
      })
      .expect(200)
      .expect({
        id: userId,
        username: fixture.username,
        fullName: 'Tên mới',
        email: 'updated@example.com',
        phone: '0901234567',
        role: Role.CUSTOMER,
        status: UserStatus.ACTIVE,
        hotelId: null,
      });
    assert.ok(currentUser);
    assert.equal(currentUser.passwordHash, fixture.passwordHash);
    await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: null })
      .expect(200);
    assert.equal(currentUser.phone, null);
    assert.equal(currentUser.email, 'updated@example.com');
    assert.equal(currentUser.fullName, 'Tên mới');
  });

  void it('rejects empty, invalid and privileged profile update bodies with one error', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    const invalid: Record<string, unknown>[] = [
      {},
      { fullName: '' },
      { fullName: null },
      { fullName: '   ' },
      { fullName: 123 },
      { fullName: 'x'.repeat(101) },
      { email: null },
      { email: 'invalid' },
      { email: 'x'.repeat(256) },
      { phone: '' },
      { phone: 123 },
      { phone: '1'.repeat(16) },
      { role: Role.ADMIN },
      { status: UserStatus.INACTIVE },
      { hotelId: userId },
      { id: userId },
      { password: 'change-password' },
      { username: 'changed' },
    ];
    for (const body of invalid) {
      const response: request.Response = await request(server)
        .patch('/users/me')
        .set('Authorization', `Bearer ${token}`)
        .send(body)
        .expect(400);
      const error: unknown = response.body;
      assert.ok(
        typeof error === 'object' && error !== null && 'message' in error,
      );
      assert.equal(typeof error.message, 'string');
    }
    assert.deepEqual(currentUser, fixture);
  });

  void it('returns 409 on duplicate profile email without altering the account', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'taken@example.com' })
      .expect(409);
    assert.deepEqual(currentUser, fixture);
  });

  void it('requires a valid token and an active account for profile updates', async (): Promise<void> => {
    await request(server)
      .patch('/users/me')
      .send({ fullName: 'Tên mới' })
      .expect(401);
    const expired: string = sign(
      { sub: userId },
      { now: (): number => Date.now() - 3600000 },
    );
    await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${expired}`)
      .send({ fullName: 'Tên mới' })
      .expect(401);
    assert.ok(currentUser);
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .patch('/users/me')
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .send({ fullName: 'Tên mới' })
      .expect(401);
  });

  void it('issues a library JWT with exactly 30 minutes lifetime and no refresh token', async (): Promise<void> => {
    const response: request.Response = await request(server)
      .post('/auth/login')
      .send({ username: fixture.username, password })
      .expect(200);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null);
    assert.ok('accessToken' in body && typeof body.accessToken === 'string');
    assert.ok('expiresIn' in body && body.expiresIn === 1800);
    assert.ok('tokenType' in body && body.tokenType === 'Bearer');
    assert.ok(!('passwordHash' in body) && !('refreshToken' in body));
    const verifier: JwtVerifier = new JwtVerifier({
      key: testSecret,
      issuer: 'hotel-booking-api',
      audience: 'hotel-booking-client',
    });
    const payload: JwtClaims = await verifier.verify(body.accessToken);
    assert.equal(payload.sub, userId);
    assert.equal(payload.role, Role.CUSTOMER);
    assert.ok(
      typeof payload.exp === 'number' && typeof payload.iat === 'number',
    );
    assert.equal(payload.exp - payload.iat, 1800);
    await request(server)
      .get('/users/me')
      .set('Authorization', `Bearer ${body.accessToken}`)
      .expect(200)
      .expect({
        id: userId,
        username: fixture.username,
        fullName: fixture.fullName,
        email: fixture.email,
        phone: fixture.phone,
        role: Role.CUSTOMER,
        status: UserStatus.ACTIVE,
        hotelId: null,
      });
  });

  void it('returns 404 for the removed auth profile endpoint', async (): Promise<void> => {
    await request(server)
      .get('/auth/me')
      .set('Authorization', `Bearer ${sign({ sub: userId })}`)
      .expect(404);
  });

  void it('supports MANAGER accounts in tokens and profile responses', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.role = Role.MANAGER;
    currentUser.hotelId = '19b2d2b7-fb63-4b05-a290-25af17a76529';

    const response: request.Response = await request(server)
      .post('/auth/login')
      .send({ username: fixture.username, password })
      .expect(200);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null);
    assert.ok('accessToken' in body && typeof body.accessToken === 'string');

    const verifier: JwtVerifier = new JwtVerifier({
      key: testSecret,
      issuer: 'hotel-booking-api',
      audience: 'hotel-booking-client',
    });
    const claims: JwtClaims = await verifier.verify(body.accessToken);
    assert.equal(claims.role, Role.MANAGER);

    const profile: request.Response = await request(server)
      .get('/users/me')
      .set('Authorization', `Bearer ${body.accessToken}`)
      .expect(200);
    const profileBody: unknown = profile.body;
    assert.ok(typeof profileBody === 'object' && profileBody !== null);
    assert.ok('role' in profileBody && profileBody.role === Role.MANAGER);
    assert.ok(
      'hotelId' in profileBody && profileBody.hotelId === currentUser.hotelId,
    );
  });

  void it('returns the same credentials error for incorrect passwords and missing accounts', async (): Promise<void> => {
    for (const credentials of [
      { username: fixture.username, password: 'wrong-password' },
      { username: 'missing', password },
    ]) {
      const response: request.Response = await request(server)
        .post('/auth/login')
        .send(credentials)
        .expect(401);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null && 'message' in body);
      assert.equal(body.message, 'Tên đăng nhập hoặc mật khẩu không đúng');
      assert.ok(!('accessToken' in body) && !('passwordHash' in body));
    }
  });

  void it('reports locked accounts for all roles with valid credentials and permits login after reactivation', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.status = UserStatus.INACTIVE;
    for (const role of [Role.CUSTOMER, Role.STAFF, Role.MANAGER, Role.ADMIN]) {
      currentUser.role = role;
      const response: request.Response = await request(server)
        .post('/auth/login')
        .send({ username: fixture.username, password })
        .expect(403);
      const body: unknown = response.body;
      assert.ok(typeof body === 'object' && body !== null && 'message' in body);
      assert.equal(body.message, 'Tài khoản đã bị khóa');
      assert.ok(!('accessToken' in body) && !('passwordHash' in body));
    }
    currentUser.status = UserStatus.ACTIVE;
    await request(server)
      .post('/auth/login')
      .send({ username: fixture.username, password })
      .expect(200);
  });

  void it('does not disclose a locked account when the password is incorrect', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.status = UserStatus.INACTIVE;
    const response: request.Response = await request(server)
      .post('/auth/login')
      .send({ username: fixture.username, password: 'wrong-password' })
      .expect(401);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null && 'message' in body);
    assert.equal(body.message, 'Tên đăng nhập hoặc mật khẩu không đúng');
    assert.ok(!('accessToken' in body));
  });

  void it('validates input and rejects client supplied roles', async (): Promise<void> => {
    const missingPassword: request.Response = await request(server)
      .post('/auth/login')
      .send({ username: fixture.username })
      .expect(400);
    const body: unknown = missingPassword.body;
    assert.ok(typeof body === 'object' && body !== null && 'message' in body);
    assert.equal(body.message, 'Mật khẩu không được để trống');
    await request(server)
      .post('/auth/login')
      .send({ username: 123, password })
      .expect(400);
    await request(server)
      .post('/auth/login')
      .send({ username: fixture.username, password, role: Role.ADMIN })
      .expect(400);
  });

  void it('keeps business endpoints and registration public', async (): Promise<void> => {
    await request(server).get('/_auth-test/business').expect(200);
    await request(server).get('/_auth-test/public').expect(200);
    await request(server)
      .post('/users/register')
      .send({
        username: 'newcustomer',
        password,
        fullName: 'New Customer',
        email: 'new@example.com',
      })
      .expect(201)
      .expect('đăng kí thành công');
    assert.equal(lookups, 0);
  });

  void it('rejects missing, malformed and expired tokens', async (): Promise<void> => {
    const response: request.Response = await request(server)
      .get('/users/me')
      .expect(401);
    const body: unknown = response.body;
    assert.ok(typeof body === 'object' && body !== null);
    assert.ok('statusCode' in body && body.statusCode === 401);
    assert.ok('path' in body && body.path === '/users/me');
    assert.ok('timestamp' in body && typeof body.timestamp === 'string');
    assert.ok('errorCode' in body && body.errorCode === 'missing_credentials');
    assert.match(String(response.headers['www-authenticate']), /^Bearer/);
    await request(server)
      .get('/users/me')
      .set('Authorization', 'Bearer invalid')
      .expect(401);
    const expired: string = sign(
      { sub: userId },
      { now: (): number => Date.now() - 3600000 },
    );
    await request(server)
      .get('/users/me')
      .set('Authorization', `Bearer ${expired}`)
      .expect(401);
    assert.equal(lookups, 0);
  });

  void it('rejects wrong signatures, issuers, audiences and algorithms', async (): Promise<void> => {
    const tokens: string[] = [
      sign(
        { sub: userId },
        { key: 'another-secret-with-more-than-32-characters' },
      ),
      sign({ sub: userId }, { issuer: 'other-api' }),
      sign({ sub: userId }, { audience: 'other-client' }),
      sign({ sub: userId }, { alg: 'HS384' }),
    ];
    for (const token of tokens) {
      await request(server)
        .get('/users/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    }
    assert.equal(lookups, 0);
  });

  void it('rejects missing expiration and invalid UUID subjects', async (): Promise<void> => {
    const header: string = Buffer.from(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    ).toString('base64url');
    const payload: string = Buffer.from(
      JSON.stringify({
        sub: userId,
        iss: 'hotel-booking-api',
        aud: 'hotel-booking-client',
        iat: Math.floor(Date.now() / 1000),
      }),
    ).toString('base64url');
    const unsigned: string = `${header}.${payload}`;
    const signature: string = createHmac('sha256', testSecret)
      .update(unsigned)
      .digest('base64url');
    const tokens: string[] = [
      `${unsigned}.${signature}`,
      sign({ sub: 'not-a-uuid' }),
    ];
    for (const token of tokens) {
      await request(server)
        .get('/users/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    }
    assert.equal(lookups, 0);
  });

  void it('rejects inactive/deleted users with otherwise valid tokens', async (): Promise<void> => {
    const token: string = sign({ sub: userId });
    assert.ok(currentUser);
    currentUser.status = UserStatus.INACTIVE;
    await request(server)
      .get('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
    currentUser = null;
    await request(server)
      .get('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  void it('checks current database roles instead of trusting stale token roles', async (): Promise<void> => {
    await request(server).get('/_auth-test/admin').expect(401);
    const token: string = sign({ sub: userId, role: Role.ADMIN });
    await request(server)
      .get('/_auth-test/admin')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    assert.ok(currentUser);
    currentUser.role = Role.STAFF;
    await request(server)
      .get('/_auth-test/admin')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await request(server)
      .get('/_auth-test/staff')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    currentUser.role = Role.ADMIN;
    await request(server)
      .get('/_auth-test/admin')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  void it('rejects an invalid stored password hash', async (): Promise<void> => {
    assert.ok(currentUser);
    currentUser.passwordHash = 'invalid-hash';
    await request(server)
      .post('/auth/login')
      .send({ username: fixture.username, password })
      .expect(401);
  });
});
