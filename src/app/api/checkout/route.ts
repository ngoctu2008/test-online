import { NextRequest, NextResponse } from 'next/server';
import { payOS } from '@/lib/payos';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: NextRequest) {
  try {
    const { userId, courseId } = await req.json();

    if (!userId || !courseId) {
      return NextResponse.json({ error: 'Missing userId or courseId' }, { status: 400 });
    }

    // 1. Fetch course details to get the price
    const { data: course, error: courseError } = await supabaseAdmin
      .from('courses')
      .select('title, price')
      .eq('id', courseId)
      .single();

    if (courseError || !course) {
      return NextResponse.json({ error: 'Course not found' }, { status: 404 });
    }

    // Generate a unique numeric order code required by PayOS
    const orderCode = Number(String(Date.now()).slice(-6));
    const amount = Number(course.price);

    // 2. Create an order in Supabase as 'pending'
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .insert({
        user_id: userId,
        course_id: courseId,
        amount: amount,
        order_code: orderCode,
        status: 'pending'
      })
      .select()
      .single();

    if (orderError) {
      console.error('Error creating order:', orderError);
      return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
    }

    // 3. Create payment link with PayOS
    const origin = req.headers.get('origin') || 'http://localhost:3000';
    const body = {
      orderCode: orderCode,
      amount: amount,
      description: `Course ${course.title.substring(0, 15)}`,
      returnUrl: `${origin}/courses/${courseId}?payment=success`,
      cancelUrl: `${origin}/courses/${courseId}?payment=cancel`,
    };

    const paymentLinkRes = await payOS.createPaymentLink(body);

    // Update the order with checkout URL
    await supabaseAdmin
      .from('orders')
      .update({ checkout_url: paymentLinkRes.checkoutUrl })
      .eq('id', order.id);

    return NextResponse.json({ checkoutUrl: paymentLinkRes.checkoutUrl });

  } catch (error: any) {
    console.error('Checkout error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
