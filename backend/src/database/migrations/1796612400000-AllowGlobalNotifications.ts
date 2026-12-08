import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowGlobalNotifications1796612400000 implements MigrationInterface {
  name = 'AllowGlobalNotifications1796612400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "notifications" ALTER COLUMN "receiverId" DROP NOT NULL',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Không xóa thông báo toàn cục; chỉ hoàn tác khi không còn receiverId null.
    await queryRunner.query(
      'ALTER TABLE "notifications" ALTER COLUMN "receiverId" SET NOT NULL',
    );
  }
}
