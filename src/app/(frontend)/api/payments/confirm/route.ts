export async function POST() {
  return Response.json(
    {
      error:
        'Manual UPI UTR submission has been retired. Please complete payment directly via Razorpay Checkout.',
    },
    { status: 410 },
  )
}
