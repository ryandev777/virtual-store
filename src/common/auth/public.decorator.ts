import { CustomDecorator, SetMetadata } from '@nestjs/common';
import { IS_PUBLIC_ROUTE } from './api-key.constants';

export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC_ROUTE, true);
