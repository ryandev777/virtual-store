import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateWebhookEvents1796309488506 implements MigrationInterface {
    name = 'CreateWebhookEvents1796309488506'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TYPE "public"."webhook_event_type" AS ENUM('payment.status_changed')
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."webhook_event_outcome" AS ENUM('applied', 'unchanged', 'ignored')
        `);
        await queryRunner.query(`
            CREATE TABLE "webhook_events" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "event_id" character varying(255) NOT NULL,
                "event_type" "public"."webhook_event_type" NOT NULL,
                "payment_id" uuid NOT NULL,
                "outcome" "public"."webhook_event_outcome" NOT NULL,
                "payload" jsonb NOT NULL,
                "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "uq_webhook_events_event_id" UNIQUE ("event_id"),
                CONSTRAINT "pk_webhook_events" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "idx_webhook_events_payment_id" ON "webhook_events" ("payment_id")
        `);
        await queryRunner.query(`
            ALTER TABLE "webhook_events"
            ADD CONSTRAINT "fk_webhook_events_payment_id" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "webhook_events" DROP CONSTRAINT "fk_webhook_events_payment_id"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."idx_webhook_events_payment_id"
        `);
        await queryRunner.query(`
            DROP TABLE "webhook_events"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."webhook_event_outcome"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."webhook_event_type"
        `);
    }

}
