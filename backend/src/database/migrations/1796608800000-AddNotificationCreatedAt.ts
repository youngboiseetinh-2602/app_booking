import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNotificationCreatedAt1796608800000 implements MigrationInterface {
  name = 'AddNotificationCreatedAt1796608800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Thông báo cũ chưa có thời gian tạo sẽ lấy thời điểm chạy migration.
    await queryRunner.query(
      'ALTER TABLE "notifications" ADD "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()',
    );
    await queryRunner.query('DROP INDEX "idx_notifications_sender_id"');
    await queryRunner.query('DROP INDEX "idx_notifications_receiver_id"');
    await queryRunner.query(
      'CREATE INDEX "idx_notifications_sender_created" ON "notifications" ("senderId", "createdAt", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_notifications_receiver_created" ON "notifications" ("receiverId", "createdAt", "id")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_notifications_receiver_created"');
    await queryRunner.query('DROP INDEX "idx_notifications_sender_created"');
    await queryRunner.query(
      'CREATE INDEX "idx_notifications_sender_id" ON "notifications" ("senderId", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_notifications_receiver_id" ON "notifications" ("receiverId", "id")',
    );
    await queryRunner.query(
      'ALTER TABLE "notifications" DROP COLUMN "createdAt"',
    );
  }
}
