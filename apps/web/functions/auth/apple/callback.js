// Cloudflare Pages Function — Sign in with Apple redirect handler for the
// Android (web-OAuth) flow used by the HealthBingo mobile app.
//
// Apple authenticates the user and `form_post`s the result (id_token, code,
// state, user) to this URL. A WebView cannot read a POST body, so we convert the
// POST into a 303 redirect to the same URL with the fields as query parameters.
// The `@invertase/react-native-apple-authentication` Android SDK watches for the
// configured redirectUri and reads the result from that query string.
//
// This path must exactly match the redirectUri registered for the Apple
// "Services ID" and the APPLE_REDIRECT_URI constant in the mobile app
// (https://healthbingo.com.au/auth/apple/callback).

export async function onRequestPost(context) {
  const { request } = context;
  const formData = await request.formData();

  const url = new URL(request.url);
  for (const [key, value] of formData.entries()) {
    url.searchParams.set(key, typeof value === 'string' ? value : '');
  }

  // 303 forces the follow-up request to GET so the params live in the URL.
  return Response.redirect(url.toString(), 303);
}

export async function onRequestGet() {
  // The SDK closes the in-app browser as soon as it sees the redirectUri, so
  // this body is rarely shown; it's a graceful fallback.
  return new Response(
    'Sign in complete. You can return to the HealthBingo app.',
    { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
  );
}
