import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQueryIndexes1796518800000 implements MigrationInterface {
  name = 'AddQueryIndexes1796518800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Lịch sử cá nhân, báo cáo theo phòng/ngày tạo và lượt quét hết hạn.
    await queryRunner.query(
      'CREATE INDEX "idx_bookings_user_created" ON "bookings" ("userId", "createdAt", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_bookings_room_created" ON "bookings" ("roomId", "createdAt", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_bookings_status_end" ON "bookings" ("status", "endTime")',
    );

    // Danh sách có phân trang và các liên kết theo khách sạn/loại phòng.
    await queryRunner.query(
      'CREATE INDEX "idx_hotels_name" ON "hotels" ("name", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_room_types_hotel_name" ON "room_types" ("hotelId", "name", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_rooms_type_name" ON "rooms" ("roomTypeId", "name", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_reviews_hotel_id" ON "reviews" ("hotelId", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_reviews_user_id" ON "reviews" ("userId", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_users_hotel_role_username" ON "users" ("hotelId", "role", "username", "id")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_users_hotel_role_username"');
    await queryRunner.query('DROP INDEX "idx_reviews_user_id"');
    await queryRunner.query('DROP INDEX "idx_reviews_hotel_id"');
    await queryRunner.query('DROP INDEX "idx_rooms_type_name"');
    await queryRunner.query('DROP INDEX "idx_room_types_hotel_name"');
    await queryRunner.query('DROP INDEX "idx_hotels_name"');
    await queryRunner.query('DROP INDEX "idx_bookings_status_end"');
    await queryRunner.query('DROP INDEX "idx_bookings_room_created"');
    await queryRunner.query('DROP INDEX "idx_bookings_user_created"');
  }
}
