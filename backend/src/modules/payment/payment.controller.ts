import { Body, Controller, Put } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OptionalAuth } from '../../common/auth/auth.decorators';
import { PaymentService } from './payment.service';

/**
 * Offline-payment info routes mirror the Flutter payment data source (under /api/v1).
 * The client sends POST + _method:put with a body carrying order_id, method_id,
 * customer_note and DYNAMIC per-method input keys — so the raw body object is passed to
 * the service (no DTO whitelist, since the extra keys vary by method).
 *   PUT /customer/order/offline-payment
 *   PUT /customer/order/offline-payment-update
 */
@ApiTags('payment')
@Controller('customer/order')
export class PaymentController {
  constructor(private readonly payment: PaymentService) {}

  @OptionalAuth()
  @Put('offline-payment')
  @ApiOperation({ summary: 'Save offline-payment info for an order' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        order_id: { type: 'string' },
        method_id: { type: 'string' },
        customer_note: { type: 'string' },
      },
      additionalProperties: true,
    },
  })
  save(@Body() body: Record<string, unknown>) {
    return this.payment.saveOfflineInfo(body);
  }

  @OptionalAuth()
  @Put('offline-payment-update')
  @ApiOperation({ summary: 'Update offline-payment info for an order' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        order_id: { type: 'string' },
        method_id: { type: 'string' },
        customer_note: { type: 'string' },
      },
      additionalProperties: true,
    },
  })
  update(@Body() body: Record<string, unknown>) {
    return this.payment.updateOfflineInfo(body);
  }
}
