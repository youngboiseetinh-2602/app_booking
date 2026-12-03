import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBookingOverlapIndexes1795592558770 implements MigrationInterface {
  name = 'AddBookingOverlapIndexes1795592558770';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE INDEX "idx_bookings_overlap" ON "bookings" ("roomId", "status", "startTime", "endTime")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_rooms_type_status" ON "rooms" ("roomTypeId", "status")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_rooms_type_status"');
    await queryRunner.query('DROP INDEX "idx_bookings_overlap"');
  }
}
