import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateOrders1796303588137 implements MigrationInterface {
    name = 'CreateOrders1796303588137'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TYPE "public"."order_status" AS ENUM(
                'pending_payment',
                'paid',
                'canceled',
                'refunded'
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "orders" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "customer_name" character varying(120) NOT NULL,
                "customer_email" character varying(254) NOT NULL,
                "total_cents" integer NOT NULL,
                "status" "public"."order_status" NOT NULL DEFAULT 'pending_payment',
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "chk_orders_total_cents_positive" CHECK ("total_cents" > 0),
                CONSTRAINT "pk_orders" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TABLE "order_items" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "order_id" uuid NOT NULL,
                "product_id" uuid NOT NULL,
                "quantity" integer NOT NULL,
                "unit_price_cents" integer NOT NULL,
                CONSTRAINT "chk_order_items_unit_price_cents_positive" CHECK ("unit_price_cents" > 0),
                CONSTRAINT "chk_order_items_quantity_positive" CHECK ("quantity" > 0),
                CONSTRAINT "pk_order_items" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE UNIQUE INDEX "idx_order_items_order_id_product_id" ON "order_items" ("order_id", "product_id")
        `);
        await queryRunner.query(`
            ALTER TABLE "order_items"
            ADD CONSTRAINT "fk_order_items_order_id" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "order_items"
            ADD CONSTRAINT "fk_order_items_product_id" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "order_items" DROP CONSTRAINT "fk_order_items_product_id"
        `);
        await queryRunner.query(`
            ALTER TABLE "order_items" DROP CONSTRAINT "fk_order_items_order_id"
        `);
        await queryRunner.query(`
            DROP INDEX "public"."idx_order_items_order_id_product_id"
        `);
        await queryRunner.query(`
            DROP TABLE "order_items"
        `);
        await queryRunner.query(`
            DROP TABLE "orders"
        `);
        await queryRunner.query(`
            DROP TYPE "public"."order_status"
        `);
    }

}
