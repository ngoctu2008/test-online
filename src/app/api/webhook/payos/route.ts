import { NextRequest, NextResponse } from 'next/server';
import { payOS } from '@/lib/payos';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Verify the webhook signature to ensure it's from PayOS
    const webhookData = payOS.verifyPaymentWebhookData(body);

    if (webhookData.code === '00') {
       // Payment successful
       const orderCode = webhookData.orderCode;

       // Update order status in Supabase
       const { error } = await supabaseAdmin
         .from('orders')
         .update({ status: 'completed' })
         .eq('order_code', orderCode);

       if (error) {
         console.error('Error updating order status:', error);
         return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
       }

       return NextResponse.json({ success: true, message: "Order updated to completed" });
    }

    return NextResponse.json({ success: false, message: "Payment not successful" });

  } catch (error: any) {
    console.error('Webhook error:', error);
    return NextResponse.json({ error: 'Invalid webhook' }, { status: 400 });
  }
}
