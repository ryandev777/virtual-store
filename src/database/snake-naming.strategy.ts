import { DefaultNamingStrategy, NamingStrategyInterface, Table } from 'typeorm';
import { snakeCase } from 'typeorm/util/StringUtils';

export class SnakeNamingStrategy
  extends DefaultNamingStrategy
  implements NamingStrategyInterface
{
  override tableName(
    targetName: string,
    userSpecifiedName: string | undefined,
  ): string {
    return userSpecifiedName ?? snakeCase(targetName);
  }

  override columnName(
    propertyName: string,
    customName: string | undefined,
    embeddedPrefixes: string[],
  ): string {
    return (
      customName ?? snakeCase([...embeddedPrefixes, propertyName].join('_'))
    );
  }

  override joinColumnName(
    relationName: string,
    referencedColumnName: string,
  ): string {
    return snakeCase(`${relationName}_${referencedColumnName}`);
  }

  override primaryKeyName(tableOrName: Table | string): string {
    return `pk_${this.getTableName(tableOrName)}`;
  }

  override uniqueConstraintName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.buildName('uq', tableOrName, columnNames);
  }

  override foreignKeyName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.buildName('fk', tableOrName, columnNames);
  }

  override indexName(
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return this.buildName('idx', tableOrName, columnNames);
  }

  private buildName(
    prefix: string,
    tableOrName: Table | string,
    columnNames: string[],
  ): string {
    return [prefix, this.getTableName(tableOrName), ...columnNames].join('_');
  }
}
