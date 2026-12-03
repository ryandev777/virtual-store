import { BusinessRuleException } from '../../../common/exceptions/business-rule.exception';

export class OrderTotalLimitExceededException extends BusinessRuleException {
  constructor(limitCents: number) {
    super(
      `O total do pedido excede o limite de ${limitCents} centavos por pedido.`,
    );
  }
}
