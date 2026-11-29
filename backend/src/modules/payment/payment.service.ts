import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';

/**
 * Payment (offline-payment) business logic. Reproduces the Flutter payment data source's
 * save/update calls (the offline-method LIST is served by the checkout module — same URI,
 * not duplicated here):
 *   PUT /customer/order/offline-payment        -> saves { order_id, method_id,
 *                                                  customer_note, ...dynamic fields }
 *   PUT /customer/order/offline-payment-update  -> overwrites the same record
 *
 * The dynamic per-method input fields (keyed by each method's customer_input names) are
 * stored as a JSON blob so any method configuration is supported without a schema change.
 */
@Injectable()
export class PaymentService {
  constructor(private readonly prisma: PrismaService) {}

  async saveOfflineInfo(
    body: Record<string, unknown>,
  ): Promise<{ message: string }> {
    return this.upsert(body, 'Offline payment info saved successfully');
  }

  async updateOfflineInfo(
    body: Record<string, unknown>,
  ): Promise<{ message: string }> {
    return this.upsert(body, 'Offline payment info updated successfully');
  }

  private async upsert(
    body: Record<string, unknown>,
    message: string,
  ): Promise<{ message: string }> {
    const orderId = Number(body['order_id']);
    if (!Number.isFinite(orderId) || orderId <= 0) {
      throw new NotFoundException({
        message: 'order_id is required',
        errors: [{ code: 'order_id', message: 'order_id is required' }],
      });
    }
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order) {
      throw new NotFoundException({
        message: 'Order not found',
        errors: [{ code: 'not_found', message: 'Order not found' }],
      });
    }

    const methodId = body['method_id'] != null ? Number(body['method_id']) : null;
    const customerNote =
      body['customer_note'] != null ? String(body['customer_note']) : null;

    // Everything except the known fields is the dynamic per-method input map.
    const info: Record<string, unknown> = { ...body };
    delete info['order_id'];
    delete info['method_id'];
    delete info['customer_note'];
    delete info['_method'];

    await this.prisma.offlinePaymentInfo.upsert({
      where: { orderId },
      create: {
        orderId,
        methodId: methodId ?? undefined,
        customerNote,
        info: info as Prisma.InputJsonValue,
      },
      update: {
        methodId: methodId ?? undefined,
        customerNote,
        info: info as Prisma.InputJsonValue,
      },
    });

    // Mark the order as awaiting offline-payment verification.
    await this.prisma.order.update({
      where: { id: orderId },
      data: { paymentMethod: 'offline_payment', paymentStatus: 'unpaid' },
    });

    return { message };
  }
}
