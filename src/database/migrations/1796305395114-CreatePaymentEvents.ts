import { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePaymentEvents1796305395114 implements MigrationInterface {
    name = 'CreatePaymentEvents1796305395114'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TYPE "public"."payment_event_source" AS ENUM('api', 'gateway', 'webhook')
        `);
        await queryRunner.query(`
            CREATE TABLE "payment_events" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "payment_id" uuid NOT NULL,
                "from_status" "public"."payment_status",
                "to_status" "public"."payment_status" NOT NULL,
                "source" "public"."payment_event_source" NOT NULL,
                "payload" jsonb,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "pk_payment_events" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "idx_payment_events_payment_id_created_at" ON "payment_events" ("payment_id", "created_at")
        `);
        await queryRunner.query(`
            ALTER TABLE "payment_events"
            ADD CONSTRAINT "fk_payment_events_payment_id" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "payment_events" DROP CONSTRAINT "fk_payment_events_payment_id"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."idx_payment_events_payment_id_created_at"
        `);
        await queryRunner.query(`
            DROP TABLE "payment_events"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."payment_event_source"
        `);
    }

}
