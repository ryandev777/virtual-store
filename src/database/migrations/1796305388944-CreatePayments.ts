import { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePayments1796305388944 implements MigrationInterface {
    name = 'CreatePayments1796305388944'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TYPE "public"."payment_method" AS ENUM('pix', 'card')
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."payment_status" AS ENUM(
                'pending',
                'approved',
                'declined',
                'failed',
                'canceled',
                'refunded',
                'expired'
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "payments" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "order_id" uuid NOT NULL,
                "external_id" character varying(100),
                "amount_cents" integer NOT NULL,
                "currency" character(3) NOT NULL DEFAULT 'BRL',
                "method" "public"."payment_method" NOT NULL,
                "status" "public"."payment_status" NOT NULL DEFAULT 'pending',
                "pix_code" text,
                "idempotency_key" character varying(255) NOT NULL,
                "request_hash" character(64) NOT NULL,
                "failure_reason" character varying(255),
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "uq_payments_idempotency_key" UNIQUE ("idempotency_key"),
                CONSTRAINT "chk_payments_amount_cents_positive" CHECK ("amount_cents" > 0),
                CONSTRAINT "pk_payments" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "idx_payments_external_id" ON "payments" ("external_id")
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "uq_payments_order_id_active" ON "payments" ("order_id")
            WHERE "status" IN ('pending', 'approved')
        `);
        await queryRunner.query(`
            CREATE INDEX "idx_payments_created_at" ON "payments" ("created_at")
        `);
        await queryRunner.query(`
            CREATE INDEX "idx_payments_status" ON "payments" ("status")
        `);
        await queryRunner.query(`
            CREATE INDEX "idx_payments_order_id" ON "payments" ("order_id")
        `);
        await queryRunner.query(`
            ALTER TABLE "payments"
            ADD CONSTRAINT "fk_payments_order_id" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "payments" DROP CONSTRAINT "fk_payments_order_id"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."idx_payments_order_id"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."idx_payments_status"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."idx_payments_created_at"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."uq_payments_order_id_active"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."idx_payments_external_id"
        `);
        await queryRunner.query(`
            DROP TABLE "payments"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."payment_status"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."payment_method"
        `);
    }

}
