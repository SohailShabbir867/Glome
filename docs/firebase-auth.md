# Provider sign-in

The login and registration pages can use Firebase Authentication for Google and Apple.
The API verifies the Firebase ID token with the Firebase Admin SDK before creating a
store session. Only recent verified Google or Apple identities are accepted. Staff
accounts keep password sign-in and cannot connect these providers.

The server reads the existing public web configuration from the server or root environment
file using VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID and
VITE_FIREBASE_APP_ID. These values identify the web app and are sent to browsers when a
provider is enabled. Never put a service-account private key in a VITE_ variable.

The root package overrides keep Firebase Admin's database compatibility package on a
Node 20 compatible version and its transitive UUID packages on the patched 11.1.1 release.
Review these overrides whenever Firebase Admin is upgraded.

Enable Google in Firebase Authentication and add the storefront domain to the authorized
domains. Set FIREBASE_GOOGLE_ENABLED=true after configuration. Enable Apple only after
setting up the Apple Developer service ID and Firebase provider, then set
FIREBASE_APPLE_ENABLED=true. Restart the API after changing environment settings.
The live Nginx configuration must also use the Firebase-compatible policy in this
repository. [Google setup](https://firebase.google.com/docs/auth/web/google-signin)
and [Apple setup](https://firebase.google.com/docs/auth/web/apple).

Existing customer accounts are not automatically merged by email. Sign in with the
existing password and connect the matching provider from the account profile. Apple
private relay addresses may need their own customer account. The Firebase identity index
must be created before enabling sign-in. The API waits for its unique index before
accepting a login or link.

Before enabling either provider for shoppers, test a new account, a returning account,
an existing password account, popup cancellation and a blocked account on the real
domain. Firebase provider console settings and an actual Apple Developer account are
outside the scope of the repository.
