import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProducts1796302356590 implements MigrationInterface {
    name = 'CreateProducts1796302356590'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "products" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "name" character varying(120) NOT NULL,
                "description" character varying(1000) NOT NULL,
                "price_cents" integer NOT NULL,
                "stock" integer NOT NULL DEFAULT '0',
                "active" boolean NOT NULL DEFAULT true,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "chk_products_stock_non_negative" CHECK ("stock" >= 0),
                CONSTRAINT "chk_products_price_cents_positive" CHECK ("price_cents" > 0),
                CONSTRAINT "pk_products" PRIMARY KEY ("id")
            )
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP TABLE "products"
        `);
    }

}
