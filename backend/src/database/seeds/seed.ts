import { EntityManager } from 'typeorm';
import { PasswordHasher } from '@nestjs/authentication';
import { Hotel } from '../../hotels/entities/hotel.entity';
import { RoomType } from '../../room-types/entities/room-type.entity';
import { Room } from '../../rooms/entities/room.entity';
import { User } from '../../users/entities/user.entity';
import dataSource from '../data-source';
import { seedHotels } from './hotel.seed';
import { seedRoomTypes } from './room-type.seed';
import { seedRooms } from './room.seed';
import { DEMO_SEED_PASSWORD, seedUsers } from './user.seed';

interface SeedSummary {
  hotels: number;
  roomTypes: number;
  rooms: number;
  users: number;
}

export async function runSeed(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed dữ liệu demo chỉ dùng cho môi trường phát triển.');
  }
  let password: string = DEMO_SEED_PASSWORD;
  if (process.env.SEED_USER_PASSWORD !== undefined) {
    password = process.env.SEED_USER_PASSWORD;
  }
  if (
    password.trim().length === 0 ||
    password.length < 8 ||
    password.length > 128
  ) {
    throw new Error(
      'SEED_USER_PASSWORD phải có từ 8 đến 128 ký tự và không chỉ gồm khoảng trắng.',
    );
  }
  const passwordHasher: PasswordHasher = new PasswordHasher();
  try {
    await dataSource.initialize();
    const summary: SeedSummary = await dataSource.transaction(
      async (manager: EntityManager): Promise<SeedSummary> => {
        // Serialize seed invocations because the natural keys are not unique constraints.
        await manager.query('SELECT pg_advisory_xact_lock($1)', [726184903]);
        const hotels: Hotel[] = await seedHotels(manager.getRepository(Hotel));
        const roomTypes: RoomType[] = await seedRoomTypes(
          manager.getRepository(RoomType),
          hotels,
        );
        const rooms: Room[] = await seedRooms(
          manager.getRepository(Room),
          roomTypes,
        );
        const users: User[] = await seedUsers(
          manager.getRepository(User),
          hotels,
          password,
          passwordHasher,
        );
        return {
          hotels: hotels.length,
          roomTypes: roomTypes.length,
          rooms: rooms.length,
          users: users.length,
        };
      },
    );
    console.log(
      `Seed completed: ${summary.hotels} hotels, ${summary.roomTypes} room types, ${summary.rooms} rooms, ${summary.users} users (including existing records).`,
    );
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}

if (typeof require !== 'undefined' && require.main === module) {
  runSeed().catch((error: unknown): void => {
    console.error(
      'Seed failed:',
      error instanceof Error ? error.message : 'Unknown error',
    );
    process.exitCode = 1;
  });
}
