import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotifications1796605200000 implements MigrationInterface {
  name = 'CreateNotifications1796605200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "senderId" uuid NOT NULL,
        "receiverId" uuid NOT NULL,
        "title" character varying(255) NOT NULL,
        "message" text NOT NULL,
        CONSTRAINT "PK_notifications" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notifications_sender" FOREIGN KEY ("senderId")
          REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_notifications_receiver" FOREIGN KEY ("receiverId")
          REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "idx_notifications_sender_id" ON "notifications" ("senderId", "id")',
    );
    await queryRunner.query(
      'CREATE INDEX "idx_notifications_receiver_id" ON "notifications" ("receiverId", "id")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "notifications"');
  }
}
