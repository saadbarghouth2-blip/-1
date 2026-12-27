// Isolated UAT navigation only. No database, credentials, payment status or customer data.
Deno.serve((request) => {
  if (request.method !== 'GET') return new Response('Method not allowed', {status:405});
  const url = new URL(request.url);
  if (Deno.env.get('NGENIUS_ENVIRONMENT') !== 'sandbox') return new Response('Test route unavailable', {status:404});
  const reference = url.searchParams.get('riq_ref') || '';
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(reference)) return new Response('Missing test reference', {status:400});
  const next = new URL('http://127.0.0.1:5188/checkout');
  next.searchParams.set('payment','ngenius');
  next.searchParams.set('riq_ref',reference);
  return Response.redirect(next.toString(),303);
});
